import { Schema, model, type InferSchemaType } from "mongoose";

/** Singleton document holding the seller's business, tax and checkout settings. */
const settingsSchema = new Schema(
  {
    _id: { type: String, default: "store" },
    businessName: { type: String, default: "Starhoreca" },
    legalName: { type: String, default: "" },
    gstin: { type: String, default: "" },
    pan: { type: String, default: "" },
    fssai: { type: String, default: "" },
    stateName: { type: String, default: "Delhi" },
    stateCode: { type: String, default: "07" },
    address: { type: String, default: "" },
    phone: { type: String, default: "" },
    email: { type: String, default: "" },
    bank: {
      accountName: { type: String, default: "" },
      accountNumber: { type: String, default: "" },
      ifsc: { type: String, default: "" },
      bankName: { type: String, default: "" },
      upiId: { type: String, default: "" },
    },
    socialLinks: {
      linkedin: { type: String, default: "https://www.linkedin.com" },
      instagram: { type: String, default: "https://www.instagram.com" },
      youtube: { type: String, default: "https://www.youtube.com" },
      facebook: { type: String, default: "" },
      x: { type: String, default: "" },
    },
    invoicePrefix: { type: String, default: "INV" },
    invoiceTerms: {
      type: String,
      default: "Goods once sold will be taken back only as per return policy. Subject to local jurisdiction.",
    },
    pricesIncludeGst: { type: Boolean, default: true },
    minOrderValue: { type: Number, default: 0 },
    deliveryFee: { type: Number, default: 149 },
    freeDeliveryThreshold: { type: Number, default: 2500 },
    codEnabled: { type: Boolean, default: true },
    creditEnabled: { type: Boolean, default: true },
    requireVerificationToOrder: { type: Boolean, default: true },
    deliverySlots: { type: [String], default: ["6:00 AM - 9:00 AM", "9:00 AM - 12:00 PM", "2:00 PM - 6:00 PM"] },
    returnWindowDays: { type: Number, default: 2 },
  },
  { timestamps: true }
);

export type SettingsAttrs = InferSchemaType<typeof settingsSchema>;
export const Settings = model("Settings", settingsSchema);

export const DEFAULT_SOCIAL_LINKS = {
  linkedin: "https://www.linkedin.com",
  instagram: "https://www.instagram.com",
  youtube: "https://www.youtube.com",
  facebook: "",
  x: "",
};

export const getSettings = async () => {
  const existing = await Settings.findById("store").lean();
  if (existing) {
    return { ...existing, socialLinks: existing.socialLinks ?? DEFAULT_SOCIAL_LINKS };
  }
  return (await Settings.create({ _id: "store" })).toObject();
};
