import { Router } from "express";
import mongoose, { Types } from "mongoose";
import { z } from "zod";
import { cacheBust } from "../../config/redis.js";
import { Product } from "../../models/Catalog.js";
import { financialYear, nextSequence } from "../../models/Finance.js";
import { Order } from "../../models/Order.js";
import { PO_STATUSES, PurchaseOrder, Supplier, SupplierPayment, type PoStatus } from "../../models/Purchase.js";
import { adjustStock } from "../../services/orders.js";
import { AppError } from "../../utils/AppError.js";
import { escapeRegex, idempotencyKey, notFound, objectId, paged, pagination, parse, round2, str } from "../../utils/http.js";

const router = Router();

const lineValue = (qty: number, unitCost: number, gstRate: number) => round2(qty * unitCost * (1 + gstRate / 100));
const poBalance = (po: { receivedValue?: number | null; amountPaid?: number | null }) =>
  round2((po.receivedValue ?? 0) - (po.amountPaid ?? 0));
const paymentStatusFor = (po: { receivedValue?: number | null; amountPaid?: number | null }) =>
  (po.amountPaid ?? 0) <= 0 ? "unpaid" : poBalance(po) <= 0.009 ? "paid" : "partial";

/* ---------------- suppliers ---------------- */

const supplierInput = z.object({
  name: z.string().min(2).max(120),
  contactName: z.string().max(80).optional(),
  phone: z.string().max(20).optional(),
  email: z.string().max(120).optional(),
  gstin: z.string().trim().toUpperCase().max(15).optional(),
  address: z.string().max(400).optional(),
  paymentTermsDays: z.number().int().min(0).max(365).optional(),
  leadTimeDays: z.number().int().min(0).max(90).optional(),
  notes: z.string().max(1000).optional(),
  isActive: z.boolean().optional(),
});

/** Amount owed per supplier: value of goods received minus what has been paid, minus advances. */
const payablesBySupplier = async (supplierIds?: Types.ObjectId[]) => {
  const match: Record<string, unknown> = { status: { $ne: "cancelled" } };
  if (supplierIds) match.supplier = { $in: supplierIds };
  const now = new Date();
  const [pos, advances] = await Promise.all([
    PurchaseOrder.aggregate<{ _id: Types.ObjectId; billed: number; paid: number; overdue: number; open: number }>([
      { $match: match },
      {
        $project: {
          supplier: 1,
          receivedValue: 1,
          amountPaid: 1,
          bal: { $subtract: [{ $ifNull: ["$receivedValue", 0] }, { $ifNull: ["$amountPaid", 0] }] },
          late: { $and: [{ $ne: ["$dueDate", null] }, { $lt: ["$dueDate", now] }] },
        },
      },
      {
        $group: {
          _id: "$supplier",
          billed: { $sum: "$receivedValue" },
          paid: { $sum: "$amountPaid" },
          overdue: { $sum: { $cond: [{ $and: ["$late", { $gt: ["$bal", 0] }] }, "$bal", 0] } },
          open: { $sum: { $cond: [{ $gt: ["$bal", 0.009] }, 1, 0] } },
        },
      },
    ]),
    SupplierPayment.aggregate<{ _id: Types.ObjectId; advance: number }>([
      { $match: { unallocated: { $gt: 0 }, ...(supplierIds ? { supplier: { $in: supplierIds } } : {}) } },
      { $group: { _id: "$supplier", advance: { $sum: "$unallocated" } } },
    ]),
  ]);
  const map = new Map<string, { billed: number; paid: number; overdue: number; openBills: number; advance: number; balance: number }>();
  for (const p of pos) {
    map.set(String(p._id), { billed: round2(p.billed), paid: round2(p.paid), overdue: round2(p.overdue), openBills: p.open, advance: 0, balance: 0 });
  }
  for (const a of advances) {
    const row = map.get(String(a._id)) ?? { billed: 0, paid: 0, overdue: 0, openBills: 0, advance: 0, balance: 0 };
    row.advance = round2(a.advance);
    map.set(String(a._id), row);
  }
  for (const row of map.values()) row.balance = round2(row.billed - row.paid - row.advance);
  return map;
};

