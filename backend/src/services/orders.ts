import { randomInt } from "node:crypto";
import { Types } from "mongoose";
import { cacheBust } from "../config/redis.js";
import { Product, StockMovement } from "../models/Catalog.js";
import { financialYear, nextSequence } from "../models/Finance.js";
import { Order, type OrderDoc, type OrderStatus } from "../models/Order.js";
import { getSettings } from "../models/Settings.js";
import { User } from "../models/User.js";
import { AppError } from "../utils/AppError.js";
import { round2 } from "../utils/http.js";
import { applyAdvances, createPayment, outstandingFor } from "./payments.js";
import { gstBreakup, loadPricingContext, unitPriceFor } from "./pricing.js";

const DELIVERY_GST_RATE = 18;

/**
 * Which statuses may follow which. The flow is:
 *   placed -> confirmed (admin accepts) -> out_for_delivery (handed to the delivery person with
 *   the GST invoice) -> delivered (the customer's OTP, relayed by the delivery person).
 * processing / packed / picked / dispatched belong to the older step-by-step flow; orders already
 * in one of them can still be handed over.
 */
export const NEXT_STATUS: Record<OrderStatus, OrderStatus[]> = {
  placed: ["confirmed", "cancelled"],
  confirmed: ["out_for_delivery", "cancelled"],
  processing: ["out_for_delivery", "cancelled"],
  packed: ["out_for_delivery", "cancelled"],
  picked: ["out_for_delivery"],
  dispatched: ["out_for_delivery"],
  // "confirmed" = back to the warehouse: the delivery failed (outlet closed, customer refused);
  // the goods and the same invoice can be handed over again later
  out_for_delivery: ["delivered", "confirmed"],
  delivered: [],
  cancelled: [],
};

export const DELIVERY_STATUSES: OrderStatus[] = ["picked", "dispatched", "out_for_delivery", "delivered"];

/** A GST invoice may be issued only once goods are packed; from then on the order cannot be cancelled. */
export const INVOICEABLE: string[] = ["packed", "picked", "dispatched", "out_for_delivery", "delivered"];

export interface QuoteItem {
  product: Types.ObjectId;
  sku: string;
  name: string;
  brand: string;
  packSize: string;
  unitLabel: string;
  image: string;
  hsn: string;
  binLocation: string;
  quantity: number;
  mrp: number;
  unitPrice: number;
  priceSource: string;
  gstRate: number;
  taxableValue: number;
  cgst: number;
  sgst: number;
  igst: number;
  lineTotal: number;
}

export interface CartLine {
  product: string; // Mongo id or slug
  quantity: number;
}

const isObjectId = (v: string) => /^[a-f\d]{24}$/i.test(v);

