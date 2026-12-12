import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.js";
import { byUser, rateLimit } from "../middleware/rateLimit.js";
import { financialYear, nextSequence, Payment } from "../models/Finance.js";
import { Order, ORDER_STATUSES } from "../models/Order.js";
import { getSettings } from "../models/Settings.js";
import { ReturnRequest, Ticket } from "../models/Support.js";
import { User } from "../models/User.js";
import { renderInvoice } from "../services/documents.js";
import { changeStatus, placeOrder, quoteCart } from "../services/orders.js";
import { outstandingFor } from "../services/payments.js";
import { AppError } from "../utils/AppError.js";
import { idempotencyKey, notFound, objectId, paged, pagination, parse, round2, safeImageUrl, str } from "../utils/http.js";
import { addressInput, gstin } from "./auth.routes.js";

const router = Router();
router.use(requireAuth("customer"));

const showOtpFor = (status: string) => !["placed", "delivered", "cancelled"].includes(status);

const withOtpVisibility = <T extends { status: string; deliveryOtp?: string | null }>(order: T): T => ({
  ...order,
  deliveryOtp: showOtpFor(order.status) ? order.deliveryOtp : undefined,
});

const me = async (id: string) => {
  const user = await User.findById(id);
  if (!user) throw notFound("Account");
  return user;
};

/* ---------------- profile & addresses ---------------- */

router.get("/summary", async (req, res) => {
  const user = await me(req.user!.id);
  const [dues, statusCounts, recentOrders] = await Promise.all([
    outstandingFor(user.id),
    Order.aggregate<{ _id: string; n: number }>([
      { $match: { customer: user._id } },
      { $group: { _id: "$status", n: { $sum: 1 } } },
    ]),
    Order.find({ customer: user._id }).select("+deliveryOtp").sort({ createdAt: -1 }).limit(5).lean(),
  ]);
  const limit = user.credit?.limit ?? 0;
  res.json({
    success: true,
    user,
    credit: { limit, termsDays: user.credit?.termsDays ?? 0, available: round2(Math.max(0, limit - dues.net)) },
    dues,
    ordersByStatus: Object.fromEntries(statusCounts.map((s) => [s._id, s.n])),
    recentOrders: recentOrders.map(withOtpVisibility),
  });
});

const profileInput = z.object({
  name: z.string().min(2).max(80).optional(),
  email: z.email().optional(),
  businessName: z.string().min(2).max(120).optional(),
  businessType: z.string().max(40).optional(),
  // same format check as sign-up: the first two digits decide CGST+SGST vs IGST on invoices
  gstin: gstin.optional().or(z.literal("")),
  fssai: z.string().max(20).optional(),
  pan: z.string().trim().toUpperCase().regex(/^[A-Z]{5}\d{4}[A-Z]$/, "invalid PAN").optional().or(z.literal("")),
});

router.patch("/profile", async (req, res) => {
  const body = parse(profileInput, req.body);
  const user = await me(req.user!.id);
  if (body.name) user.name = body.name;
  if (body.email) user.email = body.email.toLowerCase();
  const b = user.business ?? {};
  // changing tax identity sends the account back for verification; an empty box sent for a
  // customer who never had a GSTIN is not a change
  const gstinChanged = body.gstin !== undefined && (body.gstin || "") !== (b.gstin || "");
  const identityChanged = gstinChanged || (body.businessName && body.businessName !== b.name);
  user.business = {
    name: body.businessName ?? b.name,
    type: body.businessType ?? b.type,
    gstin: body.gstin !== undefined ? body.gstin || undefined : b.gstin,
    fssai: body.fssai ?? b.fssai,
    pan: body.pan ?? b.pan,
  };
  if (identityChanged && user.verification?.status === "verified") {
    user.verification = { status: "pending", note: "Business details updated, re-verification needed" };
  }
  await user.save();
  res.json({ success: true, user });
});

router.post("/addresses", async (req, res) => {
  const body = parse(addressInput, req.body);
  const user = await me(req.user!.id);
  if (body.isDefault || user.addresses.length === 0) {
    user.addresses.forEach((a) => (a.isDefault = false));
    body.isDefault = true;
  }
  user.addresses.push({ ...body, stateCode: body.stateCode ?? user.business?.gstin?.slice(0, 2) });
  await user.save();
  res.status(201).json({ success: true, addresses: user.addresses });
});

router.patch("/addresses/:id", async (req, res) => {
  const body = parse(addressInput.partial(), req.body);
  const user = await me(req.user!.id);
  const addr = user.addresses.id(req.params.id);
  if (!addr) throw notFound("Address");
  if (body.isDefault) user.addresses.forEach((a) => (a.isDefault = false));
  addr.set(body);
  await user.save();
  res.json({ success: true, addresses: user.addresses });
});

