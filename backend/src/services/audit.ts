import type { NextFunction, Request, Response } from "express";
import { AuditLog } from "../models/Audit.js";

const ID = /^[a-f\d]{24}$/i;
const SECRET = /pass(word)?|otp|token|secret/i;
const MAX_DETAIL = 4000;

/** "METHOD /normalised/path" -> readable label. Anything unlisted falls back to the raw route. */
const ACTIONS: Record<string, string> = {
  "POST /categories": "Created category",
  "PATCH /categories/:id": "Updated category",
  "DELETE /categories/:id": "Deleted category",
  "POST /products": "Created product",
  "PATCH /products/:id": "Updated product",
  "DELETE /products/:id": "Hid product",
  "POST /products/import": "Imported products (CSV)",
  "POST /inventory/:id/adjust": "Adjusted stock",
  "PUT /pricing": "Set customer price",
  "DELETE /pricing/:id": "Removed customer price",
  "POST /pricing/import": "Imported customer prices (CSV)",
  "PATCH /customers/:id": "Updated customer",
  "POST /staff": "Added delivery person",
  "PATCH /staff/:id": "Updated delivery person",
  "POST /orders/:id/status": "Changed order status",
  "POST /orders/bulk-status": "Bulk-changed order status",
  "POST /orders/:id/assign": "Assigned delivery person",
  "POST /orders/:id/handover": "Handed order to delivery",
  "POST /orders/:id/invoice": "Generated invoice",
  "POST /payments": "Recorded customer payment",
  "POST /payments/:id/confirm": "Confirmed collected payment",
  "POST /payments/:id/reject": "Rejected collected payment",
  "POST /payments/:id/void": "Voided customer payment",
  "POST /supplier-payments/:id/void": "Voided supplier payment",
  "POST /tickets/:id/reply": "Replied to ticket",
  "POST /returns/:id/approve": "Approved return",
  "POST /returns/:id/reject": "Rejected return",
  "POST /returns/:id/complete": "Completed return",
  "PUT /settings": "Changed store settings",
  "POST /suppliers": "Added supplier",
  "PATCH /suppliers/:id": "Updated supplier",
  "POST /purchases": "Created purchase order",
  "PATCH /purchases/:id": "Edited purchase order",
  "POST /purchases/:id/status": "Changed purchase order status",
  "POST /purchases/:id/receive": "Received goods",
  "POST /supplier-payments": "Paid supplier",
  "POST /standing-orders": "Created standing order",
  "PATCH /standing-orders/:id": "Updated standing order",
  "DELETE /standing-orders/:id": "Deleted standing order",
  "POST /standing-orders/:id/run": "Ran standing order now",
  "POST /standing-orders/:id/skip": "Skipped standing order run",
  "POST /team": "Added admin user",
  "PATCH /team/:id": "Updated admin user",
};

const redact = (value: unknown, depth = 0): unknown => {
  if (depth > 4 || value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.slice(0, 50).map((v) => redact(v, depth + 1));
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, SECRET.test(k) ? "[redacted]" : redact(v, depth + 1)])
  );
};

const summarise = (body: unknown) => {
  if (!body || typeof body !== "object" || !Object.keys(body).length) return undefined;
  const clean = redact(body) as Record<string, unknown>;
  // bulk imports: keep the size, not thousands of rows
  if (Array.isArray(clean.rows)) clean.rows = `${(body as { rows: unknown[] }).rows.length} rows`;
  const json = JSON.stringify(clean);
  return json.length > MAX_DETAIL ? { truncated: json.slice(0, MAX_DETAIL) } : clean;
};

/** Records every successful admin write. Mount after authentication. */
export const auditTrail = (req: Request, res: Response, next: NextFunction) => {
  if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") return next();
  // read-only POSTs (printable documents)
  if (req.path.startsWith("/documents/")) return next();
  const segments = req.path.split("/").filter(Boolean);
  const path = `/${segments.map((s) => (ID.test(s) ? ":id" : s)).join("/")}`;
  const entityId = segments.find((s) => ID.test(s));
  const details = summarise(req.body);
  const dryRun = Boolean((req.body as { dryRun?: boolean } | undefined)?.dryRun);
  res.on("finish", () => {
    if (res.statusCode >= 400 || !req.user || dryRun) return;
    const key = `${req.method} ${path}`;
    AuditLog.create({
      by: req.user.id,
      byName: req.user.name,
      method: req.method,
      path,
      action: ACTIONS[key] ?? key,
      entity: segments[0],
      entityId,
      details,
      status: res.statusCode,
      ip: req.ip,
    }).catch((err: unknown) => console.error("[audit] failed to write log", err));
  });
  next();
};
