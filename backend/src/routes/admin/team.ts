import { hashPassword } from "../../services/passwords.js";
import { Router } from "express";
import { z } from "zod";
import { passwordChangeStamp } from "../../middleware/auth.js";
import { AuditLog } from "../../models/Audit.js";
import { Product } from "../../models/Catalog.js";
import { Order } from "../../models/Order.js";
import { PurchaseOrder, Supplier } from "../../models/Purchase.js";
import { ADMIN_ROLES, AREAS, User, type AdminRole, type Area } from "../../models/User.js";
import { canAccess, resolveAreas, ROLE_AREAS } from "../../services/access.js";
import { AppError } from "../../utils/AppError.js";
import { dayEnd, dayStart, escapeRegex, notFound, paged, pagination, parse, str } from "../../utils/http.js";

/** Adding admins or changing their role, sections or password can grant full control, so only owners may. */
const requireOwner = (role: AdminRole | undefined) => {
  if ((role ?? "owner") !== "owner") throw new AppError("Only an owner can add or change admin users", 403);
};

const router = Router();

/** What the signed-in admin may see; the panel uses it to build the menu. */
router.get("/access", (req, res) => {
  const role = req.adminRole ?? "owner";
  res.json({ success: true, adminRole: role, areas: req.adminAreas ?? resolveAreas(role) });
});

/* ---------------- team: admin-panel users and their roles (owner only) ---------------- */

const activeOwners = (exceptId?: string) =>
  User.countDocuments({
    role: "admin",
    isActive: true,
    $or: [{ adminRole: "owner" }, { adminRole: { $exists: false } }, { adminRole: null }],
    ...(exceptId ? { _id: { $ne: exceptId } } : {}),
  });

router.get("/team", async (_req, res) => {
  const items = await User.find({ role: "admin" })
    .select("name email phone adminRole adminAreas isActive lastLoginAt createdAt")
    .sort({ createdAt: 1 })
    .lean();
  res.json({
    success: true,
    items: items.map((u) => {
      const adminRole = (u.adminRole as AdminRole | undefined) ?? "owner";
      return {
        ...u,
        adminRole,
        adminAreas: resolveAreas(adminRole, u.adminAreas as Area[] | undefined),
      };
    }),
  });
});

const teamInput = z.object({
  name: z.string().min(2).max(80),
  email: z.email().optional().or(z.literal("")),
  phone: z.string().regex(/^[6-9]\d{9}$/, "10-digit mobile number").optional().or(z.literal("")),
  password: z.string().min(8, "at least 8 characters").max(100),
  adminRole: z.enum(ADMIN_ROLES),
  adminAreas: z.array(z.enum(AREAS)).min(1, "Select at least one section").optional(),
});

router.post("/team", async (req, res) => {
  requireOwner(req.adminRole);
  const body = parse(teamInput, req.body);
  const email = body.email || undefined;
  const phone = body.phone || undefined;
  if (!email && !phone) throw new AppError("Give an email or a mobile number to sign in with", 400);
  if (body.adminRole === "custom" && (!body.adminAreas || body.adminAreas.length === 0)) {
    throw new AppError("Select at least one admin section for custom access", 400);
  }
  if (await User.exists({ $or: [...(email ? [{ email }] : []), ...(phone ? [{ phone }] : [])] })) {
    throw new AppError("That email or phone is already used by another account", 409);
  }
  const adminAreas =
    body.adminRole === "owner"
      ? undefined
      : body.adminAreas
        ? Array.from(new Set(body.adminAreas))
        : [...ROLE_AREAS[body.adminRole]];
  const user = await User.create({
    role: "admin",
    name: body.name,
    email,
    phone,
    adminRole: body.adminRole,
    adminAreas,
    passwordHash: await hashPassword(body.password),
  });
  res.status(201).json({ success: true, user });
});

router.patch("/team/:id", async (req, res) => {
  requireOwner(req.adminRole);
  const body = parse(
    z.object({
      name: z.string().min(2).max(80).optional(),
      adminRole: z.enum(ADMIN_ROLES).optional(),
      adminAreas: z.array(z.enum(AREAS)).min(1, "Select at least one section").optional(),
      isActive: z.boolean().optional(),
      password: z.string().min(8).max(100).optional(),
    }),
    req.body
  );
  const user = await User.findOne({ _id: req.params.id, role: "admin" });
  if (!user) throw notFound("Admin user");
  const self = String(user._id) === req.user!.id;
  const prevRole = (user.adminRole as AdminRole | undefined) ?? "owner";
  if (
    self &&
    (body.isActive === false ||
      (body.adminRole && body.adminRole !== prevRole) ||
      body.adminAreas !== undefined)
  ) {
    throw new AppError("You cannot change your own role, sections, or disable yourself. Ask another owner.", 400);
  }
  const losesOwner = (body.adminRole && body.adminRole !== "owner") || body.isActive === false;
  if (losesOwner && prevRole === "owner" && (await activeOwners(String(user._id))) === 0) {
    throw new AppError("There must always be at least one active owner", 400);
  }
  if (body.name) user.name = body.name;
  const nextRole = body.adminRole ?? prevRole;
  if (body.adminRole) user.adminRole = body.adminRole;
  if (nextRole === "owner") {
    user.adminAreas = undefined;
  } else if (body.adminAreas !== undefined) {
    user.adminAreas = Array.from(new Set(body.adminAreas));
  } else if (body.adminRole && body.adminRole !== prevRole) {
    if (nextRole === "custom") {
      throw new AppError("Select at least one admin section for custom access", 400);
    }
    user.adminAreas = [...ROLE_AREAS[nextRole]];
  }
  if (body.isActive !== undefined) user.isActive = body.isActive;
  if (body.password) {
    user.passwordHash = await hashPassword(body.password);
    user.passwordChangedAt = passwordChangeStamp(); // ends that person's existing sessions
  }
  await user.save();
  res.json({ success: true, user });
});

