import { Router, type Request } from "express";
import { z } from "zod";
import { cacheBust } from "../../config/redis.js";
import { Category, CustomerPrice, Product } from "../../models/Catalog.js";
import { User } from "../../models/User.js";
import { canAccess } from "../../services/access.js";
import { adjustStock } from "../../services/orders.js";
import { AppError } from "../../utils/AppError.js";
import { parse } from "../../utils/http.js";

/**
 * CSV import/export. The browser parses the CSV and sends rows as JSON; every import
 * runs as a dry run first (validate + preview) and only writes when dryRun is false.
 * Lists inside one cell use "|": tags "organic|bulk", slabs "10:95|50:90" (min qty:price).
 */
const router = Router();

const MAX_ROWS = 3000;
const GST = [0, 0.25, 3, 5, 12, 18, 28];

// check the sections this user actually has (custom grants included), not the role's defaults
const requireCatalog = (req: Request) => {
  if (!canAccess(req.adminAreas ?? [], "catalog")) throw new AppError("Your role does not have access to this section", 403);
};

const slugify = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);

const bool = (v: string) => {
  const s = v.trim().toLowerCase();
  if (["true", "yes", "y", "1"].includes(s)) return true;
  if (["false", "no", "n", "0"].includes(s)) return false;
  throw new Error(`"${v}" is not yes/no`);
};
const num = (v: string, field: string) => {
  const n = Number(v.replace(/[₹,\s]/g, ""));
  if (!Number.isFinite(n) || n < 0) throw new Error(`${field}: "${v}" is not a valid number`);
  return n;
};
const int = (v: string, field: string) => {
  const n = num(v, field);
  if (!Number.isInteger(n)) throw new Error(`${field}: "${v}" must be a whole number`);
  return n;
};

const rowsInput = z.object({
  rows: z.array(z.record(z.string(), z.unknown())).min(1).max(MAX_ROWS),
  dryRun: z.boolean().default(true),
});

/** Trims every cell to a string and drops empty ones, so blank cells mean "leave unchanged". */
const clean = (row: Record<string, unknown>) =>
  Object.fromEntries(
    Object.entries(row)
      .map(([k, v]) => [k.trim(), v === null || v === undefined ? "" : String(v).trim()] as const)
      .filter(([, v]) => v !== "")
  ) as Record<string, string>;

type Outcome = { row: number; key: string; action: "create" | "update" | "skip" | "error"; message?: string };

const summarise = (results: Outcome[]) => ({
  create: results.filter((r) => r.action === "create").length,
  update: results.filter((r) => r.action === "update").length,
  skip: results.filter((r) => r.action === "skip").length,
  error: results.filter((r) => r.action === "error").length,
});

/* ---------------- products ---------------- */

const PRODUCT_COLUMNS = [
  "sku", "name", "category", "brand", "packSize", "unitLabel", "mrp", "price", "costPrice", "gstRate", "hsn",
  "minOrderQty", "maxOrderQty", "lowStockThreshold", "binLocation", "trackInventory", "isActive", "slabs", "tags",
  "image", "description", "stock", "openingStock",
] as const;

router.get("/products/export", async (req, res) => {
  requireCatalog(req);
  const products = await Product.find().select("+costPrice").populate("category", "slug").sort({ sku: 1 }).limit(20000).lean();
  const rows = products.map((p) => ({
    sku: p.sku,
    name: p.name,
    category: (p.category as unknown as { slug?: string } | null)?.slug ?? "",
    brand: p.brand,
    packSize: p.packSize,
    unitLabel: p.unitLabel,
    mrp: p.mrp,
    price: p.price,
    costPrice: p.costPrice ?? 0,
    gstRate: p.gstRate,
    hsn: p.hsn,
    minOrderQty: p.minOrderQty,
    maxOrderQty: p.maxOrderQty,
    lowStockThreshold: p.lowStockThreshold,
    binLocation: p.binLocation,
    trackInventory: p.trackInventory ? "yes" : "no",
    isActive: p.isActive ? "yes" : "no",
    slabs: (p.slabs ?? []).map((s) => `${s.minQty}:${s.price}`).join("|"),
    tags: (p.tags ?? []).join("|"),
    image: p.image,
    description: p.description,
    stock: p.stock,
    openingStock: "",
  }));
  res.json({ success: true, columns: PRODUCT_COLUMNS, rows });
});

