import { Schema, model } from "mongoose";

const ticketSchema = new Schema(
  {
    ticketNumber: { type: String, required: true, unique: true },
    customer: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    order: { type: Schema.Types.ObjectId, ref: "Order" },
    subject: { type: String, required: true },
    category: {
      type: String,
      enum: ["order", "delivery", "payment", "quality", "account", "other"],
      default: "other",
    },
    priority: { type: String, enum: ["low", "medium", "high"], default: "medium" },
    status: { type: String, enum: ["open", "in_progress", "resolved", "closed"], default: "open", index: true },
    messages: [
      {
        by: { type: Schema.Types.ObjectId, ref: "User" },
        role: String,
        text: String,
        at: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

ticketSchema.index({ status: 1, updatedAt: -1 });
ticketSchema.index({ customer: 1, updatedAt: -1 });

export const Ticket = model("Ticket", ticketSchema);

/**
 * Return request: requested -> approved | rejected -> completed.
 * Completing a return restocks (optional) and issues a credit note against the order.
 */
const returnSchema = new Schema(
  {
    returnNumber: { type: String, required: true, unique: true },
    customer: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    order: { type: Schema.Types.ObjectId, ref: "Order", required: true },
    orderNumber: String,
    items: [
      {
        orderItem: Schema.Types.ObjectId,
        product: { type: Schema.Types.ObjectId, ref: "Product" },
        name: String,
        quantity: Number,
        unitPrice: Number,
        reason: String,
      },
    ],
    reason: String,
    photoUrl: String,
    status: {
      type: String,
      enum: ["requested", "approved", "rejected", "completed"],
      default: "requested",
      index: true,
    },
    amount: { type: Number, default: 0 },
    restock: { type: Boolean, default: true },
    completedAt: Date, // when the credit note was issued; GST reports use it
    adminNote: String,
    resolvedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

returnSchema.index({ order: 1, status: 1 });
returnSchema.index({ status: 1, createdAt: -1 });
returnSchema.index({ customer: 1, createdAt: -1 });

export const ReturnRequest = model("ReturnRequest", returnSchema);
