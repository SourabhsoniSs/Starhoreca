import { Types } from "mongoose";
import { financialYear, nextSequence, Payment } from "../models/Finance.js";
import { Order } from "../models/Order.js";
import { AppError } from "../utils/AppError.js";
import { round2 } from "../utils/http.js";

export const orderBalance = (o: { grandTotal: number; amountPaid?: number | null }) =>
  round2(o.grandTotal - (o.amountPaid ?? 0));

const statusFor = (grandTotal: number, paid: number) =>
  paid >= grandTotal - 0.009 ? "paid" : paid > 0 ? "partial" : "unpaid";

/**
 * Applies `amount` to the customer's open orders (a preferred order first,
 * then oldest first). Returns the allocations and what is left over.
 */
const allocate = async (customer: Types.ObjectId | string, amount: number, preferOrder?: string) => {
  const open = await Order.find({
    customer,
    paymentStatus: { $in: ["unpaid", "partial"] }, // $in (not $ne) so the {customer, paymentStatus, createdAt} index is used
    status: { $ne: "cancelled" },
  })
    .select("_id orderNumber")
    .sort({ createdAt: 1 })
    .lean();

  if (preferOrder) {
    open.sort((a, b) => (String(a._id) === preferOrder ? -1 : String(b._id) === preferOrder ? 1 : 0));
  }

  let left = round2(amount);
  const allocations: { order: Types.ObjectId; orderNumber: string; amount: number }[] = [];
  for (const order of open) {
    if (left <= 0) break;
    let take: number;
    try {
      take = await payIntoOrder(order._id, left);
    } catch {
      // that order is busy; stop here so what was already applied is still recorded and the
      // rest stays as an advance for the next run
      break;
    }
    if (take <= 0) continue;
    allocations.push({ order: order._id, orderNumber: order.orderNumber, amount: take });
    left = round2(left - take);
  }
  return { allocations, unallocated: left };
};

/**
 * Adds up to `max` to one order's amountPaid and returns what was applied.
 * Compare-and-set: the write only lands if amountPaid is still what was read, so two payments
 * applied at the same moment can never overwrite each other; the loser re-reads and retries.
 */
const payIntoOrder = async (orderId: Types.ObjectId, max: number) => {
  for (let attempt = 0; attempt < 5; attempt++) {
    const o = await Order.findById(orderId).select("grandTotal amountPaid status").lean();
    if (!o || o.status === "cancelled") return 0;
    const paid = o.amountPaid ?? 0;
    const take = round2(Math.min(max, orderBalance(o)));
    if (take <= 0) return 0;
    const next = round2(paid + take);
    const done = await Order.updateOne(
      { _id: orderId, status: { $ne: "cancelled" }, $or: [{ amountPaid: paid }, ...(paid === 0 ? [{ amountPaid: null }] : [])] },
      { $set: { amountPaid: next, paymentStatus: statusFor(o.grandTotal, next) } }
    );
    if (done.modifiedCount) return take;
  }
  throw new AppError("Payments for this customer are being updated by someone else. Try again.", 409);
};

/** Takes `amount` back off an order (a payment was voided). Atomic, never below zero. */
const unpayOrder = async (orderId: Types.ObjectId, amount: number) => {
  for (let attempt = 0; attempt < 5; attempt++) {
    const o = await Order.findById(orderId).select("grandTotal amountPaid").lean();
    if (!o) return;
    const paid = o.amountPaid ?? 0;
    const next = round2(Math.max(0, paid - amount));
    const done = await Order.updateOne(
      { _id: orderId, $or: [{ amountPaid: paid }, ...(paid === 0 ? [{ amountPaid: null }] : [])] },
      { $set: { amountPaid: next, paymentStatus: statusFor(o.grandTotal, next) } }
    );
    if (done.modifiedCount || paid === next) return;
  }
  throw new AppError("This order is being updated by someone else. Try again.", 409);
};

