import { hashPassword } from "../../services/passwords.js";
import { randomBytes } from "node:crypto";
import { Router, type Request } from "express";
import { Types } from "mongoose";
import { z } from "zod";
import { cacheBust } from "../../config/redis.js";
import { CustomerPrice } from "../../models/Catalog.js";
import { Payment } from "../../models/Finance.js";
import { Order } from "../../models/Order.js";
import { User, VERIFICATION_STATUSES } from "../../models/User.js";
import { gstin } from "../auth.routes.js";
import { outstandingByCustomer, outstandingFor } from "../../services/payments.js";
import { AppError } from "../../utils/AppError.js";
import { escapeRegex, notFound, paged, pagination, parse, str } from "../../utils/http.js";

const router = Router();

/* ---------------- customers ---------------- */

/**
 * Staff without the Customers section still need customer pickers on their own forms
 * (standing orders, prices, payments), so they get names, phones and addresses only:
 * no dues, credit, payments or order history.
 */
const fullCustomerAccess = (req: Request) => (req.adminAreas ?? []).includes("customers");
const PICKER_FIELDS = "name phone business.name business.gstin verification.status addresses isActive";

router.get("/customers", async (req, res) => {
  const { page, limit, skip } = pagination(req);
  const full = fullCustomerAccess(req);
  const filter: Record<string, unknown> = { role: "customer" };
  const status = str(req.query.status);
  if (status) filter["verification.status"] = status;
  const search = str(req.query.search);
  if (search) {
    const rx = new RegExp(escapeRegex(search), "i");
    filter.$or = [{ name: rx }, { phone: rx }, { email: rx }, { "business.name": rx }, { "business.gstin": rx }];
  }
  const [items, total] = await Promise.all([
    (full ? User.find(filter) : User.find(filter).select(PICKER_FIELDS)).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    User.countDocuments(filter),
  ]);
  if (!full) return void res.json(paged(items.map((u) => ({ ...u, dues: null })), total, page, limit));
  const dues = await outstandingByCustomer(items.map((u) => String(u._id)));
  res.json(
    paged(
      items.map((u) => {
        const { passwordHash: _omit, ...rest } = u as typeof u & { passwordHash?: string };
        return { ...rest, dues: dues.get(String(u._id)) ?? null };
      }),
      total,
      page,
      limit
    )
  );
});

router.get("/customers/:id", async (req, res) => {
  if (!fullCustomerAccess(req)) {
    const basic = await User.findOne({ _id: req.params.id, role: "customer" }).select(PICKER_FIELDS).lean();
    if (!basic) throw notFound("Customer");
    return void res.json({ success: true, customer: basic, limited: true });
  }
  const customer = await User.findOne({ _id: req.params.id, role: "customer" }).lean();
  if (!customer) throw notFound("Customer");
  const id = new Types.ObjectId(req.params.id);
  const [dues, orders, payments, prices, lifetime] = await Promise.all([
    outstandingFor(req.params.id),
    Order.find({ customer: id }).sort({ createdAt: -1 }).limit(20).lean(),
    Payment.find({ customer: id }).sort({ createdAt: -1 }).limit(20).lean(),
    CustomerPrice.countDocuments({ customer: id }),
    Order.aggregate<{ total: number; n: number }>([
      { $match: { customer: id, status: { $ne: "cancelled" } } },
      { $group: { _id: null, total: { $sum: "$grandTotal" }, n: { $sum: 1 } } },
    ]),
  ]);
  const { passwordHash: _omit, ...rest } = customer as typeof customer & { passwordHash?: string };
  res.json({
    success: true,
    customer: rest,
    dues,
    orders,
    payments,
    customPriceCount: prices,
    lifetime: { total: lifetime[0]?.total ?? 0, orders: lifetime[0]?.n ?? 0 },
  });
});