router.get("/suppliers", async (req, res) => {
  const filter: Record<string, unknown> = {};
  const search = str(req.query.search);
  if (search) {
    const rx = new RegExp(escapeRegex(search), "i");
    filter.$or = [{ name: rx }, { contactName: rx }, { phone: rx }, { gstin: rx }];
  }
  if (req.query.active === "true") filter.isActive = true;
  const suppliers = await Supplier.find(filter).sort({ name: 1 }).limit(500).lean();
  const payables = await payablesBySupplier(suppliers.map((s) => s._id));
  res.json({ success: true, items: suppliers.map((s) => ({ ...s, payable: payables.get(String(s._id)) ?? null })) });
});

router.post("/suppliers", async (req, res) => {
  const supplier = await Supplier.create(parse(supplierInput, req.body));
  res.status(201).json({ success: true, supplier });
});

router.patch("/suppliers/:id", async (req, res) => {
  const supplier = await Supplier.findByIdAndUpdate(req.params.id, parse(supplierInput.partial(), req.body), {
    returnDocument: "after",
    runValidators: true,
  });
  if (!supplier) throw notFound("Supplier");
  await PurchaseOrder.updateMany({ supplier: supplier._id }, { supplierName: supplier.name });
  res.json({ success: true, supplier });
});

router.get("/payables", async (_req, res) => {
  const map = await payablesBySupplier();
  const suppliers = await Supplier.find({ _id: { $in: [...map.keys()] } }).select("name phone paymentTermsDays").lean();
  const items = suppliers
    .map((s) => ({ supplier: s, ...map.get(String(s._id))! }))
    .filter((r) => Math.abs(r.balance) > 0.009 || r.advance > 0)
    .sort((a, b) => b.balance - a.balance);
  const totals = items.reduce((t, r) => ({ balance: t.balance + r.balance, overdue: t.overdue + r.overdue }), { balance: 0, overdue: 0 });
  res.json({ success: true, items, totals: { balance: round2(totals.balance), overdue: round2(totals.overdue) } });
});

/* ---------------- purchase orders ---------------- */

const poLineInput = z.object({
  product: objectId,
  quantity: z.number().int().min(1).max(1000000),
  unitCost: z.number().min(0),
  gstRate: z.number().min(0).max(28).optional(),
});

const poInput = z.object({
  supplier: objectId,
  items: z.array(poLineInput).min(1).max(300),
  expectedDate: z.coerce.date().optional().nullable(),
  notes: z.string().max(1000).optional(),
  status: z.enum(["draft", "ordered"]).optional(),
});

/** Validates products and fills the snapshot fields of PO lines. */
const buildLines = async (lines: z.infer<typeof poLineInput>[]) => {
  const ids = [...new Set(lines.map((l) => l.product))];
  const products = await Product.find({ _id: { $in: ids } }).select("sku name packSize gstRate").lean();
  const byId = new Map(products.map((p) => [String(p._id), p]));
  return lines.map((l) => {
    const p = byId.get(l.product);
    if (!p) throw new AppError("A product on this purchase order no longer exists", 400);
    return { product: p._id, sku: p.sku, name: p.name, packSize: p.packSize, quantity: l.quantity, receivedQty: 0, unitCost: l.unitCost, gstRate: l.gstRate ?? p.gstRate };
  });
};

const totalOf = (items: { quantity: number; unitCost: number; gstRate?: number | null }[]) =>
  round2(items.reduce((s, i) => s + lineValue(i.quantity, i.unitCost, i.gstRate ?? 0), 0));

