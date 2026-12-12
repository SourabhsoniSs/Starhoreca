import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import { Router } from "express";
import type { Types } from "mongoose";
import { cacheGet, cacheSet, cacheVersion } from "../config/redis.js";
import { optionalAuth } from "../middleware/auth.js";
import { Category, Product, type ProductAttrs } from "../models/Catalog.js";
import { FaqItem, HeroBanner, PartnerTestimonial, ProductSection } from "../models/Content.js";
import { getSettings } from "../models/Settings.js";
import { ensureDefaultContent, ensureDefaultSections } from "../services/contentDefaults.js";
import { loadPricingContext, unitPriceFor, type PricingContext } from "../services/pricing.js";
import { escapeRegex, notFound, str } from "../utils/http.js";

const router = Router();
const TTL = 300;
/**
 * The storefront loads the active catalog in one list and filters it in the browser.
 * Past this many products switch the shop to server-side paging; until then the API
 * warns instead of silently dropping products.
 */
const PRODUCT_LIST_CAP = 5000;

type LeanProduct = ProductAttrs & {
  _id: Types.ObjectId;
  category: { _id: Types.ObjectId; slug: string; name: string } | Types.ObjectId;
};

/** Shapes a product the way the storefront expects it, priced for the viewer. */
export const toStorefront = (p: LeanProduct, ctx: PricingContext) => {
  const cat = "slug" in p.category ? p.category : null;
  const base = unitPriceFor(p, p.minOrderQty, ctx);
  const bestSlab = [...(p.slabs ?? [])].sort((a, b) => a.price - b.price)[0];
  const bestRate = bestSlab && bestSlab.price < base.unitPrice ? bestSlab : undefined;
  return {
    id: p.slug,
    _id: String(p._id),
    sku: p.sku,
    name: p.name,
    brand: p.brand,
    description: p.description,
    categoryId: cat?.slug ?? "",
    categoryName: cat?.name ?? "",
    packSize: p.packSize,
    unitLabel: p.unitLabel,
    wholesalePrice: base.unitPrice,
    priceSource: base.source,
    mrp: p.mrp,
    bestRatePrice: bestRate?.price,
    bestRateNote: bestRate ? `Best rate â‚¹${bestRate.price}/${p.unitLabel} on ${bestRate.minQty}+ ${p.unitLabel}s` : "",
    slabs: p.slabs ?? [],
    gstRate: p.gstRate,
    minOrderQty: p.minOrderQty,
    maxOrderQty: p.maxOrderQty,
    rating: p.rating,
    reviewCount: p.reviewCount,
    dietaryType: p.dietaryType,
    badge: p.badge ?? undefined,
    deliveryTag: p.deliveryTag === "Cold Chain" ? "Cold Chain" : "Standard",
    shelfLife: p.shelfLife,
    origin: p.origin,
    image: p.image,
    imageMode: p.imageMode,
    imageTint: p.imageTint,
    imageAlt: p.imageAlt || p.name,
    inStock: !p.trackInventory || p.stock > 0,
    stockLeft: p.trackInventory && p.stock <= p.lowStockThreshold ? Math.max(0, p.stock) : undefined,
    tags: p.tags ?? [],
  };
};

router.get("/settings", async (_req, res) => {
  const s = await getSettings();
  res.json({
    success: true,
    settings: {
      businessName: s.businessName,
      legalName: s.legalName,
      gstin: s.gstin,
      fssai: s.fssai,
      address: s.address,
      phone: s.phone,
      email: s.email,
      socialLinks: s.socialLinks,
      minOrderValue: s.minOrderValue,
      deliveryFee: s.deliveryFee,
      freeDeliveryThreshold: s.freeDeliveryThreshold,
      codEnabled: s.codEnabled,
      creditEnabled: s.creditEnabled,
      deliverySlots: s.deliverySlots,
      pricesIncludeGst: s.pricesIncludeGst,
      returnWindowDays: s.returnWindowDays,
      requireVerificationToOrder: s.requireVerificationToOrder,
      upiId: s.bank?.upiId,
    },
  });
});

router.get("/categories", async (_req, res) => {
  const cached = await cacheGet<unknown[]>("catalog:categories");
  if (cached) return void res.json({ success: true, categories: cached });

  const [categories, counts] = await Promise.all([
    Category.find({ isActive: true }).sort({ sortOrder: 1, name: 1 }).lean(),
    Product.aggregate<{ _id: Types.ObjectId; n: number }>([
      { $match: { isActive: true } },
      { $group: { _id: "$category", n: { $sum: 1 } } },
    ]),
  ]);
  const countMap = new Map(counts.map((c) => [String(c._id), c.n]));
  const result = categories.map((c) => ({
    id: c.slug,
    _id: String(c._id),
    slug: c.slug,
    name: c.name,
    shortName: c.shortName || c.name,
    description: c.description,
    iconName: c.iconName,
    image: c.image,
    accentBg: c.accentBg,
    accentText: c.accentText,
    badge: c.badge ?? undefined,
    featured: c.featured,
    skuCount: countMap.get(String(c._id)) ?? 0,
  }));
  await cacheSet("catalog:categories", result, TTL);
  res.json({ success: true, categories: result });
});

