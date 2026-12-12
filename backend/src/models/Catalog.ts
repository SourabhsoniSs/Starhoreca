import { Schema, model, type InferSchemaType, type HydratedDocument } from "mongoose";

const categorySchema = new Schema(
  {
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    shortName: String,
    description: { type: String, default: "" },
    iconName: { type: String, default: "package" },
    image: { type: String, default: "" },
    accentBg: { type: String, default: "#F4F7FB" },
    accentText: { type: String, default: "#0B1F3A" },
    badge: String,
    featured: { type: Boolean, default: false },
    sortOrder: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export type CategoryAttrs = InferSchemaType<typeof categorySchema>;
export const Category = model("Category", categorySchema);

const slabSchema = new Schema(
  { minQty: { type: Number, required: true, min: 1 }, price: { type: Number, required: true, min: 0 } },
  { _id: false }
);

const productSchema = new Schema(
  {
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    sku: { type: String, required: true, unique: true, uppercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    brand: { type: String, default: "" },
    category: { type: Schema.Types.ObjectId, ref: "Category", required: true, index: true },
    description: { type: String, default: "" },
    packSize: { type: String, default: "" },
    unitLabel: { type: String, default: "unit" },

    // pricing
    mrp: { type: Number, required: true, min: 0 },
    price: { type: Number, required: true, min: 0 }, // base wholesale price
    // weighted average purchase cost per unit, excl. GST; updated when goods are received. Admin only.
    costPrice: { type: Number, default: 0, min: 0, select: false },
    slabs: { type: [slabSchema], default: [] }, // quantity-based wholesale price breaks
    hsn: { type: String, default: "" },
    gstRate: { type: Number, default: 5, enum: [0, 0.25, 3, 5, 12, 18, 28] },
    minOrderQty: { type: Number, default: 1, min: 1 },
    maxOrderQty: { type: Number, default: 0 }, // 0 = unlimited

    // inventory
    stock: { type: Number, default: 0 },
    lowStockThreshold: { type: Number, default: 10 },
    binLocation: { type: String, default: "" }, // shows on picking list
    trackInventory: { type: Boolean, default: true },

    // storefront presentation
    image: { type: String, default: "" },
    imageMode: { type: String, enum: ["cutout", "photo"], default: "photo" },
    imageTint: { type: String, default: "#F8FAFC" },
    imageAlt: { type: String, default: "" },
    dietaryType: { type: String, enum: ["veg", "non-veg", "egg", "none"], default: "none" },
    badge: String,
    deliveryTag: { type: String, enum: ["Standard", "Cold Chain", "Next Day", "Express 24h"], default: "Standard" },
    shelfLife: { type: String, default: "" },
    origin: { type: String, default: "" },
    rating: { type: Number, default: 0 },
    reviewCount: { type: Number, default: 0 },
    tags: { type: [String], default: [] },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

productSchema.index({ name: "text", brand: "text", tags: "text", sku: "text" });

export type ProductAttrs = InferSchemaType<typeof productSchema>;
export type ProductDoc = HydratedDocument<ProductAttrs>;
export const Product = model("Product", productSchema);

/** Customer-specific negotiated price for one product (overrides everything else). */
const customerPriceSchema = new Schema(
  {
    customer: { type: Schema.Types.ObjectId, ref: "User", required: true },
    product: { type: Schema.Types.ObjectId, ref: "Product", required: true },
    price: { type: Number, required: true, min: 0 },
    validTill: Date,
    note: String,
  },
  { timestamps: true }
);
customerPriceSchema.index({ customer: 1, product: 1 }, { unique: true });

export const CustomerPrice = model("CustomerPrice", customerPriceSchema);

const stockMovementSchema = new Schema(
  {
    product: { type: Schema.Types.ObjectId, ref: "Product", required: true, index: true },
    type: { type: String, enum: ["purchase", "sale", "adjustment", "return", "cancel", "damage"], required: true },
    quantity: { type: Number, required: true }, // signed: + in, - out
    balanceAfter: Number,
    reference: String, // order number, PO number, etc.
    note: String,
    by: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);
// stock history: newest first, overall, per product and per type
stockMovementSchema.index({ product: 1, createdAt: -1 });
stockMovementSchema.index({ createdAt: -1 });
stockMovementSchema.index({ type: 1, createdAt: -1 });

export const StockMovement = model("StockMovement", stockMovementSchema);
