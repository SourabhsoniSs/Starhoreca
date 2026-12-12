import { Schema, model } from "mongoose";

/** One admin action that changed data (every non-GET admin request that succeeded). */
const auditLogSchema = new Schema(
  {
    by: { type: Schema.Types.ObjectId, ref: "User", index: true },
    byName: String,
    method: String,
    path: String, // normalised, ids replaced with :id
    action: String, // human-readable label
    entity: { type: String, index: true }, // first path segment, e.g. "products"
    entityId: String,
    details: Schema.Types.Mixed, // redacted request body
    status: Number,
    ip: String,
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
// keep two years of history
auditLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: 2 * 365 * 86400 });
auditLogSchema.index({ entity: 1, entityId: 1, createdAt: -1 });
auditLogSchema.index({ by: 1, createdAt: -1 });

export const AuditLog = model("AuditLog", auditLogSchema);
