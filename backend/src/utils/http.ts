import type { Request } from "express";
import { z } from "zod";
import { AppError } from "./AppError.js";

/** Parse and validate input with a zod schema, throwing a 400 on failure. */
export const parse = <T extends z.ZodType>(schema: T, data: unknown): z.infer<T> => {
  const result = schema.safeParse(data);
  if (!result.success) {
    const message = result.error.issues
      .map((i) => `${i.path.join(".") || "input"}: ${i.message}`)
      .join(", ");
    throw new AppError(message, 400);
  }
  return result.data;
};

/** Deepest page a list can be skipped to; beyond it, narrow the list with filters or dates. */
export const MAX_PAGE = 500;

export const pagination = (req: Request) => {
  const page = Math.min(MAX_PAGE, Math.max(1, Math.floor(Number(req.query.page)) || 1));
  const limit = Math.min(100, Math.max(1, Math.floor(Number(req.query.limit)) || 20));
  return { page, limit, skip: (page - 1) * limit };
};

export const paged = <T>(items: T[], total: number, page: number, limit: number) => ({
  success: true,
  items,
  total,
  page,
  pages: Math.max(1, Math.ceil(total / limit)),
});

export const str = (v: unknown): string | undefined =>
  typeof v === "string" && v.trim() ? v.trim() : undefined;

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Start / end of a "YYYY-MM-DD" day in business time (India; see config/env.ts).
 * `new Date("2026-12-01")` would be UTC midnight, i.e. 5:30 AM in India, and silently drop
 * everything from the first hours of the day.
 */
export const dayStart = (s: string) => {
  const d = new Date(DAY.test(s) ? `${s}T00:00:00` : s);
  if (Number.isNaN(d.getTime())) throw new AppError(`Invalid date "${s}"`, 400);
  return d;
};
export const dayEnd = (s: string) => {
  const d = new Date(DAY.test(s) ? `${s}T23:59:59.999` : s);
  if (Number.isNaN(d.getTime())) throw new AppError(`Invalid date "${s}"`, 400);
  return d;
};

export const escapeRegex =(s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export const objectId = z.string().regex(/^[a-f\d]{24}$/i, "invalid id");

/**
 * A link or image address that is safe to put in href/src: an http(s) URL or a path on this
 * site ("/uploads/..."), or empty to clear it. Rejects javascript:, data: and similar, which
 * would run a script in the browser of the staff member or customer who opens it.
 */
const isSafeUrl = (v: string) => v === "" || /^https?:\/\/[^\s]+$/i.test(v) || /^\/(?![/\\])[^\s]*$/.test(v);
export const safeUrl = z.string().trim().max(500).refine(isSafeUrl, "must be an http(s) link or a path starting with /");
export const safeImageUrl = safeUrl;

/** A list filter value that must be one of the allowed values (comma-separated allowed if `many`); 400 otherwise. */
export const oneOf = (value: unknown, allowed: readonly string[], name: string, many = false): string | undefined => {
  const v = str(value);
  if (!v) return undefined;
  const bad = (many ? v.split(",") : [v]).find((x) => !allowed.includes(x));
  if (bad !== undefined) throw new AppError(`Unknown ${name} "${bad.slice(0, 40)}". Use one of: ${allowed.join(", ")}`, 400);
  return v;
};

/** The client's Idempotency-Key header (one per submit attempt), if it sent a valid one. */
export const idempotencyKey = (req: Request): string | undefined => {
  const v = req.get("Idempotency-Key")?.trim();
  return v && /^[\w-]{8,100}$/.test(v) ? v : undefined;
};

export const notFound =(what: string) => new AppError(`${what} not found`, 404);