/*
 * Product list, built to stay fast while orders keep coming in:
 * - Product details (names, prices, images) change only when the catalog is edited. They are
 *   cached per category in Redis AND kept parsed in this process's memory, keyed by the catalog
 *   version, so most requests do no parsing and no database work.
 * - Stock changes with every order. It is a separate small cache (namespace "stock:"), so an order
 *   no longer throws away the multi-megabyte product cache.
 * - The response with standard prices (visitors, and customers with no special prices) is built
 *   once per catalog/stock version, gzipped once and sent with an ETag, so a browser that already
 *   has it gets a 304 with no body.
 * - Customers with a group discount or negotiated prices get their prices applied per request.
 */
type Docs = { products: LeanProduct[]; truncated: boolean };
type StockInfo = { stock: number; trackInventory: boolean; lowStockThreshold: number };
type Prepared = { ver: string; json: string; gzip: Buffer; etag: string };

/** In-process copies; small and bounded (one entry per real category). */
const MEMO_LIMIT = 200;
const docsMemo = new Map<string, { ver: string; docs: Docs }>();
const preparedMemo = new Map<string, Prepared>();
let stockMemo: { ver: string; map: Map<string, StockInfo> } | null = null;
const remember = <V>(m: Map<string, V>, k: string, v: V) => {
  if (m.size >= MEMO_LIMIT && !m.has(k)) m.clear();
  m.set(k, v);
};

const PRODUCT_LIST_FIELDS = "-hsn -binLocation -createdAt -updatedAt -__v";

const findProducts = async (filter: Record<string, unknown>): Promise<Docs> => {
  const found = (await Product.find(filter)
    .select(PRODUCT_LIST_FIELDS)
    .populate("category", "slug name")
    .sort({ name: 1 })
    .limit(PRODUCT_LIST_CAP + 1)
    .lean()) as unknown as LeanProduct[];
  const truncated = found.length > PRODUCT_LIST_CAP;
  if (truncated) {
    console.warn(`[catalog] more than ${PRODUCT_LIST_CAP} active products match; the storefront list is cut off. Add paging.`);
  }
  return { products: found.slice(0, PRODUCT_LIST_CAP), truncated };
};

/** Product documents of one category (or all), or null when the category does not exist. */
const categoryDocs = async (category: string | undefined, ver: string): Promise<Docs | null> => {
  const key = category ?? "all";
  const memo = docsMemo.get(key);
  if (memo?.ver === ver) return memo.docs;

  const redisKey = `catalog:product-docs:v2:${key}`;
  let docs = await cacheGet<Docs>(redisKey);
  if (!docs) {
    const filter: Record<string, unknown> = { isActive: true };
    if (category) {
      const cat = await Category.findOne({ slug: category }).select("_id").lean();
      if (!cat) return null; // not cached: made-up category names must not fill the caches
      filter.category = cat._id;
    }
    docs = await findProducts(filter);
    await cacheSet(redisKey, docs, TTL);
  }
  remember(docsMemo, key, { ver, docs });
  return docs;
};

/** Current stock of every active product: about 150 KB for 5,000 products. */
const stockLevels = async (ver: string): Promise<Map<string, StockInfo>> => {
  if (stockMemo?.ver === ver) return stockMemo.map;
  let rows = await cacheGet<[string, number, boolean, number][]>("stock:levels");
  if (!rows) {
    const found = await Product.find({ isActive: true }).select("stock trackInventory lowStockThreshold").lean();
    rows = found.map((p) => [String(p._id), p.stock, p.trackInventory, p.lowStockThreshold]);
    await cacheSet("stock:levels", rows, 60);
  }
  const map = new Map(rows.map(([id, stock, trackInventory, lowStockThreshold]) => [id, { stock, trackInventory, lowStockThreshold }]));
  stockMemo = { ver, map };
  return map;
};

const withStock = (p: LeanProduct, stock: Map<string, StockInfo>): LeanProduct => {
  const s = stock.get(String(p._id));
  return s ? { ...p, ...s } : p;
};

const NO_SPECIAL_PRICES: PricingContext = { discountPercent: 0, overrides: new Map() };