router.get("/purchases", async (req, res) => {
  const { page, limit, skip } = pagination(req);
  const filter: Record<string, unknown> = {};
  const status = str(req.query.status);
  if (status) filter.status = { $in: status.split(",").filter((s) => (PO_STATUSES as readonly string[]).includes(s)) };
  const supplier = str(req.query.supplier);
  if (supplier) filter.supplier = supplier;
  const paymentStatus = str(req.query.paymentStatus);
  if (paymentStatus) filter.paymentStatus = paymentStatus;
  const search = str(req.query.search);
  if (search) {
    const rx = new RegExp(escapeRegex(search), "i");
    filter.$or = [{ poNumber: rx }, { supplierName: rx }, { "receipts.supplierInvoiceNo": rx }];
  }
  const [items, total] = await Promise.all([
    PurchaseOrder.find(filter).select("-receipts -statusHistory").sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    PurchaseOrder.countDocuments(filter),
  ]);
  res.json(paged(items, total, page, limit));
});

router.get("/purchases/:id", async (req, res) => {
  const po = await PurchaseOrder.findById(req.params.id)
    .populate("supplier")
    .populate("receipts.by", "name")
    .populate("statusHistory.by", "name")
    .lean();
  if (!po) throw notFound("Purchase order");
  const payments = await SupplierPayment.find({ "allocations.po": po._id, voided: { $ne: true } }).sort({ paidAt: -1 }).lean();
  res.json({ success: true, po, payments });
});

router.post("/purchases", async (req, res) => {
  const body = parse(poInput, req.body);
  const supplier = await Supplier.findById(body.supplier).lean();
  if (!supplier) throw notFound("Supplier");
  if (!supplier.isActive) throw new AppError("This supplier is inactive", 400);
  const items = await buildLines(body.items);
  const fy = financialYear();
  const poNumber = `PO/${fy}/${String(await nextSequence(`po:${fy}`)).padStart(5, "0")}`;
  const status = body.status ?? "draft";
  const po = await PurchaseOrder.create({
    poNumber,
    supplier: supplier._id,
    supplierName: supplier.name,
    status,
    items,
    orderedTotal: totalOf(items),
    expectedDate: body.expectedDate ?? new Date(Date.now() + (supplier.leadTimeDays ?? 0) * 86400000),
    notes: body.notes,
    statusHistory: [{ status, by: req.user!.id }],
    createdBy: req.user!.id,
  });
  res.status(201).json({ success: true, po });
});

/** Editing is allowed until goods start arriving. */
router.patch("/purchases/:id", async (req, res) => {
  const body = parse(poInput.omit({ status: true }).partial(), req.body);
  const po = await PurchaseOrder.findById(req.params.id);
  if (!po) throw notFound("Purchase order");
  if (!["draft", "ordered"].includes(po.status)) throw new AppError("Only draft or ordered purchase orders can be edited", 400);
  if (body.supplier && body.supplier !== String(po.supplier)) {
    const supplier = await Supplier.findById(body.supplier).lean();
    if (!supplier) throw notFound("Supplier");
    po.supplier = supplier._id;
    po.supplierName = supplier.name;
  }
  if (body.items) {
    po.set("items", await buildLines(body.items));
    po.orderedTotal = totalOf(po.items);
  }
  if (body.expectedDate !== undefined) po.expectedDate = body.expectedDate ?? undefined;
  if (body.notes !== undefined) po.notes = body.notes;
  await po.save();
  res.json({ success: true, po });
});

const NEXT_PO_STATUS: Partial<Record<PoStatus, PoStatus[]>> = {
  draft: ["ordered", "cancelled"],
  ordered: ["cancelled"],
  partial: ["closed"],
};

router.post("/purchases/:id/status", async (req, res) => {
  const body = parse(z.object({ status: z.enum(["ordered", "cancelled", "closed"]), note: z.string().max(300).optional() }), req.body);
  const po = await PurchaseOrder.findById(req.params.id);
  if (!po) throw notFound("Purchase order");
  if (!NEXT_PO_STATUS[po.status as PoStatus]?.includes(body.status)) {
    throw new AppError(`Cannot move a purchase order from "${po.status}" to "${body.status}"`, 400);
  }
  po.status = body.status;
  po.statusHistory.push({ status: body.status, at: new Date(), by: new Types.ObjectId(req.user!.id), note: body.note });
  await po.save();
  res.json({ success: true, po });
});