router.patch("/customers/:id", async (req, res) => {
  const body = parse(
    z.object({
      verificationStatus: z.enum(VERIFICATION_STATUSES).optional(),
      verificationNote: z.string().max(300).optional(),
      creditLimit: z.number().min(0).optional(),
      creditTermsDays: z.number().int().min(0).max(180).optional(),
      discountPercent: z.number().min(0).max(90).optional(),
      isActive: z.boolean().optional(),
      name: z.string().min(2).max(80).optional(),
      businessName: z.string().max(120).optional(),
      gstin: gstin.optional().or(z.literal("")),
      fssai: z.string().max(20).optional(),
    }),
    req.body
  );
  const user = await User.findOne({ _id: req.params.id, role: "customer" });
  if (!user) throw notFound("Customer");

  if (body.verificationStatus) {
    const wasSuspended = user.verification?.status === "suspended";
    user.verification = {
      status: body.verificationStatus,
      note: body.verificationNote,
      verifiedAt: body.verificationStatus === "verified" ? new Date() : user.verification?.verifiedAt,
      verifiedBy: new Types.ObjectId(req.user!.id),
    };
    if (body.verificationStatus === "suspended") user.isActive = false;
    // verifying lifts a suspension, but never re-enables a login an admin switched off separately
    if (body.verificationStatus === "verified" && wasSuspended) user.isActive = true;
  }
  if (body.creditLimit !== undefined || body.creditTermsDays !== undefined) {
    user.credit = {
      limit: body.creditLimit ?? user.credit?.limit ?? 0,
      termsDays: body.creditTermsDays ?? user.credit?.termsDays ?? 0,
    };
  }
  if (body.discountPercent !== undefined) user.discountPercent = body.discountPercent;
  if (body.isActive !== undefined) user.isActive = body.isActive;
  if (body.name) user.name = body.name;
  if (body.businessName !== undefined || body.gstin !== undefined || body.fssai !== undefined) {
    const b = user.business ?? {};
    user.business = {
      ...b,
      name: body.businessName ?? b.name,
      gstin: body.gstin ?? b.gstin,
      fssai: body.fssai ?? b.fssai,
    };
  }
  await user.save();
  await cacheBust("dash:");
  res.json({ success: true, customer: user });
});

/* ---------------- delivery staff (assignment records; no login yet) ---------------- */

const staffInput = z.object({
  name: z.string().min(2).max(80),
  phone: z.string().regex(/^[6-9]\d{9}$/, "10-digit mobile number"),
  email: z.email().optional().or(z.literal("")),
  vehicleNumber: z.string().max(20).optional(),
  zone: z.string().max(60).optional(),
  isActive: z.boolean().optional(),
});

router.get("/staff", async (_req, res) => {
  const staff = await User.find({ role: "delivery" }).sort({ name: 1 }).lean();
  const load = await Order.aggregate<{ _id: Types.ObjectId; active: number }>([
    { $match: { status: { $in: ["packed", "picked", "dispatched", "out_for_delivery"] }, deliveryPerson: { $ne: null } } },
    { $group: { _id: "$deliveryPerson", active: { $sum: 1 } } },
  ]);
  const pendingCash = await Payment.aggregate<{ _id: Types.ObjectId; amount: number }>([
    { $match: { status: "pending", collectedBy: { $ne: null } } },
    { $group: { _id: "$collectedBy", amount: { $sum: "$amount" } } },
  ]);
  const loadMap = new Map(load.map((l) => [String(l._id), l.active]));
  const cashMap = new Map(pendingCash.map((c) => [String(c._id), c.amount]));
  res.json({
    success: true,
    items: staff.map((s) => {
      const { passwordHash: _omit, ...rest } = s as typeof s & { passwordHash?: string };
      return { ...rest, activeOrders: loadMap.get(String(s._id)) ?? 0, pendingCash: cashMap.get(String(s._id)) ?? 0 };
    }),
  });
});

router.post("/staff", async (req, res) => {
  const body = parse(staffInput, req.body);
  const email = body.email || undefined;
  if (await User.exists({ $or: [{ phone: body.phone }, ...(email ? [{ email }] : [])] })) {
    throw new AppError("Phone or email already in use", 409);
  }
  const user = await User.create({
    role: "delivery",
    name: body.name,
    phone: body.phone,
    email,
    // placeholder hash: delivery staff cannot sign in until a delivery panel exists
    passwordHash: await hashPassword(randomBytes(24).toString("hex")),
    delivery: { vehicleNumber: body.vehicleNumber, zone: body.zone },
    isActive: body.isActive ?? true,
  });
  res.status(201).json({ success: true, staff: user });
});

router.patch("/staff/:id", async (req, res) => {
  const body = parse(staffInput.partial(), req.body);
  const user = await User.findOne({ _id: req.params.id, role: "delivery" });
  if (!user) throw notFound("Delivery person");
  if (body.name) user.name = body.name;
  if (body.phone) user.phone = body.phone;
  if (body.email !== undefined) user.email = body.email || undefined;
  if (body.isActive !== undefined) user.isActive = body.isActive;
  user.delivery = {
    vehicleNumber: body.vehicleNumber ?? user.delivery?.vehicleNumber,
    zone: body.zone ?? user.delivery?.zone,
  };
  await user.save();
  res.json({ success: true, staff: user });
});

export default router;
