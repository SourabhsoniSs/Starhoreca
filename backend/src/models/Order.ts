import { Schema, model, type InferSchemaType, type HydratedDocument } from "mongoose";

/**
 * Order lifecycle:
 * placed -> confirmed -> processing (picking) -> packed      (admin)
 *        -> picked -> dispatched -> out_for_delivery -> delivered   (delivery person)
 * cancelled can happen any time before dispatch.
 */
export const ORDER_STATUSES = [
  "placed",
  "confirmed",
  "processing",
  "packed",
  "picked",
  "dispatched",
  "out_for_delivery",
  "delivered",
  "cancelled",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const PAYMENT_MODES = ["cod", "credit", "prepaid"] as const;

const orderItemSchema = new Schema(
  {
    product: { type: Schema.Types.ObjectId, ref: "Product", required: true },
    sku: String,
    name: String,
    brand: String,
    packSize: String,
    unitLabel: String,
    image: String,
    hsn: String,
    binLocation: String,
    quantity: { type: Number, required: true, min: 1 },
    mrp: Number,
    unitPrice: { type: Number, required: true }, // price charged per unit (incl. GST if settings say so)
    priceSource: { type: String, enum: ["base", "slab", "discount", "customer"], default: "base" },
    gstRate: Number,
    taxableValue: Number,
    cgst: Number,
    sgst: Number,
    igst: Number,
    lineTotal: Number,
    returnedQty: { type: Number, default: 0 },
    stockTaken: Boolean, // stock was deducted for this line at placement, so cancelling gives it back
  },
  { _id: true }
);

const itemCostSchema = new Schema({ product: { type: Schema.Types.ObjectId, ref: "Product" }, unitCost: Number }, { _id: false });

const orderSchema = new Schema(
  {
    orderNumber: { type: String, required: true, unique: true },
    customer: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    customerSnapshot: {
      name: String,
      businessName: String,
      phone: String,
      email: String,
      gstin: String,
    },
    shippingAddress: {
      label: String,
      line1: String,
      line2: String,
      landmark: String,
      city: String,
      state: String,
      stateCode: String,
      pincode: String,
      contactName: String,
      contactPhone: String,
      lat: Number,
      lng: Number,
    },
    items: { type: [orderItemSchema], default: [] },
    // purchase cost per product at the time of sale, for margin reports. Never sent to customers.
    itemCosts: {
      type: [itemCostSchema],
      default: undefined,
      select: false,
    },

    subtotal: Number, // sum of line totals
    taxableTotal: Number,
    cgstTotal: Number,
    sgstTotal: Number,
    igstTotal: Number,
    deliveryFee: { type: Number, default: 0 },
    roundOff: { type: Number, default: 0 },
    grandTotal: { type: Number, required: true },
    interState: { type: Boolean, default: false },

    status: { type: String, enum: ORDER_STATUSES, default: "placed", index: true },
    statusHistory: [
      {
        status: String,
        at: { type: Date, default: Date.now },
        by: { type: Schema.Types.ObjectId, ref: "User" },
        note: String,
      },
    ],
    notes: String,
    deliverySlot: String,
    cancelReason: String,

    // payment
    paymentMode: { type: String, enum: PAYMENT_MODES, default: "cod" },
    paymentStatus: { type: String, enum: ["unpaid", "partial", "paid"], default: "unpaid", index: true },
    amountPaid: { type: Number, default: 0 },
    dueDate: Date,

    // delivery
    deliveryPerson: { type: Schema.Types.ObjectId, ref: "User", index: true },
    assignedAt: Date,
    deliveryOtp: { type: String, select: false },
    /** Client-sent key of the checkout attempt; a retry with the same key returns this order. */
    idempotencyKey: { type: String },
    /** Wrong delivery codes entered so far; at 10 only an owner can confirm delivery. */
    otpFailures: { type: Number, default: 0, select: false },
    proofOfDelivery: {
      // otp = customer's code checked; override = an owner confirmed without it (reason in note)
      method: { type: String, enum: ["otp", "photo", "override"] },
      photoUrl: String,
      receivedBy: String,
      note: String,
      at: Date,
    },
    deliveredAt: Date,

    // GST invoice
    invoice: {
      number: String,
      date: Date,
    },
  },
  { timestamps: true }
);

orderSchema.index({ createdAt: -1 });
// a GST invoice number may never repeat. Partial (not sparse): the invoice claim writes
// invoice.date while the number is still empty.
orderSchema.index(
  { "invoice.number": 1 },
  { name: "invoice_number_unique", unique: true, partialFilterExpression: { "invoice.number": { $type: "string" } } }
);
// list filters + newest-first sort, customer history, dues/allocation and reports
orderSchema.index({ customer: 1, createdAt: -1 });
// one order per checkout attempt, even if two servers raced past the lock
orderSchema.index(
  { customer: 1, idempotencyKey: 1 },
  { name: "customer_idempotency_unique", unique: true, partialFilterExpression: { idempotencyKey: { $type: "string" } } }
);
orderSchema.index({ customer: 1, paymentStatus: 1, createdAt: 1 });
orderSchema.index({ status: 1, createdAt: -1 });
orderSchema.index({ paymentStatus: 1, createdAt: -1 });
orderSchema.index({ deliveryPerson: 1, status: 1, createdAt: -1 });
orderSchema.index({ "invoice.date": 1 }, { sparse: true });
orderSchema.index({ status: 1, deliveredAt: 1 });

export type OrderAttrs = InferSchemaType<typeof orderSchema>;
export type OrderDoc = HydratedDocument<OrderAttrs>;
export const Order = model("Order", orderSchema);