/** Settles supplier advances (unallocated payments) against POs with a balance, oldest first. */
/**
 * Adds up to `max` to one PO's amountPaid and returns what was applied. Compare-and-set on
 * amountPaid (and bumps __v so a concurrent document save of the same PO notices), so two
 * settlements at the same moment cannot overwrite each other.
 */
const payIntoPo = async (poId: Types.ObjectId, max: number) => {
  for (let attempt = 0; attempt < 5; attempt++) {
    const po = await PurchaseOrder.findById(poId).select("receivedValue amountPaid status").lean();
    if (!po || po.status === "cancelled") return 0;
    const paid = po.amountPaid ?? 0;
    const take = round2(Math.min(max, poBalance(po)));
    if (take <= 0) return 0;
    const next = round2(paid + take);
    const done = await PurchaseOrder.updateOne(
      { _id: poId, status: { $ne: "cancelled" }, $or: [{ amountPaid: paid }, ...(paid === 0 ? [{ amountPaid: null }] : [])] },
      { $set: { amountPaid: next, paymentStatus: paymentStatusFor({ receivedValue: po.receivedValue, amountPaid: next }) }, $inc: { __v: 1 } }
    );
    if (done.modifiedCount) return take;
  }
  return 0; // busy: leave the rest as an advance for the next settlement
};

/** Takes `amount` back off a PO in one atomic pipeline update (never below 0, status recomputed). */
const unpayPo = async (poId: Types.ObjectId, amount: number) => {
  const paid = { $max: [0, { $round: [{ $subtract: [{ $ifNull: ["$amountPaid", 0] }, amount] }, 2] }] };
  await PurchaseOrder.updateOne({ _id: poId }, [
    { $set: { amountPaid: paid } },
    {
      $set: {
        paymentStatus: {
          $cond: [
            { $lte: ["$amountPaid", 0] },
            "unpaid",
            { $cond: [{ $lte: [{ $subtract: [{ $ifNull: ["$receivedValue", 0] }, "$amountPaid"] }, 0.009] }, "paid", "partial"] },
          ],
        },
      },
    },
    { $set: { __v: { $add: [{ $ifNull: ["$__v", 0] }, 1] } } }, // so a PO edit in flight sees the change
  ]);
};

const settleSupplier = async (supplier: Types.ObjectId | string) => {
  const payments = await SupplierPayment.find({ supplier, unallocated: { $gt: 0 }, voided: { $ne: true } })
    .select("_id unallocated preferredPo")
    .sort({ paidAt: 1, createdAt: 1 })
    .lean();
  for (const payment of payments) {
    // claim this payment's advance so a concurrent settlement cannot spend it too
    const claimed = await SupplierPayment.updateOne(
      { _id: payment._id, voided: { $ne: true }, unallocated: payment.unallocated },
      { $set: { unallocated: 0 } }
    );
    if (!claimed.modifiedCount) continue;
    const open = await PurchaseOrder.find({ supplier, status: { $ne: "cancelled" }, paymentStatus: { $in: ["unpaid", "partial"] } })
      .select("_id poNumber")
      .sort({ createdAt: 1 })
      .lean();
    const prefer = payment.preferredPo ? String(payment.preferredPo) : "";
    if (prefer) open.sort((a, b) => (String(a._id) === prefer ? -1 : String(b._id) === prefer ? 1 : 0));
    let left = round2(payment.unallocated ?? 0);
    const allocations: { po: Types.ObjectId; poNumber: string; amount: number }[] = [];
    for (const po of open) {
      if (left <= 0) break;
      const take = await payIntoPo(po._id, left);
      if (take <= 0) continue;
      allocations.push({ po: po._id, poNumber: po.poNumber, amount: take });
      left = round2(left - take);
    }
    // hand back what was not used; if the payment was voided meanwhile, undo what was applied
    const handedBack = await SupplierPayment.updateOne(
      { _id: payment._id, voided: { $ne: true } },
      { $set: { unallocated: left }, ...(allocations.length ? { $push: { allocations: { $each: allocations } } } : {}) }
    );
    if (!handedBack.modifiedCount) {
      for (const a of allocations) await unpayPo(a.po, a.amount);
    }
    if (left > 0) break; // nothing left to settle against
  }
};

