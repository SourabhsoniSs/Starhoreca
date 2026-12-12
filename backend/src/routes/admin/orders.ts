import { Router } from "express";
import { cacheGet, cacheSet } from "../../config/redis.js";
import { Types } from "mongoose";
import { z } from "zod";
import { Payment } from "../../models/Finance.js";
import { Order, ORDER_STATUSES } from "../../models/Order.js";
import { getSettings } from "../../models/Settings.js";
import { ReturnRequest } from "../../models/Support.js";
import { User } from "../../models/User.js";
import { hit } from "../../middleware/rateLimit.js";
import { renderInvoice, renderPackingSlip, renderPickingList } from "../../services/documents.js";
import { changeStatus, ensureInvoice, INVOICEABLE, NEXT_STATUS } from "../../services/orders.js";
import { AppError } from "../../utils/AppError.js";
import { dayEnd, dayStart, escapeRegex, notFound, objectId, oneOf, paged, pagination, parse, str } from "../../utils/http.js";

const router = Router();

const buildFilter = (q: Record<string, unknown>) => {
  const filter: Record<string, unknown> = {};
  const status = str(q.status);
  if (status) filter.status = { $in: status.split(",").filter((s) => (ORDER_STATUSES as readonly string[]).includes(s)) };
  const paymentStatus = oneOf(q.paymentStatus, ["unpaid", "partial", "paid"], "payment status");
  if (paymentStatus) filter.paymentStatus = paymentStatus;
  const paymentMode = str(q.paymentMode);
  if (paymentMode) filter.paymentMode = paymentMode;
  const customer = str(q.customer);
  if (customer) filter.customer = customer;
  const dp = str(q.deliveryPerson);
  if (dp === "none") filter.deliveryPerson = null;
  else if (dp) filter.deliveryPerson = dp;
  if (q.invoiced === "true") filter["invoice.number"] = { $exists: true, $ne: null };
  const from = str(q.from);
  const to = str(q.to);
  if (from || to) {
    filter.createdAt = {
      ...(from ? { $gte: dayStart(from) } : {}),
      ...(to ? { $lte: dayEnd(to) } : {}),
    };
  }
  const search = str(q.search);
  if (search) {
    const rx = new RegExp(escapeRegex(search), "i");
    filter.$or = [
      { orderNumber: rx },
      { "invoice.number": rx },
      { "customerSnapshot.businessName": rx },
      { "customerSnapshot.name": rx },
      { "customerSnapshot.phone": rx },
    ];
  }
  return filter;
};

/** Orders per status for the tabs. Counts every order, so cache it; "dash:" is busted on every status change. */
const statusCounts = async () => {
  const cached = await cacheGet<Record<string, number>>("dash:order-status-counts");
  if (cached) return cached;
  // one index-only count per status instead of grouping every order document
  const statuses = ORDER_STATUSES;
  const n = await Promise.all(statuses.map((s) => Order.countDocuments({ status: s })));
  const counts = Object.fromEntries(statuses.map((s, i) => [s, n[i]!]).filter(([, v]) => (v as number) > 0));
  await cacheSet("dash:order-status-counts", counts, 60);
  return counts;
};

router.get("/orders", async (req, res) => {
  const { page, limit, skip } = pagination(req);
  const filter = buildFilter(req.query as Record<string, unknown>);
  const [items, total, counts] = await Promise.all([
    Order.find(filter)
      .select("-statusHistory")
      .populate("deliveryPerson", "name phone")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Order.countDocuments(filter),
    statusCounts(),
  ]);
  res.json({ ...paged(items, total, page, limit), statusCounts: counts });
});

