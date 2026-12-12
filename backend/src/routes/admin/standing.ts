import { Router } from "express";
import { z } from "zod";
import { Product } from "../../models/Catalog.js";
import { nextSequence } from "../../models/Finance.js";
import { StandingOrder } from "../../models/StandingOrder.js";
import { User } from "../../models/User.js";
import { executeStandingOrder, nextRunAfter } from "../../services/standingOrders.js";
import { AppError } from "../../utils/AppError.js";
import { idempotencyKey, notFound, objectId, parse, str } from "../../utils/http.js";

const router = Router();

const input = z.object({
  name: z.string().max(80).optional(),
  customer: objectId,
  addressId: z.string().max(40).optional(),
  items: z.array(z.object({ product: objectId, quantity: z.number().int().min(1).max(10000) })).min(1).max(100),
  frequency: z.enum(["daily", "weekly"]),
  daysOfWeek: z.array(z.number().int().min(0).max(6)).max(7).optional(),
  runTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "time as HH:MM"),
  deliverySlot: z.string().max(60).optional(),
  paymentMode: z.enum(["cod", "credit", "prepaid"]),
  notes: z.string().max(300).optional(),
  isActive: z.boolean().optional(),
});

const validate = async (body: Partial<z.infer<typeof input>>, customerId: string) => {
  const customer = await User.findOne({ _id: customerId, role: "customer" }).select("addresses").lean();
  if (!customer) throw notFound("Customer");
  if (body.addressId && !customer.addresses.some((a) => String(a._id) === body.addressId)) {
    throw new AppError("That address does not belong to this customer", 400);
  }
  if (body.items) {
    const ids = [...new Set(body.items.map((i) => i.product))];
    if ((await Product.countDocuments({ _id: { $in: ids }, isActive: true })) !== ids.length) {
      throw new AppError("Some products are missing or hidden", 400);
    }
  }
  if (body.frequency === "weekly" && !body.daysOfWeek?.length) throw new AppError("Pick at least one day for a weekly order", 400);
};

router.get("/standing-orders", async (req, res) => {
  const filter: Record<string, unknown> = {};
  const customer = str(req.query.customer);
  if (customer) filter.customer = customer;
  if (req.query.active === "true") filter.isActive = true;
  if (req.query.failing === "true") filter.lastError = { $nin: [null, ""] };
  const items = await StandingOrder.find(filter)
    .populate("customer", "name phone business.name addresses")
    .populate("items.product", "name sku packSize price stock unitLabel")
    .sort({ isActive: -1, nextRunAt: 1 })
    .limit(500)
    .lean();
  res.json({ success: true, items });
});

router.post("/standing-orders", async (req, res) => {
  const body = parse(input, req.body);
  await validate(body, body.customer);
  const isActive = body.isActive ?? true;
  const so = await StandingOrder.create({
    ...body,
    code: `SO-${String(await nextSequence("standing")).padStart(4, "0")}`,
    daysOfWeek: body.frequency === "weekly" ? body.daysOfWeek : [],
    isActive,
    nextRunAt: isActive ? nextRunAfter(body) : undefined,
    createdBy: req.user!.id,
  });
  res.status(201).json({ success: true, standingOrder: so });
});

router.patch("/standing-orders/:id", async (req, res) => {
  const body = parse(input.omit({ customer: true }).partial(), req.body);
  const so = await StandingOrder.findById(req.params.id);
  if (!so) throw notFound("Standing order");
  await validate({ ...body, frequency: body.frequency ?? (so.frequency as "daily" | "weekly"), daysOfWeek: body.daysOfWeek ?? so.daysOfWeek }, String(so.customer));
  so.set(body);
  if (so.frequency === "daily") so.daysOfWeek = [];
  // any schedule change (or resuming) recomputes the next run from now
  so.nextRunAt = so.isActive ? nextRunAfter(so) : undefined;
  if (body.isActive) so.lastError = "";
  await so.save();
  res.json({ success: true, standingOrder: so });
});

router.delete("/standing-orders/:id", async (req, res) => {
  const so = await StandingOrder.findByIdAndDelete(req.params.id);
  if (!so) throw notFound("Standing order");
  res.json({ success: true });
});

/** Places the order right now; the regular schedule is unchanged. */
router.post("/standing-orders/:id/run", async (req, res) => {
  const so = await StandingOrder.findById(req.params.id);
  if (!so) throw notFound("Standing order");
  // a second click within a minute is refused instead of placing a second order
  const now = new Date();
  const claimed = await StandingOrder.updateOne(
    { _id: so._id, $or: [{ manualRunAt: null }, { manualRunAt: { $lt: new Date(now.getTime() - 60_000) } }] },
    { $set: { manualRunAt: now } }
  );
  if (!claimed.modifiedCount) throw new AppError("This standing order was just run. Check its last order before running it again.", 409);
  const result = await executeStandingOrder(so, idempotencyKey(req));
  if (!result.ok) throw new AppError(result.error, result.status >= 400 && result.status < 500 ? result.status : 400);
  res.json({ success: true, orderNumber: result.orderNumber });
});

/** Skips the next scheduled run (e.g. the outlet is closed tomorrow). */
router.post("/standing-orders/:id/skip", async (req, res) => {
  const so = await StandingOrder.findById(req.params.id);
  if (!so) throw notFound("Standing order");
  if (!so.isActive || !so.nextRunAt) throw new AppError("This standing order is paused", 400);
  so.nextRunAt = nextRunAfter(so, so.nextRunAt);
  await so.save();
  res.json({ success: true, standingOrder: so });
});

export default router;