router.post("/purchases/:id/receive", async (req, res) => {
  const body = parse(
    z.object({
      lines: z.array(z.object({ item: objectId, quantity: z.number().int().min(1) })).min(1).max(300),
      supplierInvoiceNo: z.string().max(60).optional(),
      note: z.string().max(300).optional(),
      unitCosts: z.record(z.string(), z.number().min(0)).optional(), // item id -> corrected cost from the supplier bill
    }),
    req.body
  );
  const po = await PurchaseOrder.findById(req.params.id);
  if (!po) throw notFound("Purchase order");
  if (!["ordered", "partial"].includes(po.status)) {
    throw new AppError(po.status === "draft" ? "Mark the purchase order as ordered before receiving goods" : `Cannot receive against a ${po.status} purchase order`, 400);
  }

  const received: { item: Types.ObjectId; product: Types.ObjectId; name: string; quantity: number; unitCost: number }[] = [];
  for (const line of body.lines) {
    const item = po.items.id(line.item);
    if (!item) throw new AppError("A line on this receipt is not on the purchase order", 400);
    const pending = item.quantity - (item.receivedQty ?? 0);
    if (line.quantity > pending) throw new AppError(`${item.name}: only ${pending} still to receive`, 400);
    const corrected = body.unitCosts?.[line.item];
    if (corrected !== undefined) item.unitCost = corrected;
    item.receivedQty = (item.receivedQty ?? 0) + line.quantity;
    received.push({ item: item._id, product: item.product, name: item.name ?? "", quantity: line.quantity, unitCost: item.unitCost });
  }
  const value = round2(
    received.reduce((s, r) => s + lineValue(r.quantity, r.unitCost, po.items.id(r.item)?.gstRate ?? 0), 0)
  );
  po.receivedValue = round2((po.receivedValue ?? 0) + value);
  po.orderedTotal = totalOf(po.items);
  po.receipts.push({ at: new Date(), by: new Types.ObjectId(req.user!.id), supplierInvoiceNo: body.supplierInvoiceNo, note: body.note, lines: received.map(({ item, product, name, quantity }) => ({ item, product, name, quantity })), value });
  const complete = po.items.every((i) => (i.receivedQty ?? 0) >= i.quantity);
  const next = complete ? "received" : "partial";
  if (next !== po.status) po.statusHistory.push({ status: next, at: new Date(), by: new Types.ObjectId(req.user!.id) });
  po.status = next;
  po.paymentStatus = paymentStatusFor(po);
  if (!po.dueDate) {
    const supplier = await Supplier.findById(po.supplier).select("paymentTermsDays").lean();
    po.dueDate = new Date(Date.now() + (supplier?.paymentTermsDays ?? 0) * 86400000);
  }

  // save the PO first: a concurrent receive fails here, before any stock moves
  try {
    await po.save();
  } catch (e) {
    if (e instanceof mongoose.Error.VersionError) throw new AppError("This purchase order was just updated by someone else. Reload and try again.", 409);
    throw e;
  }

  for (const r of received) {
    const updated = await adjustStock(r.product, r.quantity, "purchase", po.poNumber, req.user!.id, body.supplierInvoiceNo ? `Bill ${body.supplierInvoiceNo}` : undefined);
    if (!updated) continue;
    // weighted average cost: old stock at old cost + new stock at bill cost
    const current = await Product.findById(r.product).select("+costPrice").lean();
    const before = Math.max(0, updated.stock - r.quantity);
    const oldCost = current?.costPrice ?? 0;
    const cost = before > 0 && oldCost > 0 ? (before * oldCost + r.quantity * r.unitCost) / (before + r.quantity) : r.unitCost;
    await Product.updateOne({ _id: r.product }, { costPrice: round2(cost) });
  }

  await settleSupplier(po.supplier);
  await Promise.all([cacheBust("stock:"), cacheBust("dash:")]); // received goods change stock only
  res.json({ success: true, po: await PurchaseOrder.findById(po._id) });
});