/** Prices a cart for a customer without saving anything (used for checkout preview and placement). */
export const quoteCart = async (customerId: string, lines: CartLine[], addressId?: string) => {
  if (!lines.length) throw new AppError("Your cart is empty", 400);
  const [settings, customer] = await Promise.all([getSettings(), User.findById(customerId).lean()]);
  if (!customer) throw new AppError("Customer not found", 404);

  const ids = lines.filter((l) => isObjectId(l.product)).map((l) => l.product);
  const slugs = lines.filter((l) => !isObjectId(l.product)).map((l) => l.product.toLowerCase());
  const products = await Product.find({
    isActive: true,
    $or: [{ _id: { $in: ids } }, { slug: { $in: slugs } }],
  })
    .select("+costPrice")
    .lean();
  const byKey = new Map<string, (typeof products)[number]>();
  for (const p of products) {
    byKey.set(String(p._id), p);
    byKey.set(p.slug, p);
  }

  // an address that was asked for but is not on this account is an error, never silently
  // swapped for the default one (the goods would go to a different outlet)
  const chosen = addressId ? customer.addresses.find((a) => String(a._id) === addressId) : undefined;
  if (addressId && !chosen) throw new AppError("The selected delivery address was not found. Choose another address.", 400);
  const address = chosen || customer.addresses.find((a) => a.isDefault) || customer.addresses[0];
  const customerState = address?.stateCode || customer.business?.gstin?.slice(0, 2) || settings.stateCode;
  const interState = Boolean(customerState && settings.stateCode && customerState !== settings.stateCode);

  const ctx = await loadPricingContext(customerId, products.map((p) => p._id), customer);
  const problems: string[] = [];
  // one line per product: the same product listed twice (by id and slug, or twice) is added up,
  // so the minimum / maximum order quantity and slab prices apply to the real total
  const merged = new Map<string, { p: (typeof products)[number]; qty: number }>();
  for (const line of lines) {
    const p = byKey.get(line.product) ?? byKey.get(line.product.toLowerCase());
    if (!p) {
      problems.push(`An item in your cart is no longer available`);
      continue;
    }
    const m = merged.get(String(p._id));
    if (m) m.qty += Math.floor(line.quantity);
    else merged.set(String(p._id), { p, qty: Math.floor(line.quantity) });
  }
  const items: QuoteItem[] = [];
  for (const { p, qty } of merged.values()) {
    if (qty < p.minOrderQty) problems.push(`${p.name}: minimum order is ${p.minOrderQty}`);
    if (p.maxOrderQty && qty > p.maxOrderQty) problems.push(`${p.name}: maximum order is ${p.maxOrderQty}`);
    if (p.trackInventory && p.stock < qty) {
      problems.push(p.stock > 0 ? `${p.name}: only ${p.stock} left in stock` : `${p.name} is out of stock`);
    }
    const { unitPrice, source } = unitPriceFor(p, qty, ctx);
    const tax = gstBreakup(unitPrice * qty, p.gstRate, settings.pricesIncludeGst, interState);
    items.push({
      product: p._id,
      sku: p.sku,
      name: p.name,
      brand: p.brand,
      packSize: p.packSize,
      unitLabel: p.unitLabel,
      image: p.image,
      hsn: p.hsn,
      binLocation: p.binLocation,
      quantity: qty,
      mrp: p.mrp,
      unitPrice,
      priceSource: source,
      gstRate: p.gstRate,
      ...tax,
    });
  }

  const subtotal = round2(items.reduce((s, i) => s + i.lineTotal, 0));
  const deliveryFee =
    settings.freeDeliveryThreshold && subtotal >= settings.freeDeliveryThreshold ? 0 : settings.deliveryFee;
  const deliveryTax = gstBreakup(deliveryFee, DELIVERY_GST_RATE, true, interState);
  const sum = (k: "taxableValue" | "cgst" | "sgst" | "igst") =>
    round2(items.reduce((s, i) => s + i[k], 0) + deliveryTax[k]);
  const raw = subtotal + deliveryFee;
  const grandTotal = Math.round(raw);

  if (settings.minOrderValue && subtotal < settings.minOrderValue) {
    problems.push(`Minimum order value is ₹${settings.minOrderValue}`);
  }

  return {
    customer,
    address,
    settings,
    interState,
    items,
    subtotal,
    deliveryFee,
    taxableTotal: sum("taxableValue"),
    cgstTotal: sum("cgst"),
    sgstTotal: sum("sgst"),
    igstTotal: sum("igst"),
    roundOff: round2(grandTotal - raw),
    grandTotal,
    problems,
    /** for placing the order without reading the products again (never sent to the customer) */
    stockTracked: new Set(products.filter((p) => p.trackInventory).map((p) => String(p._id))),
    unitCosts: products.map((p) => ({ product: p._id, unitCost: p.costPrice ?? 0 })),
  };
};

const adjustStock = async (
  productId: Types.ObjectId | string,
  delta: number,
  type: "sale" | "cancel" | "return" | "purchase" | "adjustment" | "damage",
  reference: string,
  by?: string,
  note?: string
) => {
  const filter: Record<string, unknown> = { _id: productId };
  if (delta < 0) filter.stock = { $gte: -delta };
  const updated = await Product.findOneAndUpdate(filter, { $inc: { stock: delta } }, { returnDocument: "after" });
  if (!updated) return null;
  await StockMovement.create({
    product: productId,
    type,
    quantity: delta,
    balanceAfter: updated.stock,
    reference,
    note,
    by,
  });
  return updated;
};
export { adjustStock };