router.delete("/addresses/:id", async (req, res) => {
  const user = await me(req.user!.id);
  const addr = user.addresses.id(req.params.id);
  if (!addr) throw notFound("Address");
  const wasDefault = addr.isDefault;
  addr.deleteOne();
  if (wasDefault && user.addresses[0]) user.addresses[0].isDefault = true;
  await user.save();
  res.json({ success: true, addresses: user.addresses });
});

/* ---------------- cart & orders ---------------- */

const cartInput = z.object({
  items: z.array(z.object({ product: z.string().min(1), quantity: z.number().int().min(1).max(10000) })).min(1).max(200),
  addressId: z.string().optional(),
});

router.post("/cart/quote", async (req, res) => {
  const body = parse(cartInput, req.body);
  const q = await quoteCart(req.user!.id, body.items, body.addressId);
  res.json({
    success: true,
    quote: {
      items: q.items,
      subtotal: q.subtotal,
      deliveryFee: q.deliveryFee,
      taxableTotal: q.taxableTotal,
      cgstTotal: q.cgstTotal,
      sgstTotal: q.sgstTotal,
      igstTotal: q.igstTotal,
      roundOff: q.roundOff,
      grandTotal: q.grandTotal,
      interState: q.interState,
      problems: q.problems,
    },
  });
});

router.post("/orders", rateLimit("place-order", 30, 3600, byUser), async (req, res) => {
  const body = parse(
    cartInput.extend({
      paymentMode: z.enum(["cod", "credit", "prepaid"]),
      deliverySlot: z.string().max(60).optional(),
      notes: z.string().max(500).optional(),
    }),
    req.body
  );
  const order = await placeOrder(req.user!.id, { ...body, idempotencyKey: idempotencyKey(req) });
  res.status(201).json({ success: true, order });
});

router.get("/orders", async (req, res) => {
  const { page, limit, skip } = pagination(req);
  const filter: Record<string, unknown> = { customer: req.user!.id };
  const status = str(req.query.status);
  if (status && (ORDER_STATUSES as readonly string[]).includes(status)) filter.status = status;
  const [items, total] = await Promise.all([
    Order.find(filter).select("+deliveryOtp").sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Order.countDocuments(filter),
  ]);
  res.json(paged(items.map(withOtpVisibility), total, page, limit));
});

router.get("/orders/:id", async (req, res) => {
  const order = await Order.findOne({ _id: req.params.id, customer: req.user!.id })
    .select("+deliveryOtp")
    .populate("deliveryPerson", "name phone delivery.vehicleNumber")
    .lean();
  if (!order) throw notFound("Order");
  const returns = await ReturnRequest.find({ order: order._id }).lean();
  res.json({ success: true, order: withOtpVisibility(order), returns });
});

router.post("/orders/:id/cancel", async (req, res) => {
  const { reason } = parse(z.object({ reason: z.string().max(300).optional() }), req.body ?? {});
  const order = await Order.findOne({ _id: req.params.id, customer: req.user!.id });
  if (!order) throw notFound("Order");
  if (!["placed", "confirmed"].includes(order.status)) {
    throw new AppError("This order has already been handed over for delivery and can no longer be cancelled online. Please contact support.", 409);
  }
  await changeStatus(order, "cancelled", req.user!, reason || "Cancelled by customer");
  res.json({ success: true, order });
});

router.get("/orders/:id/invoice", async (req, res) => {
  const order = await Order.findOne({ _id: req.params.id, customer: req.user!.id }).lean();
  if (!order) throw notFound("Order");
  if (!order.invoice?.number) throw new AppError("The GST invoice is issued when the order is handed over for delivery", 400);
  res.type("html").send(renderInvoice(order, await getSettings()));
});

router.get("/payments", async (req, res) => {
  const { page, limit, skip } = pagination(req);
  const filter: Record<string, unknown> = { customer: req.user!.id, status: { $ne: "rejected" } };
  const [items, total] = await Promise.all([
    Payment.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Payment.countDocuments(filter),
  ]);
  res.json(paged(items, total, page, limit));
});

/* ---------------- support & returns ---------------- */

router.get("/tickets", async (req, res) => {
  const tickets = await Ticket.find({ customer: req.user!.id }).sort({ updatedAt: -1 }).limit(100).lean();
  res.json({ success: true, items: tickets });
});