/* ---------------- supplier payments ---------------- */

router.get("/supplier-payments", async (req, res) => {
  const { page, limit, skip } = pagination(req);
  const filter: Record<string, unknown> = {};
  const supplier = str(req.query.supplier);
  if (supplier) filter.supplier = supplier;
  const [items, total] = await Promise.all([
    SupplierPayment.find(filter).populate("supplier", "name").populate("recordedBy", "name").sort({ paidAt: -1 }).skip(skip).limit(limit).lean(),
    SupplierPayment.countDocuments(filter),
  ]);
  res.json(paged(items, total, page, limit));
});

router.post("/supplier-payments", async (req, res) => {
  const body = parse(
    z.object({
      supplier: objectId,
      amount: z.number().positive(),
      mode: z.enum(["cash", "upi", "bank_transfer", "cheque", "card"]),
      reference: z.string().max(80).optional(),
      note: z.string().max(300).optional(),
      purchaseOrder: objectId.optional(),
      paidAt: z.coerce.date().optional(),
    }),
    req.body
  );
  if (!(await Supplier.exists({ _id: body.supplier }))) throw notFound("Supplier");
  if (body.purchaseOrder && !(await PurchaseOrder.exists({ _id: body.purchaseOrder, supplier: body.supplier }))) {
    throw new AppError("That purchase order is not from this supplier", 400);
  }
  // a double click or retried request with the same key returns the payment already recorded
  const key = idempotencyKey(req);
  const findSame = () => SupplierPayment.findOne({ supplier: body.supplier, idempotencyKey: key });
  const earlier = key ? await findSame() : null;
  if (earlier) return void res.status(200).json({ success: true, payment: earlier });
  const fy = financialYear();
  let payment;
  try {
    payment = await SupplierPayment.create({
    paymentNumber: `SPAY/${fy}/${String(await nextSequence(`spay:${fy}`)).padStart(5, "0")}`,
    supplier: body.supplier,
    amount: round2(body.amount),
    mode: body.mode,
    reference: body.reference,
    note: body.note,
    paidAt: body.paidAt ?? new Date(),
    unallocated: round2(body.amount),
    preferredPo: body.purchaseOrder,
    recordedBy: req.user!.id,
    idempotencyKey: key,
  });
  } catch (e) {
    const same = key && (e as { code?: number }).code === 11000 ? await findSame() : null;
    if (same) return void res.status(200).json({ success: true, payment: same });
    throw e;
  }
  await settleSupplier(body.supplier);
  res.status(201).json({ success: true, payment: await SupplierPayment.findById(payment._id) });
});

/** Cancels a supplier payment recorded by mistake: its money comes back off every PO it settled. */
router.post("/supplier-payments/:id/void", async (req, res) => {
  const { reason } = parse(z.object({ reason: z.string().trim().min(3).max(300) }), req.body);
  const payment = await SupplierPayment.findOneAndUpdate(
    { _id: req.params.id, voided: { $ne: true } },
    { $set: { voided: true, unallocated: 0, voidedAt: new Date(), voidedBy: req.user!.id, voidReason: reason } },
    { returnDocument: "after" }
  );
  if (!payment) {
    if (!(await SupplierPayment.exists({ _id: req.params.id }))) throw notFound("Supplier payment");
    throw new AppError("This payment is already voided", 409);
  }
  for (const a of payment.allocations) {
    if (!a.po || !(a.amount ?? 0)) continue;
    await unpayPo(a.po, a.amount ?? 0);
  }
  await settleSupplier(payment.supplier); // other advances may now settle the reopened bills
  res.json({ success: true, payment });
});

