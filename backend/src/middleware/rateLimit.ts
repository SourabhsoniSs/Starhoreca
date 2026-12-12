import type { NextFunction, Request, Response } from "express";
import { redis } from "../config/redis.js";
import { AppError } from "../utils/AppError.js";

/**
 * Fixed-window rate limiter.
 * Uses Redis when it is connected (limits shared by every API instance) and this
 * process's memory otherwise (correct for a single instance). If Redis errors
 * mid-request the memory counter is used, so a Redis outage never opens the gate.
 */

type KeyFn = (req: Request) => string | undefined;

const memory = new Map<string, { count: number; resetAt: number }>();

// drop expired windows once a minute so the map cannot grow without bound
setInterval(() => {
  const now = Date.now();
  for (const [key, w] of memory) if (w.resetAt <= now) memory.delete(key);
}, 60_000).unref();

const hitMemory = (key: string, windowSeconds: number) => {
  const now = Date.now();
  const w = memory.get(key);
  if (!w || w.resetAt <= now) {
    const fresh = { count: 1, resetAt: now + windowSeconds * 1000 };
    memory.set(key, fresh);
    return { count: 1, retryAfter: windowSeconds };
  }
  w.count += 1;
  return { count: w.count, retryAfter: Math.ceil((w.resetAt - now) / 1000) };
};

const hitRedis = async (key: string, windowSeconds: number) => {
  const r = redis();
  if (!r) return null;
  try {
    // one round trip. NX: only the first hit of a window sets the expiry, so a key can never be
    // left without one
    const res = await r.multi().set(key, 0, "EX", windowSeconds, "NX").incr(key).ttl(key).exec();
    if (!res || res.some(([err]) => err)) return null;
    const count = Number(res[1]![1]);
    const ttl = Number(res[2]![1]);
    return { count, retryAfter: ttl > 0 ? ttl : windowSeconds };
  } catch {
    return null;
  }
};

/** Counts one hit for `key`; true when it is over `max` in the current window. */
export const hit = async (key: string, max: number, windowSeconds: number) => {
  const result = (await hitRedis(key, windowSeconds)) ?? hitMemory(key, windowSeconds);
  return { limited: result.count > max, retryAfter: result.retryAfter };
};

/** Clears a counter (used by tests). */
export const resetRateLimits = () => memory.clear();

const byIp: KeyFn = (req) => req.ip;

/**
 * @param name   counter name, e.g. "login"
 * @param max    requests allowed per window
 * @param windowSeconds window length
 * @param keyOf  what to count by (default: client IP). Return undefined to skip limiting.
 */
export const rateLimit =
  (name: string, max: number, windowSeconds: number, keyOf: KeyFn = byIp) =>
  async (req: Request, res: Response, next: NextFunction) => {
    const id = keyOf(req);
    if (!id) return next();
    const { limited, retryAfter } = await hit(`rl:${name}:${id}`, max, windowSeconds);
    if (limited) {
      res.setHeader("Retry-After", String(retryAfter));
      throw new AppError("Too many requests. Please try again in a few minutes.", 429);
    }
    next();
  };

/** Count by signed-in user (falls back to IP). Mount after requireAuth. */
export const byUser: KeyFn = (req) => req.user?.id ?? req.ip;

/** Count by the login identifier in the body, so one account cannot be guessed from many IPs. */
export const byLoginIdentifier: KeyFn = (req) => {
  const id = (req.body as { identifier?: unknown } | undefined)?.identifier;
  return typeof id === "string" && id.trim() ? id.trim().toLowerCase() : undefined;
};
