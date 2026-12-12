import { Schema, model, type InferSchemaType, type HydratedDocument } from "mongoose";

export const ROLES = ["admin", "customer", "delivery"] as const;
export type Role = (typeof ROLES)[number];

/** What an admin-panel user may do. Accounts created before roles existed act as "owner". */
export const ADMIN_ROLES = ["owner", "manager", "accountant", "warehouse", "custom"] as const;
export type AdminRole = (typeof ADMIN_ROLES)[number];

/** Admin panel sections that can be granted individually or via role presets. */
export const AREAS = [
  "dashboard",
  "orders",
  "catalog",
  "inventory",
  "purchases",
  "customers",
  "delivery",
  "finance",
  "support",
  "reports",
  "content",
  "settings",
  "team",
] as const;
export type Area = (typeof AREAS)[number];

export const VERIFICATION_STATUSES = ["pending", "verified", "rejected", "suspended"] as const;

const addressSchema = new Schema(
  {
    label: { type: String, default: "Outlet" },
    line1: { type: String, required: true },
    line2: String,
    landmark: String,
    city: { type: String, required: true },
    state: { type: String, required: true },
    stateCode: String, // 2-digit GST state code, decides CGST/SGST vs IGST
    pincode: { type: String, required: true },
    contactName: String,
    contactPhone: String,
    lat: Number,
    lng: Number,
    isDefault: { type: Boolean, default: false },
  },
  { _id: true }
);

const userSchema = new Schema(
  {
    role: { type: String, enum: ROLES, required: true, index: true },
    name: { type: String, required: true, trim: true },
    email: { type: String, trim: true, lowercase: true, sparse: true, unique: true },
    phone: { type: String, trim: true, sparse: true, unique: true },
    passwordHash: { type: String, required: true, select: false },
    isActive: { type: Boolean, default: true },
    lastLoginAt: Date,
    passwordChangedAt: Date, // tokens issued before this are rejected
    adminRole: { type: String, enum: ADMIN_ROLES }, // admin accounts only
    adminAreas: { type: [{ type: String, enum: AREAS }], default: undefined }, // optional per-section access overrides

    // ---- customer (business) fields ----
    business: {
      name: String,
      type: { type: String }, // restaurant, hotel, cafe, cloud kitchen, caterer...
      gstin: { type: String, uppercase: true, trim: true },
      fssai: String,
      pan: { type: String, uppercase: true, trim: true },
    },
    addresses: { type: [addressSchema], default: [] },
    verification: {
      status: { type: String, enum: VERIFICATION_STATUSES, default: "pending" },
      note: String,
      verifiedAt: Date,
      verifiedBy: { type: Schema.Types.ObjectId, ref: "User" },
    },
    credit: {
      limit: { type: Number, default: 0 }, // 0 = no credit, cash/COD only
      termsDays: { type: Number, default: 0 },
    },
    discountPercent: { type: Number, default: 0, min: 0, max: 90 }, // group-level wholesale discount
    orderLockUntil: { type: Date, select: false }, // short lock while a credit order is being placed

    // ---- delivery staff fields ----
    delivery: {
      vehicleNumber: String,
      zone: String,
    },
  },
  { timestamps: true }
);
userSchema.index({ role: 1, "verification.status": 1, createdAt: -1 }); // customer list filter + sort

userSchema.set("toJSON", {
  transform: (_doc, ret: Record<string, unknown>) => {
    delete ret.passwordHash;
    delete ret.__v;
    return ret;
  },
});

export type UserAttrs = InferSchemaType<typeof userSchema>;
export type UserDoc = HydratedDocument<UserAttrs>;
export const User = model("User", userSchema);