/* ---------------- reorder suggestions ---------------- */

/**
 * Products at or below their alert level, with 30-day sales velocity, quantity already
 * on open purchase orders, the last supplier and cost, and a suggested order quantity
 * (about three weeks of sales, at least twice the alert level, minus stock and what is on order).
 */
router.get("/reorder", async (req, res) => {
  const days = 30;
  const coverDays = Math.min(90, Math.max(7, Number(req.query.coverDays) || 21));
  const products = await Product.find({ isActive: true, trackInventory: true, $expr: { $lte: ["$stock", "$lowStockThreshold"] } })
    .select("name sku packSize stock lowStockThreshold gstRate +costPrice")
    .sort({ stock: 1 })
    .limit(300)
    .lean();
  const ids = products.map((p) => p._id);
  const since = new Date(Date.now() - days * 86400000);
  const [sales, onOrder, last] = await Promise.all([
    Order.aggregate<{ _id: Types.ObjectId; qty: number }>([
      { $match: { status: { $ne: "cancelled" }, createdAt: { $gte: since } } },
      { $unwind: "$items" },
      { $match: { "items.product": { $in: ids } } },
      { $group: { _id: "$items.product", qty: { $sum: "$items.quantity" } } },
    ]),
    PurchaseOrder.aggregate<{ _id: Types.ObjectId; qty: number }>([
      { $match: { status: { $in: ["draft", "ordered", "partial"] } } },
      { $unwind: "$items" },
      { $match: { "items.product": { $in: ids } } },
      { $group: { _id: "$items.product", qty: { $sum: { $subtract: ["$items.quantity", "$items.receivedQty"] } } } },
    ]),
    PurchaseOrder.aggregate<{ _id: Types.ObjectId; supplier: Types.ObjectId; supplierName: string; unitCost: number }>([
      { $match: { status: { $ne: "cancelled" } } },
      { $sort: { createdAt: -1 } },
      { $unwind: "$items" },
      { $match: { "items.product": { $in: ids } } },
      { $group: { _id: "$items.product", supplier: { $first: "$supplier" }, supplierName: { $first: "$supplierName" }, unitCost: { $first: "$items.unitCost" } } },
    ]),
  ]);
  const soldMap = new Map(sales.map((s) => [String(s._id), s.qty]));
  const onOrderMap = new Map(onOrder.map((s) => [String(s._id), s.qty]));
  const lastMap = new Map(last.map((s) => [String(s._id), s]));
  const items = products.map((p) => {
    const sold = soldMap.get(String(p._id)) ?? 0;
    const perDay = sold / days;
    const pending = onOrderMap.get(String(p._id)) ?? 0;
    const target = Math.max(Math.ceil(perDay * coverDays), p.lowStockThreshold * 2, 1);
    const l = lastMap.get(String(p._id));
    return {
      product: { _id: p._id, name: p.name, sku: p.sku, packSize: p.packSize, gstRate: p.gstRate },
      stock: p.stock,
      lowStockThreshold: p.lowStockThreshold,
      sold30d: sold,
      perDay: round2(perDay),
      daysLeft: perDay > 0 ? Math.max(0, Math.floor(p.stock / perDay)) : null,
      onOrder: pending,
      suggested: Math.max(0, target - Math.max(0, p.stock) - pending),
      lastSupplier: l ? { _id: l.supplier, name: l.supplierName } : null,
      unitCost: l?.unitCost ?? p.costPrice ?? 0,
    };
  });
  res.json({ success: true, coverDays, items });
});

export default router;