type PlaceOrderInput = {
  items: CartLine[];
  addressId?: string;
  paymentMode: "cod" | "credit" | "prepaid";
  deliverySlot?: string;
  notes?: string;
  /** Sent by the client per checkout attempt; a repeat with the same key returns the first order. */
  idempotencyKey?: string;
};

/**
 * Holds a short per-customer lock while a credit order is checked and saved, so two orders
 * placed at the same moment cannot both pass the credit-limit check. The lock expires by
 * itself after 30 seconds in case the server stops mid-way.
 */
/** The account is busy with another order; trying again shortly will work. */
export class AccountBusyError extends AppError {
  constructor() {
    super("Another order for this account is being placed right now. Please try again in a moment.", 409);
  }
}

const lockCustomer = async (customerId: string) => {
  const now = new Date();
  const got = await User.updateOne(
    { _id: customerId, $or: [{ orderLockUntil: null }, { orderLockUntil: { $lt: now } }] },
    { $set: { orderLockUntil: new Date(now.getTime() + 30000) } }
  );
  if (!got.modifiedCount) throw new AccountBusyError();
  return () => User.updateOne({ _id: customerId }, { $unset: { orderLockUntil: 1 } });
};

/**
 * Every order is placed under the customer's short lock: two submits at the same moment (a
 * double click, a network retry) cannot both go through. With an idempotency key, a retry of
 * an order that was already placed returns that order instead of placing it again.
 */
export const placeOrder = async (customerId: string, input: PlaceOrderInput) => {
  const release = await lockCustomer(customerId);
  try {
    if (input.idempotencyKey) {
      const existing = await Order.findOne({ customer: customerId, idempotencyKey: input.idempotencyKey });
      if (existing) return existing;
    }
    return await placeOrderUnlocked(customerId, input);
  } finally {
    await release();
  }
};

