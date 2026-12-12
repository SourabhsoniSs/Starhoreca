import { Router, type Request } from "express";
import { z } from "zod";
import { cacheBust } from "../../config/redis.js";
import { Category, CustomerPrice, Product, StockMovement } from "../../models/Catalog.js";
import { User } from "../../models/User.js";
import { adjustStock } from "../../services/orders.js";
import { AppError } from "../../utils/AppError.js";
import { escapeRegex, notFound, objectId, paged, pagination, parse, safeImageUrl, str } from "../../utils/http.js";

const router = Router();

const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);

/** After a product or category change: product details, stock (a product may be added or stop tracking stock) and the dashboard. */
const bust = () => Promise.all([cacheBust("catalog:"), cacheBust("stock:"), cacheBust("dash:")]);
/** After a stock adjustment: only stock and the dashboard; the product cache stays. */
const bustStock = () => Promise.all([cacheBust("stock:"), cacheBust("dash:")]);

/**
 * Other sections may read the product list to fill pickers, but purchase cost and negotiated
 * customer prices are commercial secrets: only the catalog section (or purchases, for cost) sees them.
 */
const seesCost = (req: Request) => (req.adminAreas ?? []).some((a) => a === "catalog" || a === "purchases");
const requireCatalogArea = (req: Request) => {
  if (!(req.adminAreas ?? []).includes("catalog")) throw new AppError("Your account does not have access to this section", 403);
};

/* ---------------- categories ---------------- */

const categoryInput = z.object({
  name: z.string().min(2).max(80),
  slug: z.string().max(80).optional(),
  shortName: z.string().max(40).optional(),
  description: z.string().max(500).optional(),
  iconName: z.string().max(40).optional(),
  image: safeImageUrl.optional(),
  accentBg: z.string().max(20).optional(),
  accentText: z.string().max(20).optional(),
  badge: z.string().max(30).optional(),
  featured: z.boolean().optional(),
  sortOrder: z.number().int().optional(),
  isActive: z.boolean().optional(),
});

router.get("/categories", async (_req, res) => {
  const [categories, counts] = await Promise.all([
    Category.find().sort({ sortOrder: 1, name: 1 }).lean(),
    Product.aggregate<{ _id: unknown; n: number }>([{ $group: { _id: "$category", n: { $sum: 1 } } }]),
  ]);
  const map = new Map(counts.map((c) => [String(c._id), c.n]));
  res.json({ success: true, items: categories.map((c) => ({ ...c, productCount: map.get(String(c._id)) ?? 0 })) });
});

router.post("/categories", async (req, res) => {
  const body = parse(categoryInput, req.body);
  const category = await Category.create({ ...body, slug: slugify(body.slug || body.name) });
  await bust();
  res.status(201).json({ success: true, category });
});

router.patch("/categories/:id", async (req, res) => {
  const body = parse(categoryInput.partial(), req.body);
  if (body.slug) body.slug = slugify(body.slug);
  const category = await Category.findByIdAndUpdate(req.params.id, body, { returnDocument: "after", runValidators: true });
  if (!category) throw notFound("Category");
  await bust();
  res.json({ success: true, category });
});

router.delete("/categories/:id", async (req, res) => {
  if (await Product.exists({ category: req.params.id })) {
    throw new AppError("Move or delete the products in this category first (or just deactivate it)", 400);
  }
  if (!(await Category.findByIdAndDelete(req.params.id))) throw notFound("Category");
  await bust();
  res.json({ success: true });
});

/* ---------------- products ---------------- */

const productInput = z.object({
  name: z.string().min(2).max(200),
  sku: z.string().min(2).max(40),
  slug: z.string().max(80).optional(),
  brand: z.string().max(80).optional(),
  category: objectId,
  description: z.string().max(3000).optional(),
  packSize: z.string().max(60).optional(),
  unitLabel: z.string().max(20).optional(),
  // a product can never be sold at ₹0 by mistake (an empty form field used to become 0)
  mrp: z.number().positive("MRP must be more than 0"),
  price: z.number().positive("price must be more than 0"),
  costPrice: z.number().min(0).optional(),
  slabs: z.array(z.object({ minQty: z.number().int().min(1), price: z.number().positive("slab price must be more than 0") })).max(10).optional(),
  hsn: z.string().max(10).optional(),
  gstRate: z.union([z.literal(0), z.literal(0.25), z.literal(3), z.literal(5), z.literal(12), z.literal(18), z.literal(28)]).optional(),
  minOrderQty: z.number().int().min(1).optional(),
  maxOrderQty: z.number().int().min(0).optional(),
  lowStockThreshold: z.number().int().min(0).optional(),
  binLocation: z.string().max(30).optional(),
  trackInventory: z.boolean().optional(),
  image: safeImageUrl.optional(),
  imageMode: z.enum(["cutout", "photo"]).optional(),
  imageAlt: z.string().max(200).optional(),
  dietaryType: z.enum(["veg", "non-veg", "egg", "none"]).optional(),
  badge: z.string().max(30).optional(),
  deliveryTag: z.enum(["Standard", "Cold Chain", "Next Day", "Express 24h"]).optional(),
  shelfLife: z.string().max(60).optional(),
  origin: z.string().max(80).optional(),
  tags: z.array(z.string().max(30)).max(20).optional(),
  isActive: z.boolean().optional(),
});

