import { Router } from "express";
import { z } from "zod";
import { cacheBust } from "../../config/redis.js";
import { Payment } from "../../models/Finance.js";
import { Order } from "../../models/Order.js";
import { User } from "../../models/User.js";
import { confirmPayment, createPayment, outstandingByCustomer, voidPayment } from "../../services/payments.js";
import { AppError } from "../../utils/AppError.js";
import { idempotencyKey, notFound, objectId, oneOf, paged, pagination, parse, round2, str } from "../../utils/http.js";

const router = Router();

router.get("/payments", async (req, res) => {
  const { page, limit, skip } = pagination(req);
  const filter: Record<string, unknown> = {};
  const status = oneOf(req.query.status, ["pending", "confirmed", "rejected", "void"], "status");
  const mode = oneOf(req.query.mode, ["cash", "upi", "bank_transfer", "cheque", "card", "credit_note"], "mode");
  if (status) filter.status = status;
  if (mode) filter.mode = mode;
  for (const key of ["customer", "collectedBy"] as const) {
    const v = str(req.query[key]);
    if (v) filter[key] = v;
  }
  if (req.query.collected === "true") filter.collectedBy = { $ne: null };
  const [items, total, pending] = await Promise.all([
    Payment.find(filter)
      .populate("customer", "name business.name phone")
      .populate("collectedBy", "name phone")
      .populate("recordedBy", "name")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Payment.countDocuments(filter),
    Payment.aggregate<{ total: number; n: number }>([
      { $match: { status: "pending" } },
      { $group: { _id: null, total: { $sum: "$amount" }, n: { $sum: 1 } } },
    ]),
  ]);
  res.json({ ...paged(items, total, page, limit), pending: { total: pending[0]?.total ?? 0, count: pending[0]?.n ?? 0 } });
});

router.post("/payments", async (req, res) => {
  const body = parse(
    z.object({
      customer: objectId,
      amount: z.number().positive(),
      mode: z.enum(["cash", "upi", "bank_transfer", "cheque", "card"]),
      reference: z.string().max(80).optional(),
      note: z.string().max(300).optional(),
      order: objectId.optional(),
    }),
    req.body
  );
  if (!(await User.exists({ _id: body.customer, role: "customer" }))) throw notFound("Customer");
  if (body.order && !(await Order.exists({ _id: body.order, customer: body.customer }))) {
    throw new AppError("That order does not belong to this customer", 400);
  }
  // a double click or retried request with the same key returns the receipt already recorded
  const key = idempotencyKey(req);
  const earlier = key ? await Payment.findOne({ customer: body.customer, idempotencyKey: key }) : null;
  if (earlier) return void res.status(200).json({ success: true, payment: earlier });
  let payment;
  try {
    payment = await createPayment({ ...body, status: "confirmed", recordedBy: req.user!.id, idempotencyKey: key });
  } catch (e) {
    const same = key && (e as { code?: number }).code === 11000 ? await Payment.findOne({ customer: body.customer, idempotencyKey: key }) : null;
    if (same) return void res.status(200).json({ success: true, payment: same });
    throw e;
  }
  await cacheBust("dash:");
  res.status(201).json({ success: true, payment });
});

/** Reconcile cash/UPI collected by delivery staff. */
router.post("/payments/:id/confirm", async (req, res) => {
  // claim it atomically so a double submit can never apply the same money twice
  const payment = await Payment.findOneAndUpdate(
    { _id: req.params.id, status: "pending" },
    { $set: { status: "confirmed" } },
    { returnDocument: "after" }
  );
  if (!payment) {
    if (!(await Payment.exists({ _id: req.params.id }))) throw notFound("Payment");
    throw new AppError("Payment is not pending (it may have just been processed)", 409);
  }
  await confirmPayment(payment);
  await cacheBust("dash:");
  res.json({ success: true, payment });
});

router.post("/payments/:id/reject", async (req, res) => {
  const { note } = parse(z.object({ note: z.string().min(2).max(300) }), req.body);
  const existing = await Payment.findById(req.params.id).select("note").lean();
  if (!existing) throw notFound("Payment");
  const payment = await Payment.findOneAndUpdate(
    { _id: req.params.id, status: "pending" },
    { $set: { status: "rejected", note: `${existing.note ?? ""} | Rejected: ${note}` } },
    { returnDocument: "after" }
  );
  if (!payment) throw new AppError("Only pending payments can be rejected (it may have just been processed)", 409);
  await cacheBust("dash:");
  res.json({ success: true, payment });
});

/** Cancels a confirmed payment that was recorded by mistake and reopens what it settled. */
router.post("/payments/:id/void", async (req, res) => {
  const { reason } = parse(z.object({ reason: z.string().trim().min(3).max(300) }), req.body);
  const payment = await voidPayment(String(req.params.id), reason, req.user!.id);
  await cacheBust("dash:");
  res.json({ success: true, payment });
});

/** Outstanding dues per customer with credit limit usage. */
router.get("/dues", async (_req, res) => {
  const map = await outstandingByCustomer();
  const ids = [...map.keys()];
  const customers = await User.find({ _id: { $in: ids } }).select("name phone business credit").lean();
  const items = customers
    .map((c) => {
      const d = map.get(String(c._id))!;
      return {
        customer: c,
        ...d,
        creditLimit: c.credit?.limit ?? 0,
        overLimit: (c.credit?.limit ?? 0) > 0 && d.net > (c.credit?.limit ?? 0),
      };
    })
    .filter((r) => r.net !== 0 || r.due !== 0)
    .sort((a, b) => b.net - a.net);
  const totals = items.reduce(
    (t, r) => ({ due: t.due + r.due, overdue: t.overdue + r.overdue, advance: t.advance + r.advance }),
    { due: 0, overdue: 0, advance: 0 }
  );
  res.json({ success: true, items, totals });
});

/** Ageing buckets of unpaid orders by days since invoice/order date. */
router.get("/dues/ageing", async (_req, res) => {
  // summed inside MongoDB: only four numbers come back, however many orders are unpaid
  const now = new Date();
  const days = { $divide: [{ $subtract: [now, { $ifNull: ["$invoice.date", "$createdAt"] }] }, 86400000] };
  const rows = await Order.aggregate<{ _id: string; total: number }>([
    { $match: { paymentStatus: { $in: ["unpaid", "partial"] }, status: { $ne: "cancelled" } } },
    {
      $group: {
        _id: {
          $switch: {
            branches: [
              { case: { $lte: [days, 15] }, then: "0-15" },
              { case: { $lte: [days, 30] }, then: "16-30" },
              { case: { $lte: [days, 60] }, then: "31-60" },
            ],
            default: "60+",
          },
        },
        total: { $sum: { $subtract: ["$grandTotal", { $ifNull: ["$amountPaid", 0] }] } },
      },
    },
  ]);
  const buckets: Record<string, number> = { "0-15": 0, "16-30": 0, "31-60": 0, "60+": 0 };
  for (const r of rows) buckets[r._id] = round2(r.total);
  res.json({ success: true, buckets });
});

export default router;