/**
 * Voids a confirmed payment recorded by mistake: takes its money back off every order it
 * settled and drops any advance left on it. Credit notes are not voidable here.
 */
export const voidPayment = async (paymentId: string, reason: string, by: string) => {
  const existing = await Payment.findById(paymentId).select("allocations").lean();
  if (!existing) throw new AppError("Payment not found", 404);
  const orderIds = (existing.allocations ?? []).filter((a) => (a.amount ?? 0) > 0).map((a) => a.order);
  const cancelled = await Order.findOne({ _id: { $in: orderIds }, status: "cancelled" }).select("orderNumber").lean();
  if (cancelled) {
    // that money was already given back to the customer as credit when the order was cancelled
    throw new AppError(`This payment was applied to ${cancelled.orderNumber}, which was cancelled and credited back. It cannot be voided.`, 409);
  }
  const payment = await Payment.findOneAndUpdate(
    { _id: paymentId, status: "confirmed", mode: { $ne: "credit_note" } },
    { $set: { status: "void", unallocated: 0, voidedAt: new Date(), voidedBy: by, voidReason: reason } },
    { returnDocument: "after" }
  );
  if (!payment) {
    if (!(await Payment.exists({ _id: paymentId }))) throw new AppError("Payment not found", 404);
    throw new AppError("Only confirmed payments (not credit notes) can be voided", 409);
  }
  for (const a of payment.allocations ?? []) {
    if (a.order && (a.amount ?? 0) > 0) await unpayOrder(a.order, a.amount ?? 0);
  }
  // other advances on the account may now settle the reopened orders
  await applyAdvances(String(payment.customer));
  return payment;
};

export const createPayment = async (input: {
  customer: string;
  amount: number;
  mode: "cash" | "upi" | "bank_transfer" | "cheque" | "card" | "credit_note";
  reference?: string;
  note?: string;
  order?: string;
  status?: "pending" | "confirmed";
  collectedBy?: string;
  recordedBy?: string;
  /** client key of the submit attempt: a repeat is refused by a unique index before any money moves */
  idempotencyKey?: string;
}) => {
  const seq = await nextSequence(`receipt:${financialYear()}`);
  const payment = new Payment({
    receiptNumber: `${input.mode === "credit_note" ? "CN" : "RCPT"}/${financialYear()}/${String(seq).padStart(5, "0")}`,
    customer: input.customer,
    amount: round2(input.amount),
    mode: input.mode,
    reference: input.reference,
    note: input.note,
    status: input.status ?? "confirmed",
    collectedBy: input.collectedBy,
    recordedBy: input.recordedBy,
    unallocated: round2(input.amount),
    idempotencyKey: input.idempotencyKey,
  });
  if (input.order) payment.set("allocations", [{ order: input.order, amount: 0 }]); // remembers the intended order
  if (payment.status === "confirmed") await confirmPayment(payment);
  else await payment.save();
  return payment;
};

/**
 * Spends a confirmed payment's unallocated money on the customer's open orders.
 * The money is claimed first (unallocated set to 0 only if it is still what was read), so two
 * requests at the same moment can never spend the same advance twice; whatever is left over is
 * handed back afterwards. Returns how many orders it paid into, or null if another request
 * already holds this payment's money.
 */
const spendAdvance = async (paymentId: Types.ObjectId, customer: string, prefer?: string): Promise<number | null> => {
  const p = await Payment.findById(paymentId).select("unallocated status").lean();
  const available = round2(p?.unallocated ?? 0);
  if (!p || p.status !== "confirmed" || available <= 0) return 0;
  const claimed = await Payment.updateOne(
    { _id: paymentId, status: "confirmed", unallocated: p.unallocated },
    { $set: { unallocated: 0 } }
  );
  if (!claimed.modifiedCount) return null;

  const { allocations, unallocated } = await allocate(customer, available, prefer);
  const handedBack = await Payment.updateOne(
    { _id: paymentId, status: "confirmed" },
    { $set: { unallocated }, ...(allocations.length ? { $push: { allocations: { $each: allocations } } } : {}) }
  );
  if (!handedBack.modifiedCount) {
    // the payment was voided while its money was being applied: take that money back off the orders
    for (const a of allocations) await unpayOrder(a.order, a.amount);
    return 0;
  }
  return allocations.length;
};