/** Rows written at once during an import (each row still succeeds or fails on its own). */
const IMPORT_CONCURRENCY = 20;

router.post("/products/import", async (req, res) => {
  requireCatalog(req);
  const { rows, dryRun } = parse(rowsInput, req.body);
  const categories = await Category.find().select("slug name").lean();
  const catByKey = new Map<string, (typeof categories)[number]>();
  for (const c of categories) {
    catByKey.set(c.slug.toLowerCase(), c);
    catByKey.set(c.name.toLowerCase(), c);
  }
  const skus = rows.map((r) => clean(r).sku?.toUpperCase()).filter(Boolean) as string[];
  const existing = new Map((await Product.find({ sku: { $in: skus } }).select("sku").lean()).map((p) => [p.sku, p]));
  const seen = new Set<string>();

  const results: Outcome[] = [];
  const writes: { create: boolean; sku: string; data: Record<string, unknown>; openingStock: number }[] = [];

  rows.forEach((raw, i) => {
    const row = clean(raw);
    const n = i + 2; // spreadsheet row number (row 1 is the header)
    const sku = row.sku?.toUpperCase() ?? "";
    try {
      if (!sku) throw new Error("sku is required");
      if (sku.length < 2 || sku.length > 40) throw new Error("sku must be 2-40 characters");
      if (seen.has(sku)) throw new Error("this SKU appears more than once in the file");
      seen.add(sku);
      const create = !existing.has(sku);
      const data: Record<string, unknown> = {};

      if (row.name !== undefined) data.name = row.name.slice(0, 200);
      if (row.category !== undefined) {
        const cat = catByKey.get(row.category.toLowerCase());
        if (!cat) throw new Error(`category "${row.category}" not found (use its slug or exact name)`);
        data.category = cat._id;
      }
      for (const k of ["brand", "packSize", "unitLabel", "hsn", "binLocation", "image", "description"] as const) {
        if (row[k] !== undefined) data[k] = row[k];
      }
      for (const k of ["mrp", "price", "costPrice"] as const) if (row[k] !== undefined) data[k] = num(row[k]!, k);
      for (const k of ["mrp", "price"] as const) if (data[k] !== undefined && !((data[k] as number) > 0)) throw new Error(`${k} must be more than 0`);
      for (const k of ["minOrderQty", "maxOrderQty", "lowStockThreshold"] as const) if (row[k] !== undefined) data[k] = int(row[k]!, k);
      if (row.gstRate !== undefined) {
        const g = num(row.gstRate.replace("%", ""), "gstRate");
        if (!GST.includes(g)) throw new Error(`gstRate must be one of ${GST.join(", ")}`);
        data.gstRate = g;
      }
      if (row.trackInventory !== undefined) data.trackInventory = bool(row.trackInventory);
      if (row.isActive !== undefined) data.isActive = bool(row.isActive);
      if (row.tags !== undefined) data.tags = row.tags.split("|").map((t) => t.trim()).filter(Boolean).slice(0, 20);
      if (row.slabs !== undefined) {
        data.slabs = row.slabs.split("|").filter(Boolean).map((s) => {
          const [q, p] = s.split(":");
          if (!q || !p) throw new Error(`slabs: "${s}" should look like 10:95`);
          const price = num(p, "slab price");
          if (!(price > 0)) throw new Error("slab price must be more than 0");
          return { minQty: int(q, "slab qty"), price };
        });
      }
      if (data.minOrderQty === 0) throw new Error("minOrderQty must be at least 1");
      const openingStock = row.openingStock !== undefined ? int(row.openingStock, "openingStock") : 0;
      if (!create && openingStock) throw new Error("openingStock only applies to new products; use Inventory to adjust existing stock");

      if (create) {
        for (const k of ["name", "category", "mrp", "price"]) if (data[k] === undefined) throw new Error(`${k} is required for a new product`);
        if (String(data.name).length < 2) throw new Error("name is too short");
      }
      if (!create && Object.keys(data).length === 0) {
        results.push({ row: n, key: sku, action: "skip", message: "nothing to change" });
        return;
      }
      writes.push({ create, sku, data, openingStock });
      results.push({ row: n, key: sku, action: create ? "create" : "update" });
    } catch (e) {
      results.push({ row: n, key: sku || "(no sku)", action: "error", message: (e as Error).message });
    }
  });

  // the web address (slug) of a new product must be unique too; catch clashes in the preview,
  // not half-way through the real import
  const newSlugs = new Map<string, number>(); // slug -> index in writes
  writes.forEach((w, i) => {
    if (w.create) newSlugs.set(slugify(`${String(w.data.name)}-${w.sku}`), i);
  });
  const takenSlugs = new Set(
    (await Product.find({ slug: { $in: [...newSlugs.keys()] } }).select("slug").lean()).map((p) => p.slug)
  );
  // SKU -> its create/update outcome (each SKU appears once), instead of searching the list per row
  const outcomeOf = new Map(results.filter((x) => x.action === "create" || x.action === "update").map((x) => [x.key, x]));
  const seenSlugs = new Set<string>();
  for (const w of writes) {
    if (!w.create) continue;
    const slug = slugify(`${String(w.data.name)}-${w.sku}`);
    if (takenSlugs.has(slug) || seenSlugs.has(slug)) {
      const r = outcomeOf.get(w.sku);
      if (r) Object.assign(r, { action: "error", message: `another product already uses the web address "${slug}"; change the name or SKU` });
    }
    seenSlugs.add(slug);
  }

  const errors = results.filter((r) => r.action === "error").length;
  if (!dryRun) {
    if (errors) throw new AppError(`Fix the ${errors} row(s) with errors before importing`, 400);
    // each row succeeds or fails on its own and is reported, so an unexpected failure part-way
    // never leaves an unknown partial import (re-running the file then updates instead of duplicating)
    // rows are written IMPORT_CONCURRENCY at a time: thousands of rows take seconds, not minutes
    const writeRow = async (w: (typeof writes)[number]) => {
      const outcome = outcomeOf.get(w.sku);
      try {
        if (w.create) {
          const p = await Product.create({ ...w.data, sku: w.sku, slug: slugify(`${String(w.data.name)}-${w.sku}`), stock: 0 });
          if (w.openingStock) await adjustStock(p._id, w.openingStock, "purchase", "Opening stock (CSV import)", req.user!.id);
        } else {
          // stock is never set directly: changes go through inventory so they are logged
          await Product.updateOne({ sku: w.sku }, { $set: w.data }, { runValidators: true });
        }
      } catch (e) {
        if (outcome) Object.assign(outcome, { action: "error", message: (e as Error).message });
      }
    };
    for (let i = 0; i < writes.length; i += IMPORT_CONCURRENCY) {
      await Promise.all(writes.slice(i, i + IMPORT_CONCURRENCY).map(writeRow));
    }
    await Promise.all([cacheBust("catalog:"), cacheBust("stock:"), cacheBust("dash:")]);
  }
  res.json({ success: true, dryRun, results, summary: summarise(results) });
});

