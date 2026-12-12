import { Router } from "express";
import { Types } from "mongoose";
import { z } from "zod";
import { cacheBust } from "../../config/redis.js";
import { Product } from "../../models/Catalog.js";
import { Order } from "../../models/Order.js";
import { ReturnRequest, Ticket } from "../../models/Support.js";
import { adjustStock } from "../../services/orders.js";
import { createPayment } from "../../services/payments.js";
import { AppError } from "../../utils/AppError.js";
import { notFound, oneOf, paged, pagination, parse, round2, str } from "../../utils/http.js";

const router = Router();

/* ---------------- tickets ---------------- */

router.get("/tickets", async (req, res) => {
  const { page, limit, skip } = pagination(req);
  const filter: Record<string, unknown> = {};
  const status = oneOf(req.query.status, ["open", "in_progress", "resolved", "closed"], "status", true);
  if (status) filter.status = { $in: status.split(",") };
  const [items, total] = await Promise.all([
    Ticket.find(filter)
      .select("-messages")
      .populate("customer", "name business.name phone")
      .populate("order", "orderNumber")
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Ticket.countDocuments(filter),
  ]);
  res.json(paged(items, total, page, limit));
});

router.get("/tickets/:id", async (req, res) => {
  const ticket = await Ticket.findById(req.params.id)
    .populate("customer", "name business.name phone email")
    .populate("order", "orderNumber status grandTotal")
    .populate("messages.by", "name role")
    .lean();
  if (!ticket) throw notFound("Ticket");
  res.json({ success: true, ticket });
});

router.post("/tickets/:id/reply", async (req, res) => {
  const body = parse(
    z.object({
      text: z.string().max(3000).optional(),
      status: z.enum(["open", "in_progress", "resolved", "closed"]).optional(),
      priority: z.enum(["low", "medium", "high"]).optional(),
    }),
    req.body
  );
  const ticket = await Ticket.findById(req.params.id);
  if (!ticket) throw notFound("Ticket");
  if (body.text) {
    ticket.messages.push({ by: new Types.ObjectId(req.user!.id), role: "admin", text: body.text, at: new Date() });
    if (!body.status && ticket.status === "open") ticket.status = "in_progress";
  }
  if (body.status) ticket.status = body.status;
  if (body.priority) ticket.priority = body.priority;
  await ticket.save();
  await cacheBust("dash:");
  res.json({ success: true, ticket });
});

/* ---------------- returns ---------------- */

router.get("/returns", async (req, res) => {
  const { page, limit, skip } = pagination(req);
  const filter: Record<string, unknown> = {};
  const status = oneOf(req.query.status, ["requested", "approved", "rejected", "completed"], "status");
  if (status) filter.status = status;
  const [items, total] = await Promise.all([
    ReturnRequest.find(filter)
      .populate("customer", "name business.name phone")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    ReturnRequest.countDocuments(filter),
  ]);
  res.json(paged(items, total, page, limit));
});

/**
 * approve | reject | complete.
 * Completing marks items returned on the order, restocks if asked,
 * and issues a credit note that reduces the customer's dues.
 */
router.post("/returns/:id/:action", async (req, res) => {
  const action = req.params.action;
  const body = parse(
    z.object({ note: z.string().max(300).optional(), restock: z.boolean().optional(), amount: z.number().min(0).optional() }),
    req.body ?? {}
  );
  const ret = await ReturnRequest.findById(req.params.id);
  if (!ret) throw notFound("Return");

  type ReturnStatus = "requested" | "approved" | "rejected" | "completed";
  /** Moves the return on atomically, so a double submit can never restock or credit twice. */
  const claim = async (from: ReturnStatus[], to: ReturnStatus, message: string) => {
    const ok = await ReturnRequest.updateOne({ _id: ret._id, status: { $in: from } }, { $set: { status: to } });
    if (!ok.modifiedCount) throw new AppError(message, 409);
    ret.status = to;
  };

  if (action === "approve" || action === "reject") {
    await claim(["requested"], action === "approve" ? "approved" : "rejected", "Return was already processed");
  } else if (action === "complete") {
    const order = await Order.findById(ret.order);
    if (!order) throw notFound("Order");

    // Add up the return per order line (an older return may list one line twice) and never
    // take back more than is still unreturned on the order.
    const perItem = new Map<string, number>();
    for (const line of ret.items) {
      if (line.orderItem) perItem.set(String(line.orderItem), (perItem.get(String(line.orderItem)) ?? 0) + (line.quantity ?? 0));
    }
    const lines = [...perItem].map(([id, qty]) => {
      const item = order.items.id(id);
      if (!item) throw new AppError("An item of this return is no longer on the order", 409);
      const left = item.quantity - (item.returnedQty ?? 0);
      if (qty > left) throw new AppError(`Only ${left} of ${item.name} can still be returned on this order`, 409);
      return { item, qty };
    });

    // the credit can never exceed what the returned goods were billed at (GST included)
    const maxCredit = round2(lines.reduce((s, { item, qty }) => s + (item.quantity ? ((item.lineTotal ?? 0) / item.quantity) * qty : 0), 0));
    const amount = round2(body.amount ?? Math.min(ret.amount ?? 0, maxCredit));
    if (amount > maxCredit + 0.01) {
      throw new AppError(`Credit cannot be more than the returned goods were billed at (₹${maxCredit})`, 400);
    }
    const previous = ret.status as ReturnStatus;
    await claim(["approved", "requested"], "completed", "Return is not open (it may have just been completed)");

    // Record the returned quantities atomically, each guarded so the total returned can never
    // pass the quantity bought, even when two returns of the same item complete at once.
    const done: typeof lines = [];
    for (const l of lines) {
      const max = l.item.quantity - l.qty;
      const ok = await Order.updateOne(
        { _id: order._id, items: { $elemMatch: { _id: l.item._id, $or: [{ returnedQty: { $lte: max } }, { returnedQty: null }] } } },
        { $inc: { "items.$.returnedQty": l.qty } }
      );
      if (!ok.modifiedCount) {
        // undo what was recorded and reopen the return, so it can be checked and retried
        for (const d of done) {
          await Order.updateOne({ _id: order._id, "items._id": d.item._id }, { $inc: { "items.$.returnedQty": -d.qty } });
        }
        await ReturnRequest.updateOne({ _id: ret._id, status: "completed" }, { $set: { status: previous } });
        throw new AppError(`${l.item.name} was just returned on another return; this one would return more than was bought`, 409);
      }
      done.push(l);
    }

    ret.completedAt = new Date();
    const restock = body.restock ?? ret.restock;
    if (restock) {
      for (const { item, qty } of lines) {
        const p = await Product.findById(item.product).select("trackInventory").lean();
        if (p?.trackInventory) await adjustStock(item.product!, qty, "return", ret.returnNumber, req.user!.id);
      }
    }
    ret.amount = amount;
    ret.restock = restock;
    if (ret.amount > 0) {
      await createPayment({
        customer: String(ret.customer),
        amount: ret.amount,
        mode: "credit_note",
        reference: ret.returnNumber,
        note: `Credit note for return ${ret.returnNumber}`,
        order: String(order._id),
        status: "confirmed",
        recordedBy: req.user!.id,
      });
    }
  } else {
    throw new AppError("Unknown action", 400);
  }
  ret.adminNote = body.note ?? ret.adminNote;
  ret.resolvedBy = new Types.ObjectId(req.user!.id);
  await ret.save();
  await Promise.all([cacheBust("dash:"), action === "complete" ? cacheBust("stock:") : undefined]); // restock changes stock
  res.json({ success: true, return: ret });
});

export default router;