router.get("/orders/:id", async (req, res) => {
  const order = await Order.findById(req.params.id)
    .populate("deliveryPerson", "name phone delivery")
    .populate("statusHistory.by", "name role")
    .populate("customer", "name phone email business credit verification")
    .lean();
  if (!order) throw notFound("Order");
  const [payments, returns] = await Promise.all([
    Payment.find({ "allocations.order": order._id, status: { $ne: "void" } }).lean(),
    ReturnRequest.find({ order: order._id }).lean(),
  ]);
  // an invoiced order cannot be cancelled (it would need a GST credit note), so do not offer it
  const nextStatuses = NEXT_STATUS[order.status].filter((s) => !(s === "cancelled" && order.invoice?.number));
  res.json({ success: true, order, payments, returns, nextStatuses, canInvoice: INVOICEABLE.includes(order.status) });
});

/** Wrong delivery codes allowed per order before only an owner can confirm it. */
const MAX_OTP_FAILURES = 10;

router.post("/orders/:id/status", async (req, res) => {
  const body = parse(
    z.object({
      status: z.enum(ORDER_STATUSES),
      note: z.string().max(300).optional(),
      // customer's delivery OTP, relayed by the delivery person (6 digits; older orders have 4)
      otp: z.string().regex(/^\d{4,6}$/, "the delivery code is 6 digits").optional(),
      receivedBy: z.string().max(80).optional(),
    }),
    req.body
  );
  const order = await Order.findById(req.params.id).select("+deliveryOtp +otpFailures");
  if (!order) throw notFound("Order");
  if (body.status === "delivered") {
    if (body.otp) {
      // The code must not be guessable: 5 tries per 15 minutes, and after MAX_OTP_FAILURES wrong
      // codes in total the order is locked for good, so only an owner can confirm it (with a reason).
      if ((order.otpFailures ?? 0) >= MAX_OTP_FAILURES) {
        throw new AppError("Too many wrong delivery codes on this order. Only an owner can now confirm the delivery.", 423);
      }
      const { limited } = await hit(`otp:${String(order._id)}`, 5, 900);
      if (limited) {
        throw new AppError("Too many OTP attempts for this order. Wait 15 minutes, or ask an owner to confirm the delivery.", 429);
      }
      if (body.otp !== order.deliveryOtp) {
        // counted in the database, so it holds across servers and with Redis down
        await Order.updateOne({ _id: order._id }, { $inc: { otpFailures: 1 } });
        throw new AppError("Wrong delivery OTP. Ask the delivery person to check it with the customer.", 400);
      }
    } else {
      // proof of delivery is the customer's OTP; only an owner may confirm without it, with a reason
      if ((req.adminRole ?? "owner") !== "owner") {
        throw new AppError("The customer's delivery OTP is required. Only an owner can confirm delivery without it.", 403);
      }
      if (!body.note || body.note.trim().length < 5) {
        throw new AppError("Write why this order is being marked delivered without the OTP", 400);
      }
    }
    order.proofOfDelivery = {
      method: body.otp ? "otp" : "override",
      receivedBy: body.receivedBy,
      note: body.note,
      at: new Date(),
    };
  }
  await changeStatus(order, body.status, req.user!, body.note);
  res.json({ success: true, order: { ...order.toJSON(), deliveryOtp: undefined } });
});

/**
 * Hand-over: the admin gives the packed goods and the GST invoice to a delivery person.
 * Assigns them, issues the invoice and marks the order out for delivery in one step.
 */
router.post("/orders/:id/handover", async (req, res) => {
  const { deliveryPerson } = parse(z.object({ deliveryPerson: objectId }), req.body);
  const order = await Order.findById(req.params.id);
  if (!order) throw notFound("Order");
  if (!NEXT_STATUS[order.status].includes("out_for_delivery")) {
    throw new AppError(
      order.status === "placed" ? "Confirm the order before handing it over" : `This order is already ${order.status.replace(/_/g, " ")}`,
      400
    );
  }
  const staff = await User.findOne({ _id: deliveryPerson, role: "delivery", isActive: true }).select("name").lean();
  if (!staff) throw new AppError("Delivery person not found or inactive", 400);
  order.deliveryPerson = staff._id;
  order.assignedAt = new Date();
  await changeStatus(order, "out_for_delivery", req.user!, `Handed to ${staff.name}`);
  res.json({ success: true, order: { ...order.toJSON(), deliveryOtp: undefined } });
});