/**
 * Confirms a (new or just-claimed pending) payment and settles it against open orders.
 * The payment is saved as a full advance first, then spent: if anything fails part-way the
 * money stays on the account as an advance instead of orders being paid with no receipt.
 */
export const confirmPayment = async (payment: InstanceType<typeof Payment>) => {
  const prefer = payment.allocations?.[0]?.order ? String(payment.allocations[0].order) : undefined;
  payment.set("allocations", []);
  payment.unallocated = round2(payment.amount);
  payment.status = "confirmed";
  payment.confirmedAt = new Date();
  await payment.save();
  await spendAdvance(payment._id, String(payment.customer), prefer);
  const fresh = await Payment.findById(payment._id).select("allocations unallocated").lean();
  if (fresh) payment.set({ allocations: fresh.allocations, unallocated: fresh.unallocated });
  return payment;
};

/** Uses any advance (unallocated money) on the account to settle open orders. */
export const applyAdvances = async (customer: string) => {
  const advances = await Payment.find({ customer, status: "confirmed", unallocated: { $gt: 0 } })
    .select("_id")
    .sort({ createdAt: 1 })
    .lean();
  for (const p of advances) {
    const paid = await spendAdvance(p._id, customer);
    if (paid === 0) break; // nothing left to settle
  }
};

/** Outstanding dues for one or many customers (orders not cancelled minus advances). */
export const outstandingByCustomer = async (customerIds?: string[]) => {
  const match: Record<string, unknown> = { paymentStatus: { $in: ["unpaid", "partial"] }, status: { $ne: "cancelled" } };
  if (customerIds) match.customer = { $in: customerIds.map((id) => new Types.ObjectId(id)) };
  const now = new Date();
  const [orders, advances] = await Promise.all([
    Order.aggregate<{ _id: Types.ObjectId; due: number; overdue: number; count: number }>([
      { $match: match },
      {
        $project: {
          customer: 1,
          bal: { $subtract: ["$grandTotal", { $ifNull: ["$amountPaid", 0] }] },
          overdue: { $and: [{ $ne: ["$dueDate", null] }, { $lt: ["$dueDate", now] }] },
        },
      },
      {
        $group: {
          _id: "$customer",
          due: { $sum: "$bal" },
          overdue: { $sum: { $cond: ["$overdue", "$bal", 0] } },
          count: { $sum: 1 },
        },
      },
    ]),
    Payment.aggregate<{ _id: Types.ObjectId; advance: number }>([
      {
        $match: {
          status: "confirmed",
          unallocated: { $gt: 0 },
          ...(customerIds ? { customer: { $in: customerIds.map((id) => new Types.ObjectId(id)) } } : {}),
        },
      },
      { $group: { _id: "$customer", advance: { $sum: "$unallocated" } } },
    ]),
  ]);
  const map = new Map<string, { due: number; overdue: number; openOrders: number; advance: number; net: number }>();
  for (const o of orders) {
    map.set(String(o._id), { due: round2(o.due), overdue: round2(o.overdue), openOrders: o.count, advance: 0, net: 0 });
  }
  for (const a of advances) {
    const row = map.get(String(a._id)) ?? { due: 0, overdue: 0, openOrders: 0, advance: 0, net: 0 };
    row.advance = round2(a.advance);
    map.set(String(a._id), row);
  }
  for (const row of map.values()) row.net = round2(row.due - row.advance);
  return map;
};

export const outstandingFor = async (customerId: string) =>
  (await outstandingByCustomer([customerId])).get(customerId) ?? {
    due: 0,
    overdue: 0,
    openOrders: 0,
    advance: 0,
    net: 0,
  };
