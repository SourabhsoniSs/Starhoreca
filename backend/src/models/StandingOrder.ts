import { Schema, model, type HydratedDocument, type InferSchemaType } from "mongoose";

/**
 * A repeat order an outlet gets automatically (e.g. the same milk and bread every morning).
 * The scheduler places a normal order from it at `runTime` (IST) on the chosen days.
 */
const standingOrderSchema = new Schema(
  {
    code: { type: String, required: true, unique: true },
    name: { type: String, default: "", trim: true },
    customer: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    addressId: String,
    items: {
      type: [{ product: { type: Schema.Types.ObjectId, ref: "Product", required: true }, quantity: { type: Number, required: true, min: 1 }, _id: false }],
      default: [],
    },
    frequency: { type: String, enum: ["daily", "weekly"], default: "daily" },
    daysOfWeek: { type: [Number], default: [] }, // 0 = Sunday ... 6 = Saturday (weekly only)
    runTime: { type: String, default: "05:00" }, // HH:MM, India time
    deliverySlot: String,
    paymentMode: { type: String, enum: ["cod", "credit", "prepaid"], default: "cod" },
    notes: String,
    isActive: { type: Boolean, default: true, index: true },
    nextRunAt: { type: Date, index: true },
    lastRunAt: Date,
    manualRunAt: Date, // last "run now" from the admin panel; guards against a double click
    lastOrder: { type: Schema.Types.ObjectId, ref: "Order" },
    lastOrderNumber: String,
    lastError: String,
    runs: { type: Number, default: 0 },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

export type StandingOrderAttrs = InferSchemaType<typeof standingOrderSchema>;
export type StandingOrderDoc = HydratedDocument<StandingOrderAttrs>;
export const StandingOrder = model("StandingOrder", standingOrderSchema);
