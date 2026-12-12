import { Schema, model, type InferSchemaType } from "mongoose";

const heroBannerSchema = new Schema(
  {
    title: { type: String, default: "", trim: true },
    highlightText: { type: String, default: "", trim: true },
    subtitle: { type: String, default: "", trim: true },
    badge: { type: String, default: "", trim: true },
    ctaLabel: { type: String, default: "", trim: true },
    ctaLink: { type: String, default: "", trim: true },
    image: { type: String, required: true, trim: true },
    alt: { type: String, default: "", trim: true },
    sortOrder: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

export type HeroBannerAttrs = InferSchemaType<typeof heroBannerSchema>;
export const HeroBanner = model("HeroBanner", heroBannerSchema);

const partnerTestimonialSchema = new Schema(
  {
    partnerName: { type: String, required: true, trim: true },
    role: { type: String, default: "", trim: true },
    brandName: { type: String, required: true, trim: true },
    outletType: { type: String, default: "", trim: true },
    city: { type: String, default: "", trim: true },
    quote: { type: String, required: true, trim: true },
    fullStory: { type: String, default: "", trim: true },
    savingsMetric: { type: String, default: "", trim: true },
    savingsLabel: { type: String, default: "", trim: true },
    partnerSince: { type: String, default: "", trim: true },
    portraitImage: { type: String, default: "", trim: true },
    themeBg: { type: String, default: "#0B1F3A", trim: true },
    avatarInitials: { type: String, default: "", trim: true },
    sortOrder: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

export type PartnerTestimonialAttrs = InferSchemaType<typeof partnerTestimonialSchema>;
export const PartnerTestimonial = model("PartnerTestimonial", partnerTestimonialSchema);

const faqItemSchema = new Schema(
  {
    category: { type: String, required: true, trim: true, default: "About us" },
    question: { type: String, required: true, trim: true },
    answer: { type: String, required: true, trim: true },
    sortOrder: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

export type FaqItemAttrs = InferSchemaType<typeof faqItemSchema>;
export const FaqItem = model("FaqItem", faqItemSchema);

const productSectionSchema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    subtitle: { type: String, default: "", trim: true },
    categorySlug: { type: String, default: "", trim: true },
    products: { type: [{ type: Schema.Types.ObjectId, ref: "Product" }], default: [] },
    includeCategoryProducts: { type: Boolean, default: true },
    sortOrder: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

export type ProductSectionAttrs = InferSchemaType<typeof productSectionSchema>;
export const ProductSection = model("ProductSection", productSectionSchema);