router.get("/products", optionalAuth, async (req, res) => {
  const customerId = req.user?.role === "customer" ? req.user.id : undefined;
  const category = str(req.query.category)?.slice(0, 80);
  const search = str(req.query.search)?.slice(0, 60);
  const [catalogVer, stockVer, ctx] = await Promise.all([
    cacheVersion("catalog"),
    cacheVersion("stock"),
    loadPricingContext(customerId),
  ]);
  const stock = await stockLevels(stockVer);

  // free-text search: never cached (the storefront filters in the browser anyway)
  if (search) {
    const rx = new RegExp(escapeRegex(search), "i");
    const docs = await findProducts({ isActive: true, $or: [{ name: rx }, { brand: rx }, { sku: rx }, { tags: rx }] });
    return void res.json({ success: true, products: docs.products.map((p) => toStorefront(withStock(p, stock), ctx)), truncated: docs.truncated });
  }

  const docs = await categoryDocs(category, catalogVer);
  if (!docs) return void res.json({ success: true, products: [], truncated: false });

  if (ctx.discountPercent > 0 || ctx.overrides.size > 0) {
    // this customer's own prices
    return void res.json({ success: true, products: docs.products.map((p) => toStorefront(withStock(p, stock), ctx)), truncated: docs.truncated });
  }

  // standard prices: one prepared, compressed response per catalog + stock version
  const key = category ?? "all";
  const ver = `${catalogVer}|${stockVer}`;
  let prepared = preparedMemo.get(key);
  if (prepared?.ver !== ver) {
    const json = JSON.stringify({
      success: true,
      products: docs.products.map((p) => toStorefront(withStock(p, stock), NO_SPECIAL_PRICES)),
      truncated: docs.truncated,
    });
    prepared = { ver, json, gzip: gzipSync(json), etag: `"${createHash("sha1").update(json).digest("base64url")}"` };
    remember(preparedMemo, key, prepared);
  }
  res.set({ ETag: prepared.etag, "Cache-Control": "private, no-cache", Vary: "Accept-Encoding, Authorization" });
  res.type("application/json");
  if (req.fresh) return void res.status(304).end();
  if (req.acceptsEncodings("gzip")) {
    res.set("Content-Encoding", "gzip"); // already compressed: the compression middleware leaves it alone
    return void res.send(prepared.gzip);
  }
  res.send(prepared.json);
});

router.get("/products/:slug", optionalAuth, async (req, res) => {
  const p = (await Product.findOne({ slug: req.params.slug, isActive: true })
    .populate("category", "slug name")
    .lean()) as unknown as LeanProduct | null;
  if (!p) throw notFound("Product");
  const ctx = await loadPricingContext(req.user?.role === "customer" ? req.user.id : undefined, [p._id]);
  res.json({ success: true, product: toStorefront(p, ctx) });
});

router.get("/banners", async (_req, res) => {
  const cached = await cacheGet<unknown[]>("catalog:banners");
  if (cached) return void res.json({ success: true, banners: cached });

  await ensureDefaultContent();
  const docs = await HeroBanner.find({ isActive: true }).sort({ sortOrder: 1, createdAt: 1 }).lean();
  const banners = docs.map((b) => ({ ...b, id: String(b._id), _id: String(b._id) }));
  await cacheSet("catalog:banners", banners, TTL);
  res.json({ success: true, banners });
});

router.get("/testimonials", async (_req, res) => {
  const cached = await cacheGet<unknown[]>("catalog:testimonials");
  if (cached) return void res.json({ success: true, testimonials: cached });

  await ensureDefaultContent();
  const docs = await PartnerTestimonial.find({ isActive: true }).sort({ sortOrder: 1, createdAt: 1 }).lean();
  const testimonials = docs.map((t) => ({ ...t, id: String(t._id), _id: String(t._id) }));
  await cacheSet("catalog:testimonials", testimonials, TTL);
  res.json({ success: true, testimonials });
});

router.get("/faqs", async (_req, res) => {
  const cached = await cacheGet<unknown[]>("catalog:faqs");
  if (cached) return void res.json({ success: true, faqs: cached });

  await ensureDefaultContent();
  const docs = await FaqItem.find({ isActive: true }).sort({ sortOrder: 1, createdAt: 1 }).lean();
  const faqs = docs.map((f) => ({ ...f, id: String(f._id), _id: String(f._id) }));
  await cacheSet("catalog:faqs", faqs, TTL);
  res.json({ success: true, faqs });
});

router.get("/sections", async (_req, res) => {
  const cached = await cacheGet<unknown[]>("catalog:sections");
  if (cached) return void res.json({ success: true, sections: cached });

  await ensureDefaultSections();
  const docs = await ProductSection.find({ isActive: true })
    .populate("products", "slug")
    .sort({ sortOrder: 1, createdAt: 1 })
    .lean();

  const sections = docs.map((s) => {
    const populated = (s.products ?? []) as unknown as ({ _id: Types.ObjectId; slug?: string } | Types.ObjectId)[];
    const productIds: string[] = [];
    for (const p of populated) {
      if (p && typeof p === "object" && "_id" in p) {
        productIds.push(String(p._id));
        if ("slug" in p && p.slug) productIds.push(p.slug);
      } else {
        productIds.push(String(p));
      }
    }
    return {
      id: String(s._id),
      _id: String(s._id),
      title: s.title,
      subtitle: s.subtitle,
      categoryId: s.categorySlug,
      includeCategoryProducts: s.includeCategoryProducts,
      productIds,
      sortOrder: s.sortOrder,
      isActive: s.isActive,
    };
  });
  await cacheSet("catalog:sections", sections, TTL);
  res.json({ success: true, sections });
});

export default router;