/** Bulk confirm many new orders at once. */
router.post("/orders/bulk-status", async (req, res) => {
  const body = parse(z.object({ ids: z.array(objectId).min(1).max(200), status: z.enum(["confirmed"]) }), req.body);
  const results: { id: string; ok: boolean; error?: string }[] = [];
  for (const id of body.ids) {
    const order = await Order.findById(id);
    try {
      if (!order) throw new Error("not found");
      await changeStatus(order, body.status, req.user!);
      results.push({ id, ok: true });
    } catch (e) {
      results.push({ id, ok: false, error: e instanceof Error ? e.message : "failed" });
    }
  }
  res.json({ success: true, results });
});

router.post("/orders/:id/assign", async (req, res) => {
  const { deliveryPerson } = parse(z.object({ deliveryPerson: objectId.nullable() }), req.body);
  const order = await Order.findById(req.params.id);
  if (!order) throw notFound("Order");
  if (["delivered", "cancelled"].includes(order.status)) throw new AppError("Order is already closed", 400);
  if (deliveryPerson) {
    const staff = await User.exists({ _id: deliveryPerson, role: "delivery", isActive: true });
    if (!staff) throw new AppError("Delivery person not found or inactive", 400);
    order.deliveryPerson = new Types.ObjectId(deliveryPerson);
    order.assignedAt = new Date();
  } else {
    if (["picked", "dispatched", "out_for_delivery"].includes(order.status)) {
      throw new AppError("Order is already on the road; it can be re-assigned but not un-assigned", 400);
    }
    order.deliveryPerson = undefined;
  }
  order.statusHistory.push({
    status: order.status,
    at: new Date(),
    by: new Types.ObjectId(req.user!.id),
    note: deliveryPerson ? "Delivery person assigned" : "Delivery person removed",
  });
  await order.save();
  res.json({ success: true, order: await order.populate("deliveryPerson", "name phone") });
});

router.post("/orders/:id/invoice", async (req, res) => {
  const order = await Order.findById(req.params.id);
  if (!order) throw notFound("Order");
  // an invoiced order can no longer be cancelled, so only invoice goods that are packed and going out
  if (!INVOICEABLE.includes(order.status)) {
    throw new AppError(
      order.status === "cancelled" ? "Cannot invoice a cancelled order" : "Invoice the order once it is packed",
      400
    );
  }
  await ensureInvoice(order);
  res.json({ success: true, order });
});

/* ---------------- printable documents (HTML) ---------------- */

router.get("/orders/:id/invoice.html", async (req, res) => {
  const order = await Order.findById(req.params.id).lean();
  if (!order) throw notFound("Order");
  if (!order.invoice?.number) throw new AppError("Generate the invoice first", 400);
  res.type("html").send(renderInvoice(order, await getSettings()));
});

const idsInput = z.object({ ids: z.array(objectId).min(1).max(300) });

router.post("/documents/picking-list", async (req, res) => {
  const { ids } = parse(idsInput, req.body);
  const orders = await Order.find({ _id: { $in: ids }, status: { $ne: "cancelled" } }).lean();
  if (!orders.length) throw new AppError("No orders to pick", 400);
  res.type("html").send(renderPickingList(orders, await getSettings()));
});

router.post("/documents/packing-slips", async (req, res) => {
  const { ids } = parse(idsInput, req.body);
  const orders = await Order.find({ _id: { $in: ids }, status: { $ne: "cancelled" } }).sort({ createdAt: 1 }).lean();
  if (!orders.length) throw new AppError("No orders found", 400);
  res.type("html").send(renderPackingSlip(orders, await getSettings()));
});

export default router;