router.post("/tickets", rateLimit("ticket", 20, 3600, byUser), async (req, res) => {
  const body = parse(
    z.object({
      subject: z.string().min(3).max(150),
      category: z.enum(["order", "delivery", "payment", "quality", "account", "other"]).default("other"),
      message: z.string().min(3).max(3000),
      order: objectId.optional(),
    }),
    req.body
  );
  if (body.order && !(await Order.exists({ _id: body.order, customer: req.user!.id }))) throw notFound("Order");
  const seq = await nextSequence("ticket");
  const ticket = await Ticket.create({
    ticketNumber: `TKT${String(seq).padStart(6, "0")}`,
    customer: req.user!.id,
    order: body.order,
    subject: body.subject,
    category: body.category,
    messages: [{ by: req.user!.id, role: "customer", text: body.message }],
  });
  res.status(201).json({ success: true, ticket });
});

router.get("/tickets/:id", async (req, res) => {
  const ticket = await Ticket.findOne({ _id: req.params.id, customer: req.user!.id })
    .populate("order", "orderNumber")
    .lean();
  if (!ticket) throw notFound("Ticket");
  res.json({ success: true, ticket });
});

/** A conversation longer than this should continue in a new ticket (keeps each ticket document small). */
const MAX_TICKET_MESSAGES = 200;

router.post("/tickets/:id/messages", rateLimit("ticket-msg", 60, 3600, byUser), async (req, res) => {
  const { text } = parse(z.object({ text: z.string().min(1).max(3000) }), req.body);
  const ticket = await Ticket.findOne({ _id: req.params.id, customer: req.user!.id });
  if (!ticket) throw notFound("Ticket");
  if (ticket.messages.length >= MAX_TICKET_MESSAGES) {
    throw new AppError("This conversation is very long. Please open a new ticket and mention this ticket number.", 400);
  }
  ticket.messages.push({ by: req.user!.id, role: "customer", text, at: new Date() });
  if (ticket.status === "resolved" || ticket.status === "closed") ticket.status = "open";
  await ticket.save();
  res.json({ success: true, ticket });
});

router.get("/returns", async (req, res) => {
  const items = await ReturnRequest.find({ customer: req.user!.id }).sort({ createdAt: -1 }).limit(100).lean();
  res.json({ success: true, items });
});

router.post("/returns", rateLimit("return", 20, 3600, byUser), async (req, res) => {
  const body = parse(
    z.object({
      order: objectId,
      reason: z.string().min(3).max(500),
      photoUrl: safeImageUrl.optional(),
      items: z
        .array(z.object({ orderItem: objectId, quantity: z.number().int().min(1), reason: z.string().max(200).optional() }))
        .min(1)
        .max(200)
        .refine((items) => new Set(items.map((i) => i.orderItem)).size === items.length, "each item can be listed only once"),
    }),
    req.body
  );
  const order = await Order.findOne({ _id: body.order, customer: req.user!.id });
  if (!order) throw notFound("Order");
  if (order.status !== "delivered") throw new AppError("Returns can be raised only for delivered orders", 400);
  const settings = await getSettings();
  const windowEnd = (order.deliveredAt?.getTime() ?? 0) + settings.returnWindowDays * 86400000;
  if (Date.now() > windowEnd) {
    throw new AppError(`Return window of ${settings.returnWindowDays} day(s) after delivery has passed`, 400);
  }
  const pending = await ReturnRequest.find({ order: order._id, status: { $in: ["requested", "approved"] } }).lean();
  const items = body.items.map((line) => {
    const item = order.items.id(line.orderItem);
    if (!item) throw new AppError("Item not found in this order", 400);
    const alreadyRequested = pending
      .flatMap((r) => r.items)
      .filter((i) => String(i.orderItem) === line.orderItem)
      .reduce((s, i) => s + (i.quantity ?? 0), 0);
    const allowed = item.quantity - (item.returnedQty ?? 0) - alreadyRequested;
    if (line.quantity > allowed) throw new AppError(`You can return at most ${allowed} of ${item.name}`, 400);
    return {
      orderItem: item._id,
      product: item.product,
      name: item.name,
      quantity: line.quantity,
      // billed price per unit, GST included (unitPrice excludes GST when prices are set GST-exclusive)
      unitPrice: item.quantity ? round2((item.lineTotal ?? item.unitPrice * item.quantity) / item.quantity) : item.unitPrice,
      reason: line.reason,
    };
  });
  const seq = await nextSequence(`return:${financialYear()}`);
  const ret = await ReturnRequest.create({
    returnNumber: `RET/${financialYear()}/${String(seq).padStart(5, "0")}`,
    customer: req.user!.id,
    order: order._id,
    orderNumber: order.orderNumber,
    items,
    reason: body.reason,
    photoUrl: body.photoUrl,
    amount: round2(items.reduce((s, i) => s + i.quantity * i.unitPrice, 0)),
  });
  res.status(201).json({ success: true, return: ret });
});

export default router;
