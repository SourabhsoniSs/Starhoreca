import { Router } from "express";
import { z } from "zod";
import { cacheBust } from "../../config/redis.js";
import { FaqItem, HeroBanner, PartnerTestimonial, ProductSection } from "../../models/Content.js";
import { ensureDefaultContent, ensureDefaultSections } from "../../services/contentDefaults.js";
import { notFound, objectId, parse, safeImageUrl, safeUrl } from "../../utils/http.js";

const router = Router();
const bust = () => cacheBust("catalog:");

const computeInitials = (name: string) =>
  name
    .replace(/^Chef\s+/i, "")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("") || "SH";

/* ---------------- hero banners ---------------- */

// No .default() in these rules: they are reused with .partial() for edits, and zod would fill
// every missing field with its default, wiping content (e.g. "Hide" blanked a banner title).
// The Mongoose models apply the same defaults when an item is created.
export const bannerInput = z.object({
  title: z.string().max(160).optional(),
  highlightText: z.string().max(120).optional(),
  subtitle: z.string().max(400).optional(),
  badge: z.string().max(80).optional(),
  ctaLabel: z.string().max(60).optional(),
  ctaLink: safeUrl.optional(),
  image: safeImageUrl.refine((v) => v.length > 0, "Banner image is required"),
  alt: z.string().max(200).optional(),
  sortOrder: z.number().int().optional(),
  isActive: z.boolean().optional(),
});

router.get("/banners", async (_req, res) => {
  await ensureDefaultContent();
  const items = await HeroBanner.find().sort({ sortOrder: 1, createdAt: 1 }).lean();
  res.json({ success: true, items });
});

router.post("/banners", async (req, res) => {
  const body = parse(bannerInput, req.body);
  const item = await HeroBanner.create(body);
  await bust();
  res.status(201).json({ success: true, item });
});

router.patch("/banners/:id", async (req, res) => {
  const body = parse(bannerInput.partial(), req.body);
  const item = await HeroBanner.findByIdAndUpdate(req.params.id, body, { returnDocument: "after", runValidators: true });
  if (!item) throw notFound("Hero banner");
  await bust();
  res.json({ success: true, item });
});

router.delete("/banners/:id", async (req, res) => {
  const item = await HeroBanner.findByIdAndDelete(req.params.id);
  if (!item) throw notFound("Hero banner");
  await bust();
  res.json({ success: true });
});

/* ---------------- partner testimonials ---------------- */

export const testimonialInput = z.object({
  partnerName: z.string().trim().min(1, "Partner name is required").max(100),
  role: z.string().max(100).optional(),
  brandName: z.string().trim().min(1, "Brand name is required").max(120),
  outletType: z.string().max(120).optional(),
  city: z.string().max(80).optional(),
  quote: z.string().trim().min(2, "Quote is required").max(500),
  fullStory: z.string().max(2000).optional(),
  savingsMetric: z.string().max(80).optional(),
  savingsLabel: z.string().max(120).optional(),
  partnerSince: z.string().max(60).optional(),
  portraitImage: safeImageUrl.optional(),
  themeBg: z.string().max(20).optional(),
  avatarInitials: z.string().max(6).optional(),
  sortOrder: z.number().int().optional(),
  isActive: z.boolean().optional(),
});

router.get("/testimonials", async (_req, res) => {
  await ensureDefaultContent();
  const items = await PartnerTestimonial.find().sort({ sortOrder: 1, createdAt: 1 }).lean();
  res.json({ success: true, items });
});

router.post("/testimonials", async (req, res) => {
  const body = parse(testimonialInput, req.body);
  const avatarInitials = body.avatarInitials?.trim() || computeInitials(body.partnerName);
  const item = await PartnerTestimonial.create({ ...body, avatarInitials });
  await bust();
  res.status(201).json({ success: true, item });
});

router.patch("/testimonials/:id", async (req, res) => {
  const body = parse(testimonialInput.partial(), req.body);
  if (body.avatarInitials !== undefined && !body.avatarInitials.trim() && body.partnerName) {
    body.avatarInitials = computeInitials(body.partnerName);
  }
  const item = await PartnerTestimonial.findByIdAndUpdate(req.params.id, body, { returnDocument: "after", runValidators: true });
  if (!item) throw notFound("Partner testimonial");
  await bust();
  res.json({ success: true, item });
});

router.delete("/testimonials/:id", async (req, res) => {
  const item = await PartnerTestimonial.findByIdAndDelete(req.params.id);
  if (!item) throw notFound("Partner testimonial");
  await bust();
  res.json({ success: true });
});

/* ---------------- faqs ---------------- */

export const faqInput = z.object({
  category: z.string().min(2).max(60),
  question: z.string().min(4).max(300),
  answer: z.string().min(4).max(3000),
  sortOrder: z.number().int().optional(),
  isActive: z.boolean().optional(),
});

router.get("/faqs", async (_req, res) => {
  await ensureDefaultContent();
  const items = await FaqItem.find().sort({ sortOrder: 1, createdAt: 1 }).lean();
  res.json({ success: true, items });
});

router.post("/faqs", async (req, res) => {
  const body = parse(faqInput, req.body);
  const item = await FaqItem.create(body);
  await bust();
  res.status(201).json({ success: true, item });
});

router.patch("/faqs/:id", async (req, res) => {
  const body = parse(faqInput.partial(), req.body);
  const item = await FaqItem.findByIdAndUpdate(req.params.id, body, { returnDocument: "after", runValidators: true });
  if (!item) throw notFound("FAQ");
  await bust();
  res.json({ success: true, item });
});

router.delete("/faqs/:id", async (req, res) => {
  const item = await FaqItem.findByIdAndDelete(req.params.id);
  if (!item) throw notFound("FAQ");
  await bust();
  res.json({ success: true });
});

/* ---------------- product sections ---------------- */

export const sectionInput = z.object({
  title: z.string().trim().min(1, "Title is required").max(120),
  subtitle: z.string().max(300).optional(),
  categorySlug: z.string().max(80).optional(),
  products: z.array(objectId).max(60).optional(),
  includeCategoryProducts: z.boolean().optional(),
  sortOrder: z.number().int().optional(),
  isActive: z.boolean().optional(),
});

router.get("/sections", async (_req, res) => {
  await ensureDefaultSections();
  const items = await ProductSection.find()
    .populate("products", "name sku image price packSize")
    .sort({ sortOrder: 1, createdAt: 1 })
    .lean();
  res.json({ success: true, items });
});

router.post("/sections", async (req, res) => {
  const body = parse(sectionInput, req.body);
  const created = await ProductSection.create(body);
  await bust();
  const item = await ProductSection.findById(created._id).populate("products", "name sku image price packSize").lean();
  res.status(201).json({ success: true, item });
});

router.patch("/sections/:id", async (req, res) => {
  const body = parse(sectionInput.partial(), req.body);
  const item = await ProductSection.findByIdAndUpdate(req.params.id, body, { returnDocument: "after", runValidators: true })
    .populate("products", "name sku image price packSize")
    .lean();
  if (!item) throw notFound("Product section");
  await bust();
  res.json({ success: true, item });
});

router.delete("/sections/:id", async (req, res) => {
  const item = await ProductSection.findByIdAndDelete(req.params.id);
  if (!item) throw notFound("Product section");
  await bust();
  res.json({ success: true });
});

export default router;