const placeOrderUnlocked = async (customerId: string, input: PlaceOrderInput) => {
  const q = await quoteCart(customerId, input.items, input.addressId);
  const { customer, settings } = q;

  // also stops standing orders from ordering for a disabled or suspended account
  if (!customer.isActive || customer.verification?.status === "suspended") {
    throw new AppError("This account is disabled and cannot place orders", 403);
  }
  if (settings.requireVerificationToOrder && customer.verification?.status !== "verified") {
    throw new AppError("Your business account is awaiting verification. You can order once it is approved.", 403);
  }
  if (!q.address) throw new AppError("Please add a delivery address", 400);
  if (q.problems.length) throw new AppError(q.problems.join("; "), 409);

  if (input.paymentMode === "cod" && !settings.codEnabled) throw new AppError("Cash on delivery is not available", 400);
  if (input.paymentMode === "credit") {
    if (!settings.creditEnabled || !customer.credit?.limit) {
      throw new AppError("Credit billing is not enabled for your account", 400);
    }
    const dues = await outstandingFor(customerId);
    const available = round2(customer.credit.limit - dues.net);
    if (q.grandTotal > available) {
      throw new AppError(`Credit limit exceeded. Available credit: ₹${Math.max(0, available)}`, 400);
    }
  }

  const fy = financialYear();
  const seq = await nextSequence(`order:${fy}`);
  const orderNumber = `SH${fy.replace("-", "")}${String(seq).padStart(6, "0")}`;

  // reserve stock; give back everything taken if any later step fails
  const taken: { id: Types.ObjectId; qty: number }[] = [];
  const rollback = async () => {
    for (const t of taken) await adjustStock(t.id, t.qty, "cancel", orderNumber, customerId, "rollback");
  };
  const items = q.items.map((i) => ({ ...i, stockTaken: false }));
  // take the stock of all lines at once (each take is conditional, so stock never goes negative);
  // if any line is short, put back the ones taken and report it
  const tracked = items.filter((i) => q.stockTracked.has(String(i.product)));
  const takes = await Promise.all(
    tracked.map(async (item) => {
      const updated = await Product.findOneAndUpdate(
        { _id: item.product, stock: { $gte: item.quantity } },
        { $inc: { stock: -item.quantity } },
        { returnDocument: "after", projection: { stock: 1 } }
      ).lean();
      return { item, balance: updated ? updated.stock : null };
    })
  );
  const short = takes.find((t) => t.balance === null);
  if (short) {
    await Promise.all(
      takes.filter((t) => t.balance !== null).map((t) => Product.updateOne({ _id: t.item.product }, { $inc: { stock: t.item.quantity } }))
    );
    throw new AppError(`${short.item.name} just went out of stock. Please update your cart.`, 409);
  }
  if (takes.length) {
    await StockMovement.insertMany(
      takes.map((t) => ({ product: t.item.product, type: "sale", quantity: -t.item.quantity, balanceAfter: t.balance, reference: orderNumber, by: customerId }))
    );
  }
  for (const t of takes) {
    taken.push({ id: t.item.product, qty: t.item.quantity });
    t.item.stockTaken = true;
  }

  let order;
  try {
    const a = q.address;
    order = await Order.create({
      orderNumber,
      customer: customerId,
      customerSnapshot: {
        name: customer.name,
        businessName: customer.business?.name,
        phone: customer.phone,
        email: customer.email,
        gstin: customer.business?.gstin,
      },
      shippingAddress: {
        label: a.label,
        line1: a.line1,
        line2: a.line2,
        landmark: a.landmark,
        city: a.city,
        state: a.state,
        stateCode: a.stateCode,
        pincode: a.pincode,
        contactName: a.contactName || customer.name,
        contactPhone: a.contactPhone || customer.phone,
        lat: a.lat,
        lng: a.lng,
      },
      items,
      itemCosts: q.unitCosts, // purchase cost at the time of sale, for margin reports
      subtotal: q.subtotal,
      taxableTotal: q.taxableTotal,
      cgstTotal: q.cgstTotal,
      sgstTotal: q.sgstTotal,
      igstTotal: q.igstTotal,
      deliveryFee: q.deliveryFee,
      roundOff: q.roundOff,
      grandTotal: q.grandTotal,
      interState: q.interState,
      status: "placed",
      statusHistory: [{ status: "placed", by: customerId }],
      paymentMode: input.paymentMode,
      deliverySlot: input.deliverySlot,
      notes: input.notes,
      dueDate:
        input.paymentMode === "credit"
          ? new Date(Date.now() + (customer.credit?.termsDays ?? 0) * 86400000)
          : undefined,
      deliveryOtp: String(randomInt(100000, 1000000)), // 6 digits: 900,000 possible codes
      idempotencyKey: input.idempotencyKey,
    });
  } catch (e) {
    await rollback();
    throw e;
  }

  // The order exists from here on: a failure in these follow-ups must not report the order as
  // failed (the customer would retry and order twice). Advances are applied again later anyway.
  try {
    await applyAdvances(customerId);
  } catch (e) {
    console.error(`[orders] applying advances to ${orderNumber} failed: ${(e as Error).message}`);
  }
  // stock changed; product details did not, so the big product cache stays
  await Promise.all([cacheBust("dash:"), cacheBust("stock:")]);
  return (await Order.findById(order._id).catch(() => null)) ?? order;
};

/**
 * Generates the GST invoice number for an order if it does not have one yet.
 * The order is claimed first (invoice.date set atomically) so two simultaneous
 * requests can never take two numbers for one order and leave a gap in the series.
 */
export const ensureInvoice = async (order: OrderDoc) => {
  if (order.invoice?.number) return order;
  const date = new Date();
  const claimed = await Order.updateOne(
    { _id: order._id, "invoice.number": null, "invoice.date": null },
    { $set: { "invoice.date": date } }
  );
  if (!claimed.modifiedCount) {
    const fresh = await Order.findById(order._id).select("invoice").lean();
    if (!fresh?.invoice?.number) throw new AppError("The invoice is being generated. Try again in a moment.", 409);
    order.set("invoice", fresh.invoice);
    return order;
  }
  try {
    const settings = await getSettings();
    const fy = financialYear(date);
    const seq = await nextSequence(`invoice:${fy}`);
    const invoice = { number: `${settings.invoicePrefix}/${fy}/${String(seq).padStart(5, "0")}`, date };
    await Order.updateOne({ _id: order._id }, { $set: { invoice } });
    order.set("invoice", invoice);
    return order;
  } catch (e) {
    // release the claim so the invoice can be generated later
    await Order.updateOne({ _id: order._id, "invoice.number": null }, { $unset: { "invoice.date": 1 } });
    throw e;
  }
};

