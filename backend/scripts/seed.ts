/**
 * Seeds the database.
 *   npm run seed          -> admin user (from .env), settings, categories + products from the storefront catalog
 *   npm run seed -- --demo -> also a verified demo customer and a demo delivery person
 * Safe to re-run: existing records (matched by slug / email / phone) are updated, not duplicated.
 */
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { env } from "../src/config/env.js";
import { Category, Product, StockMovement } from "../src/models/Catalog.js";
import { getSettings } from "../src/models/Settings.js";
import { User } from "../src/models/User.js";
import { ensureDefaultContent, ensureDefaultSections } from "../src/services/contentDefaults.js";
import { CATEGORIES, PRODUCTS } from "./sampleCatalog.js";

const demo = process.argv.includes("--demo");

// Typical GST rate / HSN per category; adjust in the admin panel per product as needed.
const TAX: Record<string, { gst: number; hsn: string }> = {
  "fresh-dairy": { gst: 5, hsn: "0406" },
  "fruits-vegetables": { gst: 0, hsn: "0709" },
  "edible-oils": { gst: 5, hsn: "1512" },
  "packaging": { gst: 18, hsn: "4819" },
  "beverages": { gst: 18, hsn: "2202" },
  "cleaning": { gst: 18, hsn: "3402" },
};

const upsertUser = async (role: "admin" | "customer" | "delivery", data: Record<string, unknown>, password: string) => {
  const or = [data.email ? { email: data.email } : null, data.phone ? { phone: data.phone } : null].filter(Boolean);
  const existing = await User.findOne({ $or: or as object[] });
  if (existing) {
    console.log(`  ${role} exists: ${existing.email ?? existing.phone}`);
    return existing;
  }
  const user = await User.create({ ...data, role, passwordHash: await bcrypt.hash(password, 10) });
  console.log(`  created ${role}: ${user.email ?? user.phone}`);
  return user;
};

const run = async () => {
  await mongoose.connect(env.mongoUri);
  console.log(`[seed] connected to ${mongoose.connection.name}`);

  await getSettings();
  await ensureDefaultContent();

  if (!env.admin.password || (!env.admin.email && !env.admin.phone)) {
    console.warn("[seed] ADMIN_EMAIL/ADMIN_PHONE and ADMIN_PASSWORD not set in .env - skipping admin user");
  } else if (env.admin.password.length < 8) {
    console.warn("[seed] ADMIN_PASSWORD must be at least 8 characters - skipping admin user");
  } else {
    await upsertUser(
      "admin",
      { name: env.admin.name, email: env.admin.email || undefined, phone: env.admin.phone || undefined },
      env.admin.password
    );
  }

  const catIds = new Map<string, mongoose.Types.ObjectId>();
  for (const [i, c] of CATEGORIES.entries()) {
    const doc = await Category.findOneAndUpdate(
      { slug: c.slug },
      {
        $set: {
          name: c.name,
          shortName: c.shortName,
          description: c.description,
          iconName: c.iconName,
          image: c.image,
          accentBg: c.accentBg,
          accentText: c.accentText,
          badge: c.badge,
          featured: c.featured ?? false,
          sortOrder: i,
        },
      },
      { upsert: true, returnDocument: "after" }
    );
    catIds.set(c.id, doc._id);
  }
  console.log(`[seed] ${CATEGORIES.length} categories`);

  let created = 0;
  for (const p of PRODUCTS) {
    const category = catIds.get(p.categoryId);
    if (!category) continue;
    const tax = TAX[p.categoryId] ?? { gst: 5, hsn: "2106" };
    const slabQty = Number(/(\d+)\+/.exec(p.bestRateNote)?.[1] ?? 0);
    const slabs = p.bestRatePrice && slabQty ? [{ minQty: slabQty, price: p.bestRatePrice }] : [];
    const existing = await Product.findOne({ slug: p.id });
    const fields = {
      sku: p.sku,
      name: p.name,
      brand: p.brand,
      category,
      packSize: p.packSize,
      unitLabel: p.unitLabel,
      mrp: p.mrp,
      price: p.wholesalePrice,
      slabs,
      minOrderQty: p.minOrderQty,
      image: p.image,
      imageMode: p.imageMode,
      imageTint: p.imageTint,
      imageAlt: p.imageAlt,
      dietaryType: p.dietaryType,
      badge: p.badge,
      deliveryTag: p.deliveryTag,
      shelfLife: p.shelfLife,
      origin: p.origin,
      rating: p.rating,
      reviewCount: p.reviewCount,
      tags: p.tags,
    };
    if (existing) {
      await existing.set(fields).save();
      continue;
    }
    const opening = p.inStock ? 100 : 0;
    const doc = await Product.create({
      ...fields,
      slug: p.id,
      hsn: tax.hsn,
      gstRate: tax.gst,
      stock: opening,
      binLocation: `R${(created % 12) + 1}-S${(created % 5) + 1}`,
    });
    if (opening) {
      await StockMovement.create({ product: doc._id, type: "purchase", quantity: opening, balanceAfter: opening, reference: "Opening stock" });
    }
    created++;
  }
  console.log(`[seed] ${PRODUCTS.length} products (${created} new)`);
  await ensureDefaultSections();

  if (demo) {
    await upsertUser(
      "customer",
      {
        name: "Aarav Kapoor",
        phone: "9800000001",
        email: "demo.customer@example.com",
        business: { name: "Spice Route Kitchens", type: "Restaurant", gstin: "07AAACS1234F1Z5" },
        addresses: [
          {
            label: "Main outlet",
            line1: "12 Connaught Place",
            city: "New Delhi",
            state: "Delhi",
            stateCode: "07",
            pincode: "110001",
            isDefault: true,
          },
        ],
        verification: { status: "verified", verifiedAt: new Date() },
        credit: { limit: 50000, termsDays: 15 },
      },
      "Demo@12345"
    );
    await upsertUser(
      "delivery",
      { name: "Ravi Kumar", phone: "9800000002", delivery: { vehicleNumber: "DL01AB1234", zone: "Central Delhi" } },
      "Demo@12345"
    );
    console.log("[seed] demo customer login: 9800000001 / Demo@12345 (demo delivery person Ravi Kumar added for assignment)");
  }

  await mongoose.disconnect();
  console.log("[seed] done");
};

run().catch(async (e) => {
  console.error("[seed] failed:", e);
  await mongoose.disconnect();
  process.exit(1);
});
