import { Schema, model, type HydratedDocument, type InferSchemaType } from "mongoose";

/** A vendor the business buys stock from. */
const supplierSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    contactName: { type: String, default: "", trim: true },
    phone: { type: String, default: "", trim: true },
    email: { type: String, default: "", trim: true, lowercase: true },
    gstin: { type: String, default: "", trim: true, uppercase: true },
    address: { type: String, default: "", trim: true },
    paymentTermsDays: { type: Number, default: 0, min: 0 },
    leadTimeDays: { type: Number, default: 2, min: 0 },
    notes: { type: String, default: "" },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

export type SupplierAttrs = InferSchemaType<typeof supplierSchema>;
export const Supplier = model("Supplier", supplierSchema);

/**
 * Purchase order lifecycle:
 * draft -> ordered -> partial -> received
 * draft/ordered (nothing received) -> cancelled
 * partial -> closed (supplier will not send the rest)
 */
export const PO_STATUSES = ["draft", "ordered", "partial", "received", "closed", "cancelled"] as const;
export type PoStatus = (typeof PO_STATUSES)[number];

const poItemSchema = new Schema(
  {
    product: { type: Schema.Types.ObjectId, ref: "Product", required: true },
    sku: String,
    name: String,
    packSize: String,
    quantity: { type: Number, required: true, min: 1 },
    receivedQty: { type: Number, default: 0, min: 0 },
    unitCost: { type: Number, required: true, min: 0 }, // per unit, excluding GST
    gstRate: { type: Number, default: 0 },
  },
  { _id: true }
);

const receiptSchema = new Schema(
  {
    at: { type: Date, default: Date.now },
    by: { type: Schema.Types.ObjectId, ref: "User" },
    supplierInvoiceNo: String,
    note: String,
    lines: [{ item: Schema.Types.ObjectId, product: Schema.Types.ObjectId, name: String, quantity: Number }],
    value: Number,
  },
  { _id: true }
);

const purchaseOrderSchema = new Schema(
  {
    poNumber: { type: String, required: true, unique: true },
    supplier: { type: Schema.Types.ObjectId, ref: "Supplier", required: true, index: true },
    supplierName: String,
    status: { type: String, enum: PO_STATUSES, default: "draft", index: true },
    items: { type: [poItemSchema], default: [] },
    orderedTotal: { type: Number, default: 0 }, // incl. GST, for everything ordered
    receivedValue: { type: Number, default: 0 }, // incl. GST, what the supplier can bill us for
    amountPaid: { type: Number, default: 0 },
    paymentStatus: { type: String, enum: ["unpaid", "partial", "paid"], default: "unpaid", index: true },
    expectedDate: Date,
    dueDate: Date,
    notes: String,
    receipts: { type: [receiptSchema], default: [] },
    statusHistory: [{ status: String, at: { type: Date, default: Date.now }, by: { type: Schema.Types.ObjectId, ref: "User" }, note: String }],
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  // concurrent receives on the same PO fail instead of double-counting
  { timestamps: true, optimisticConcurrency: true }
);
purchaseOrderSchema.index({ createdAt: -1 });
purchaseOrderSchema.index({ supplier: 1, createdAt: -1 });
purchaseOrderSchema.index({ status: 1, createdAt: -1 });

export type PurchaseOrderAttrs = InferSchemaType<typeof purchaseOrderSchema>;
export type PurchaseOrderDoc = HydratedDocument<PurchaseOrderAttrs>;
export const PurchaseOrder = model("PurchaseOrder", purchaseOrderSchema);

/** Money paid to a supplier, settled against received purchase orders oldest first. */
const supplierPaymentSchema = new Schema(
  {
    paymentNumber: { type: String, required: true, unique: true },
    supplier: { type: Schema.Types.ObjectId, ref: "Supplier", required: true, index: true },
    amount: { type: Number, required: true, min: 0.01 },
    mode: { type: String, enum: ["cash", "upi", "bank_transfer", "cheque", "card"], required: true },
    reference: String,
    note: String,
    paidAt: { type: Date, default: Date.now },
    allocations: { type: [{ po: { type: Schema.Types.ObjectId, ref: "PurchaseOrder" }, poNumber: String, amount: Number, _id: false }], default: [] },
    unallocated: { type: Number, default: 0 }, // advance sitting with the supplier
    preferredPo: { type: Schema.Types.ObjectId, ref: "PurchaseOrder" },
    recordedBy: { type: Schema.Types.ObjectId, ref: "User" },
    // set when a payment recorded by mistake is cancelled; its money is taken back off the POs it settled
    voided: { type: Boolean, default: false },
    voidedAt: Date,
    voidedBy: { type: Schema.Types.ObjectId, ref: "User" },
    voidReason: String,
    // sent by the admin screen so a double click or retried request records the payment once
    idempotencyKey: { type: String, select: false },
  },
  { timestamps: true }
);

supplierPaymentSchema.index(
  { supplier: 1, idempotencyKey: 1 },
  { name: "supplier_idempotency_unique", unique: true, partialFilterExpression: { idempotencyKey: { $type: "string" } } }
);
supplierPaymentSchema.index({ "allocations.po": 1 });
supplierPaymentSchema.index({ supplier: 1, paidAt: -1 });
supplierPaymentSchema.index({ paidAt: -1 });

export const SupplierPayment = model("SupplierPayment", supplierPaymentSchema);
