import type { NextFunction, Request, Response } from "express";
import jwt, { type SignOptions } from "jsonwebtoken";
import { randomUUID } from "node:crypto";
import { env } from "../config/env.js";
import { redis } from "../config/redis.js";
import { User, type Role } from "../models/User.js";
import { AppError } from "../utils/AppError.js";

export interface AuthUser {
  id: string;
  role: Role;
  name: string;
  jti: string;
  exp: number;
  iat: number;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
      /** Admin role and sections of the signed-in account, loaded with the account check. */
      account?: { adminRole?: string; adminAreas?: string[] };
    }
  }
}

interface TokenPayload {
  sub: string;
  role: Role;
  name: string;
  jti: string;
  exp: number;
  iat: number;
}

/**
 * Logged-out token ids. Kept in Redis when connected (shared by all instances),
 * otherwise in memory until the token would have expired anyway.
 */
const revokedInMemory = new Map<string, number>(); // jti -> expiry (ms)
setInterval(() => {
  const now = Date.now();
  for (const [jti, exp] of revokedInMemory) if (exp <= now) revokedInMemory.delete(jti);
}, 60_000).unref();

const isRevoked = async (jti: string) => {
  if (revokedInMemory.has(jti)) return true;
  const r = redis();
  if (!r) return false;
  return Boolean(await r.exists(`revoked:${jti}`).catch(() => 0));
};

/** Mark a password change so every token issued before it stops working. */
export const passwordChangeStamp = () => new Date(Date.now() - 1000);

export const signToken = (user: { id: string; role: Role; name: string }) =>
  jwt.sign({ role: user.role, name: user.name }, env.jwtSecret, {
    subject: user.id,
    jwtid: randomUUID(),
    expiresIn: env.jwtExpiresIn as SignOptions["expiresIn"],
  });

const readToken = (req: Request): string | null => {
  const header = req.headers.authorization;
  if (header?.startsWith("Bearer ")) return header.slice(7);
  return null;
};

const verify = async (token: string): Promise<AuthUser> => {
  let payload: TokenPayload;
  try {
    payload = jwt.verify(token, env.jwtSecret) as TokenPayload;
  } catch {
    throw new AppError("Session expired, please log in again", 401);
  }
  if (await isRevoked(payload.jti)) {
    throw new AppError("Session ended, please log in again", 401);
  }
  return { id: payload.sub, role: payload.role, name: payload.name, jti: payload.jti, exp: payload.exp, iat: payload.iat };
};

/** Requires a valid token; optionally restricts to roles. Also rejects deactivated accounts. */
export const requireAuth =
  (...roles: Role[]) =>
  async (req: Request, _res: Response, next: NextFunction) => {
    const token = readToken(req);
    if (!token) throw new AppError("Please log in", 401);
    const user = await verify(token);
    if (roles.length && !roles.includes(user.role)) {
      throw new AppError("You do not have access to this area", 403);
    }
    req.account = await checkAccount(user);
    req.user = user;
    next();
  };

/**
 * The account behind a valid token must still be active, and the token must be newer than the
 * last password change. Also loads the admin role and sections, so the admin access check
 * needs no second lookup of the same user.
 */
const checkAccount = async (user: AuthUser) => {
  const account = await User.findById(user.id).select("isActive passwordChangedAt adminRole adminAreas").lean();
  if (!account?.isActive) throw new AppError("Account is disabled", 401);
  if (account.passwordChangedAt && user.iat * 1000 < account.passwordChangedAt.getTime()) {
    throw new AppError("Password was changed, please log in again", 401);
  }
  return { adminRole: account.adminRole ?? undefined, adminAreas: account.adminAreas ?? undefined };
};

/**
 * Attaches req.user when a valid token for a still-active account is present, otherwise
 * continues anonymously (so a disabled account or an old token sees public prices only).
 */
export const optionalAuth = async (req: Request, _res: Response, next: NextFunction) => {
  const token = readToken(req);
  if (token) {
    try {
      const user = await verify(token);
      req.account = await checkAccount(user);
      req.user = user;
    } catch {
      /* anonymous */
    }
  }
  next();
};

export const revokeToken = async (user: AuthUser) => {
  const ttl = Math.max(1, user.exp - Math.floor(Date.now() / 1000));
  revokedInMemory.set(user.jti, Date.now() + ttl * 1000);
  const r = redis();
  if (r) await r.set(`revoked:${user.jti}`, "1", "EX", ttl).catch(() => undefined);
};