export const changeStatus = async (
  order: OrderDoc,
  next: OrderStatus,
  by: { id: string; role: string },
  note?: string
) => {
  const current = order.status as OrderStatus;
  if (!NEXT_STATUS[current].includes(next)) {
    throw new AppError(`Cannot move order from "${current}" to "${next}"`, 409); // state conflict
  }
  if (by.role === "delivery" && !DELIVERY_STATUSES.includes(next)) {
    throw new AppError("Delivery staff can only update delivery statuses", 403);
  }
  if (DELIVERY_STATUSES.includes(next) && !order.deliveryPerson) {
    throw new AppError("Assign a delivery person first", 400);
  }
  if (current === "out_for_delivery" && next === "confirmed" && (!note || note.trim().length < 5)) {
    throw new AppError("Write why the delivery did not happen (for example: outlet closed)", 400);
  }
  if (next === "cancelled" && order.invoice?.number) {
    throw new AppError(`Order is already invoiced (${order.invoice.number}) and cannot be cancelled. Contact your accountant to issue a credit note.`, 400);
  }

  // Claim the change before any side effect. If two requests race (two admins, two tabs,
  // a network retry), only one passes; the other gets a 409 and nothing is done twice.
  // The hand-over's delivery person is written in the same atomic update as the status, so the
  // database can never show "out for delivery" without one.
  const handover = next === "out_for_delivery" ? { deliveryPerson: order.deliveryPerson, assignedAt: order.assignedAt ?? new Date() } : {};
  const claimed = await Order.updateOne({ _id: order._id, status: current }, { $set: { status: next, ...handover } });
  if (!claimed.modifiedCount) {
    throw new AppError("This order was just updated by someone else. Reload and try again.", 409);
  }

  // the delivery person carries the GST invoice, so it is issued at hand-over. If that fails,
  // undo the status change so the hand-over can simply be retried.
  if (next === "out_for_delivery") {
    try {
      await ensureInvoice(order);
    } catch (e) {
      await Order.updateOne({ _id: order._id, status: next }, { $set: { status: current } });
      throw e;
    }
  }

  if (next === "cancelled") {
    for (const item of order.items) {
      // give back exactly what was taken when the order was placed; older orders (before this
      // was recorded) fall back to the product's current "track inventory" setting
      let taken = item.stockTaken;
      if (taken === undefined || taken === null) {
        const product = await Product.findById(item.product).select("trackInventory").lean();
        taken = Boolean(product?.trackInventory);
      }
      if (taken) {
        await adjustStock(item.product, item.quantity, "cancel", order.orderNumber, by.id, note);
      }
    }
    order.cancelReason = note;
  }
  if (next === "delivered") order.deliveredAt = new Date();
  if (current === "out_for_delivery" && next === "confirmed") {
    // back at the warehouse: free the delivery person; the next hand-over assigns one again
    order.deliveryPerson = undefined;
    order.assignedAt = undefined;
  }

  if (["confirmed", "out_for_delivery"].includes(next)) {
    const hasOtp = await Order.exists({ _id: order._id, deliveryOtp: { $exists: true, $ne: null } });
    if (!hasOtp) order.deliveryOtp = String(randomInt(100000, 1000000));
  }
  order.status = next;
  order.statusHistory.push({ status: next, at: new Date(), by: new Types.ObjectId(by.id), note });
  await order.save();

  // Money already paid on a cancelled order goes back to the customer as credit
  // (an advance that settles their next orders) instead of vanishing from the ledger.
  const paid = order.amountPaid ?? 0;
  if (next === "cancelled" && paid > 0) {
    await createPayment({
      customer: String(order.customer),
      amount: paid,
      mode: "credit_note",
      reference: order.orderNumber,
      note: `Credit for cancelled order ${order.orderNumber}`,
      status: "confirmed",
      recordedBy: by.id,
    });
  }

  // a cancellation puts stock back
  await Promise.all([cacheBust("dash:"), next === "cancelled" ? cacheBust("stock:") : undefined]);
  return order;
};