/* ---------------- customer-specific prices ---------------- */

router.get("/pricing/export", async (req, res) => {
  requireCatalog(req);
  const items = await CustomerPrice.find()
    .populate("customer", "phone name business.name business.gstin")
    .populate("product", "sku name price")
    .limit(20000)
    .lean();
  const rows = items.map((i) => {
    const c = i.customer as unknown as { phone?: string; name?: string; business?: { name?: string; gstin?: string } } | null;
    const p = i.product as unknown as { sku?: string; name?: string; price?: number } | null;
    return {
      customer: c?.phone ?? c?.business?.gstin ?? "",
      business: c?.business?.name ?? c?.name ?? "",
      sku: p?.sku ?? "",
      product: p?.name ?? "",
      basePrice: p?.price ?? "",
      price: i.price,
      validTill: i.validTill ? new Date(i.validTill).toISOString().slice(0, 10) : "",
      note: i.note ?? "",
    };
  });
  res.json({ success: true, rows });
});

/** Rows: customer (phone, email or GSTIN), sku, price, validTill (YYYY-MM-DD, optional), note. */
router.post("/pricing/import", async (req, res) => {
  requireCatalog(req);
  const { rows, dryRun } = parse(rowsInput, req.body);
  const cleaned = rows.map(clean);
  const keys = [...new Set(cleaned.map((r) => r.customer).filter(Boolean))] as string[];
  const skus = [...new Set(cleaned.map((r) => r.sku?.toUpperCase()).filter(Boolean))] as string[];
  const [customers, products] = await Promise.all([
    User.find({ role: "customer", $or: [{ phone: { $in: keys } }, { email: { $in: keys.map((k) => k.toLowerCase()) } }, { "business.gstin": { $in: keys.map((k) => k.toUpperCase()) } }] })
      .select("phone email business.gstin")
      .lean(),
    Product.find({ sku: { $in: skus } }).select("sku").lean(),
  ]);
  const custByKey = new Map<string, string>();
  for (const c of customers) {
    if (c.phone) custByKey.set(c.phone, String(c._id));
    if (c.email) custByKey.set(c.email.toLowerCase(), String(c._id));
    if (c.business?.gstin) custByKey.set(c.business.gstin.toUpperCase(), String(c._id));
  }
  const prodBySku = new Map(products.map((p) => [p.sku, String(p._id)]));
  const existing = new Set(
    (await CustomerPrice.find({ customer: { $in: [...new Set(custByKey.values())] } }).select("customer product").lean()).map(
      (p) => `${String(p.customer)}:${String(p.product)}`
    )
  );

  const results: Outcome[] = [];
  const writes: { customer: string; product: string; price: number; validTill: Date | null; note?: string }[] = [];
  const seen = new Set<string>();
  cleaned.forEach((row, i) => {
    const n = i + 2;
    const key = `${row.customer ?? "?"} / ${row.sku ?? "?"}`;
    try {
      if (!row.customer || !row.sku || row.price === undefined) throw new Error("customer, sku and price are required");
      const customer = custByKey.get(row.customer) ?? custByKey.get(row.customer.toLowerCase()) ?? custByKey.get(row.customer.toUpperCase());
      if (!customer) throw new Error(`no customer with phone/email/GSTIN "${row.customer}"`);
      const product = prodBySku.get(row.sku.toUpperCase());
      if (!product) throw new Error(`no product with SKU "${row.sku}"`);
      const pair = `${customer}:${product}`;
      if (seen.has(pair)) throw new Error("this customer + SKU appears more than once in the file");
      seen.add(pair);
      let validTill: Date | null = null;
      if (row.validTill) {
        validTill = new Date(`${row.validTill}T23:59:59`);
        if (Number.isNaN(validTill.getTime())) throw new Error(`validTill "${row.validTill}" should be YYYY-MM-DD`);
      }
      writes.push({ customer, product, price: num(row.price, "price"), validTill, note: row.note });
      results.push({ row: n, key, action: existing.has(pair) ? "update" : "create" });
    } catch (e) {
      results.push({ row: n, key, action: "error", message: (e as Error).message });
    }
  });

  const errors = results.filter((r) => r.action === "error").length;
  if (!dryRun) {
    if (errors) throw new AppError(`Fix the ${errors} row(s) with errors before importing`, 400);
    if (writes.length) {
      await CustomerPrice.bulkWrite(
        writes.map((w) => ({
          updateOne: {
            filter: { customer: w.customer, product: w.product },
            update: { $set: { price: w.price, validTill: w.validTill, note: w.note } },
            upsert: true,
          },
        }))
      );
    }
  }
  res.json({ success: true, dryRun, results, summary: summarise(results) });
});

export default router;