/* ---------------- audit log ---------------- */

router.get("/audit", async (req, res) => {
  const { page, limit, skip } = pagination(req);
  const filter: Record<string, unknown> = {};
  const by = str(req.query.by);
  if (by) filter.by = by;
  const entity = str(req.query.entity);
  if (entity) filter.entity = entity;
  const entityId = str(req.query.entityId);
  if (entityId) filter.entityId = entityId;
  const from = str(req.query.from);
  const to = str(req.query.to);
  if (from || to) {
    filter.createdAt = {
      ...(from ? { $gte: dayStart(from) } : {}),
      ...(to ? { $lte: dayEnd(to) } : {}),
    };
  }
  const [items, total, entities] = await Promise.all([
    AuditLog.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    AuditLog.countDocuments(filter),
    AuditLog.distinct("entity"),
  ]);
  res.json({ ...paged(items, total, page, limit), entities: entities.filter(Boolean).sort() });
});

/* ---------------- global search (Ctrl+K) ---------------- */

router.get("/search", async (req, res) => {
  const q = str(req.query.q);
  if (!q || q.length < 2) return void res.json({ success: true, results: [] });
  const rx = new RegExp(escapeRegex(q), "i");
  const areas = req.adminAreas ?? resolveAreas(req.adminRole);
  const none = Promise.resolve([] as never[]);

  const [orders, customers, products, suppliers, pos] = await Promise.all([
    canAccess(areas, "orders")
      ? Order.find({ $or: [{ orderNumber: rx }, { "invoice.number": rx }, { "customerSnapshot.businessName": rx }, { "customerSnapshot.phone": rx }] })
          .select("orderNumber customerSnapshot.businessName customerSnapshot.name grandTotal status")
          .sort({ createdAt: -1 })
          .limit(6)
          .lean()
      : none,
    canAccess(areas, "customers")
      ? User.find({ role: "customer", $or: [{ name: rx }, { phone: rx }, { email: rx }, { "business.name": rx }, { "business.gstin": rx }] })
          .select("name phone business.name")
          .limit(5)
          .lean()
      : none,
    canAccess(areas, "catalog")
      ? Product.find({ $or: [{ name: rx }, { sku: rx }, { brand: rx }] }).select("name sku stock packSize").limit(6).lean()
      : none,
    canAccess(areas, "purchases") ? Supplier.find({ $or: [{ name: rx }, { phone: rx }, { gstin: rx }] }).select("name phone").limit(4).lean() : none,
    canAccess(areas, "purchases")
      ? PurchaseOrder.find({ $or: [{ poNumber: rx }, { supplierName: rx }] }).select("poNumber supplierName status").sort({ createdAt: -1 }).limit(4).lean()
      : none,
  ]);

  const results = [
    ...orders.map((o) => ({
      type: "order",
      id: String(o._id),
      title: o.orderNumber,
      sub: `${o.customerSnapshot?.businessName || o.customerSnapshot?.name || ""} · ₹${o.grandTotal} · ${o.status}`,
      url: `/admin/orders/${String(o._id)}`,
    })),
    ...customers.map((c) => ({
      type: "customer",
      id: String(c._id),
      title: c.business?.name || c.name,
      sub: `${c.name} · ${c.phone ?? ""}`,
      url: `/admin/customers?open=${String(c._id)}`,
    })),
    ...products.map((p) => ({
      type: "product",
      id: String(p._id),
      title: p.name,
      sub: `${p.sku} · ${p.packSize || ""} · stock ${p.stock}`,
      url: `/admin/products?search=${encodeURIComponent(p.sku)}`,
    })),
    ...suppliers.map((s) => ({ type: "supplier", id: String(s._id), title: s.name, sub: s.phone || "Supplier", url: `/admin/purchases?tab=suppliers&search=${encodeURIComponent(s.name)}` })),
    ...pos.map((p) => ({ type: "purchase", id: String(p._id), title: p.poNumber, sub: `${p.supplierName} · ${p.status}`, url: `/admin/purchases?open=${String(p._id)}` })),
  ];
  res.json({ success: true, results });
});

export default router;