router.get("/products", async (req, res) => {
  const { page, limit, skip } = pagination(req);
  const filter: Record<string, unknown> = {};
  const search = str(req.query.search);
  if (search) {
    const rx = new RegExp(escapeRegex(search), "i");
    filter.$or = [{ name: rx }, { sku: rx }, { brand: rx }];
  }
  const category = str(req.query.category);
  if (category) filter.category = category;
  if (req.query.active === "true") filter.isActive = true;
  if (req.query.active === "false") filter.isActive = false;
  if (req.query.stock === "low") filter.$expr = { $and: ["$trackInventory", { $lte: ["$stock", "$lowStockThreshold"] }] };
  if (req.query.stock === "out") Object.assign(filter, { trackInventory: true, stock: { $lte: 0 } });

  const [items, total] = await Promise.all([
    Product.find(filter).select(seesCost(req) ? "+costPrice" : "").populate("category", "name slug").sort({ updatedAt: -1 }).skip(skip).limit(limit).lean(),
    Product.countDocuments(filter),
  ]);
  res.json(paged(items, total, page, limit));
});

router.get("/products/:id", async (req, res) => {
  const product = await Product.findById(req.params.id).select(seesCost(req) ? "+costPrice" : "").populate("category", "name slug").lean();
  if (!product) throw notFound("Product");
  res.json({ success: true, product });
});

router.post("/products", async (req, res) => {
  const body = parse(productInput.extend({ openingStock: z.number().int().min(0).optional() }), req.body);
  const { openingStock, ...data } = body;
  const product = await Product.create({ ...data, slug: slugify(data.slug || `${data.name}-${data.sku}`), stock: 0 });
  if (openingStock) await adjustStock(product._id, openingStock, "purchase", "Opening stock", req.user!.id);
  await bust();
  res.status(201).json({ success: true, product: await Product.findById(product._id) });
});

router.patch("/products/:id", async (req, res) => {
  const body = parse(productInput.partial(), req.body);
  if (body.slug) body.slug = slugify(body.slug);
  // stock is changed only through inventory adjustments so every change is logged
  const product = await Product.findByIdAndUpdate(req.params.id, body, { returnDocument: "after", runValidators: true });
  if (!product) throw notFound("Product");
  await bust();
  res.json({ success: true, product });
});

router.delete("/products/:id", async (req, res) => {
  // products referenced by orders are only deactivated, never removed
  const product = await Product.findByIdAndUpdate(req.params.id, { isActive: false }, { returnDocument: "after" });
  if (!product) throw notFound("Product");
  await bust();
  res.json({ success: true, product });
});

/* ---------------- inventory ---------------- */

router.post("/inventory/:productId/adjust", async (req, res) => {
  const body = parse(
    z.object({
      quantity: z.number().int().refine((n) => n !== 0, "cannot be zero"),
      type: z.enum(["purchase", "adjustment", "damage", "return"]),
      reference: z.string().max(80).optional(),
      note: z.string().max(300).optional(),
    }),
    req.body
  );
  const delta = body.type === "damage" ? -Math.abs(body.quantity) : body.quantity;
  const product = await adjustStock(
    req.params.productId,
    delta,
    body.type,
    body.reference ?? "Manual",
    req.user!.id,
    body.note
  );
  if (!product) throw new AppError("Not enough stock for this reduction (or product not found)", 400);
  await bustStock();
  res.json({ success: true, product });
});

router.get("/inventory/movements", async (req, res) => {
  const { page, limit, skip } = pagination(req);
  const filter: Record<string, unknown> = {};
  const product = str(req.query.product);
  if (product) filter.product = product;
  const type = str(req.query.type);
  if (type) filter.type = type;
  const [items, total] = await Promise.all([
    StockMovement.find(filter)
      .populate("product", "name sku")
      .populate("by", "name role")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    StockMovement.countDocuments(filter),
  ]);
  res.json(paged(items, total, page, limit));
});

/* ---------------- customer-specific pricing ---------------- */

router.get("/pricing", async (req, res) => {
  requireCatalogArea(req);
  const filter: Record<string, unknown> = {};
  const customer = str(req.query.customer);
  const product = str(req.query.product);
  if (customer) filter.customer = customer;
  if (product) filter.product = product;
  const items = await CustomerPrice.find(filter)
    .populate("customer", "name business.name phone")
    .populate("product", "name sku price mrp packSize")
    .sort({ updatedAt: -1 })
    .limit(500)
    .lean();
  res.json({ success: true, items });
});

router.put("/pricing", async (req, res) => {
  const body = parse(
    z.object({
      customer: objectId,
      product: objectId,
      price: z.number().positive("price must be more than 0"),
      validTill: z.coerce.date().optional().nullable(),
      note: z.string().max(200).optional(),
    }),
    req.body
  );
  const [customerOk, productOk] = await Promise.all([
    User.exists({ _id: body.customer, role: "customer" }),
    Product.exists({ _id: body.product }),
  ]);
  if (!customerOk) throw notFound("Customer");
  if (!productOk) throw notFound("Product");
  const item = await CustomerPrice.findOneAndUpdate(
    { customer: body.customer, product: body.product },
    { price: body.price, validTill: body.validTill ?? null, note: body.note },
    { upsert: true, returnDocument: "after" }
  );
  res.json({ success: true, item });
});

router.delete("/pricing/:id", async (req, res) => {
  if (!(await CustomerPrice.findByIdAndDelete(req.params.id))) throw notFound("Customer price");
  res.json({ success: true });
});

export default router;
