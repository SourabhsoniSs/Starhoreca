import { Schema, model } from "mongoose";

/**
 * Money received from (or credited to) a customer.
 * Cash collected by a delivery person starts as "pending" until the admin
 * reconciles it; everything recorded by the admin is "confirmed" directly.
 */
const allocationSchema = new Schema(
  { order: { type: Schema.Types.ObjectId, ref: "Order" }, orderNumber: String, amount: Number },
  { _id: false }
);

const paymentSchema = new Schema(
  {
    receiptNumber: { type: String, required: true, unique: true },
    customer: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    amount: { type: Number, required: true, min: 0.01 },
    mode: { type: String, enum: ["cash", "upi", "bank_transfer", "cheque", "card", "credit_note"], required: true },
    reference: String,
    note: String,
    // void = a confirmed payment cancelled because it was recorded by mistake
    status: { type: String, enum: ["pending", "confirmed", "rejected", "void"], default: "confirmed", index: true },
    allocations: { type: [allocationSchema], default: [] },
    unallocated: { type: Number, default: 0 }, // advance sitting on the account
    idempotencyKey: { type: String }, // client key of the submit; a double submit records one receipt
    collectedBy: { type: Schema.Types.ObjectId, ref: "User" },
    recordedBy: { type: Schema.Types.ObjectId, ref: "User" },
    confirmedAt: Date,
    voidedAt: Date,
    voidedBy: { type: Schema.Types.ObjectId, ref: "User" },
    voidReason: String,
  },
  { timestamps: true }
);

paymentSchema.index({ "allocations.order": 1 }); // payments shown on an order
paymentSchema.index({ customer: 1, createdAt: -1 });
paymentSchema.index(
  { customer: 1, idempotencyKey: 1 },
  { name: "customer_idempotency_unique", unique: true, partialFilterExpression: { idempotencyKey: { $type: "string" } } }
);
paymentSchema.index({ customer: 1, status: 1, createdAt: 1 }); // advances to apply, oldest first
paymentSchema.index({ status: 1, createdAt: -1 });
paymentSchema.index({ collectedBy: 1, status: 1 });

export const Payment = model("Payment", paymentSchema);

/** Sequential counters for order, invoice, receipt and ticket numbers. */
const counterSchema = new Schema({ _id: String, seq: { type: Number, default: 0 } });
export const Counter = model("Counter", counterSchema);

export const nextSequence = async (key: string): Promise<number> => {
  const doc = await Counter.findOneAndUpdate(
    { _id: key },
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: "after" }
  ).lean();
  return doc!.seq;
};

/** Indian financial year label like 2026-27 */
export const financialYear = (d = new Date()) => {
  const y = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1;
  return `${y}-${String((y + 1) % 100).padStart(2, "0")}`;
};
