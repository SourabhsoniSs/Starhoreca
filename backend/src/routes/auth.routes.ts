import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { hashPassword, verifyPassword } from "../services/passwords.js";
import { Router } from "express";
import { z } from "zod";
import { passwordChangeStamp, requireAuth, revokeToken, signToken } from "../middleware/auth.js";
import { byLoginIdentifier, byUser, rateLimit } from "../middleware/rateLimit.js";
import { User, type UserDoc } from "../models/User.js";
import { AppError } from "../utils/AppError.js";
import { parse } from "../utils/http.js";

const router = Router();
/** A real hash (same cost as stored ones) of a random password, compared against when no account matches. */
const DUMMY_HASH = bcrypt.hashSync(randomBytes(16).toString("hex"), 10);

export const addressInput = z.object({
  label: z.string().max(40).optional(),
  line1: z.string().min(3).max(200),
  line2: z.string().max(200).optional(),
  landmark: z.string().max(120).optional(),
  city: z.string().min(2).max(80),
  state: z.string().min(2).max(80),
  stateCode: z.string().regex(/^\d{2}$/, "2-digit GST state code").optional(),
  pincode: z.string().regex(/^\d{6}$/, "6-digit pincode"),
  contactName: z.string().max(80).optional(),
  contactPhone: z.string().max(20).optional(),
  lat: z.number().optional(),
  lng: z.number().optional(),
  isDefault: z.boolean().optional(),
});

const phone = z.string().regex(/^[6-9]\d{9}$/, "10-digit Indian mobile number");
export const gstin = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/, "invalid GSTIN");

const registerInput = z.object({
  name: z.string().min(2).max(80),
  phone,
  email: z.email().optional().or(z.literal("")),
  password: z.string().min(8, "at least 8 characters").max(100),
  businessName: z.string().min(2).max(120),
  businessType: z.string().max(40).optional(),
  gstin: gstin.optional().or(z.literal("")),
  fssai: z.string().max(20).optional(),
  address: addressInput.optional(),
});

export const authResponse = (user: UserDoc) => ({
  success: true,
  token: signToken({ id: user.id, role: user.role as "admin" | "customer" | "delivery", name: user.name }),
  user: user.toJSON(),
});

router.post("/register", rateLimit("register", 10, 3600), async (req, res) => {
  const body = parse(registerInput, req.body);
  const email = body.email || undefined;
  const taken = await User.exists({ $or: [{ phone: body.phone }, ...(email ? [{ email }] : [])] });
  if (taken) throw new AppError("An account with this phone or email already exists", 409);

  const gst = body.gstin || undefined;
  const address = body.address
    ? { ...body.address, stateCode: body.address.stateCode ?? gst?.slice(0, 2), isDefault: true }
    : undefined;
  const user = await User.create({
    role: "customer",
    name: body.name,
    phone: body.phone,
    email,
    passwordHash: await hashPassword(body.password),
    business: { name: body.businessName, type: body.businessType, gstin: gst, fssai: body.fssai },
    addresses: address ? [address] : [],
  });
  res.status(201).json(authResponse(user));
});

const loginInput = z.object({
  identifier: z.string().min(3), // phone or email
  password: z.string().min(1),
  role: z.enum(["admin", "customer"]).optional(),
});

router.post(
  "/login",
  rateLimit("login", 10, 900), // per IP
  rateLimit("login-account", 20, 900, byLoginIdentifier), // per account, against guessing from many IPs
  async (req, res) => {
    const { identifier, password, role } = parse(loginInput, req.body);
    const id = identifier.trim().toLowerCase();
    const user = await User.findOne({ $or: [{ email: id }, { phone: id }] }).select("+passwordHash");
    // always run one password comparison, so an unknown account answers as slowly as a known
    // one and response time does not reveal which phone numbers / emails are registered
    const passwordOk = await verifyPassword(password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !passwordOk) {
      throw new AppError("Wrong phone/email or password", 401);
    }
    // delivery staff are assignment records only; there is no delivery panel yet
    if (user.role === "delivery") throw new AppError("Delivery staff accounts cannot sign in", 403);
    if (role && user.role !== role) throw new AppError("This account cannot sign in here", 403);
    if (!user.isActive) throw new AppError("Your account is disabled. Please contact support.", 403);
    user.lastLoginAt = new Date();
    await user.save();
    res.json(authResponse(user));
  }
);

router.get("/me", requireAuth(), async (req, res) => {
  const user = await User.findById(req.user!.id);
  res.json({ success: true, user });
});

router.post("/logout", requireAuth(), async (req, res) => {
  await revokeToken(req.user!);
  res.json({ success: true });
});

router.patch("/password", requireAuth(), rateLimit("password", 5, 900, byUser), async (req, res) => {
  const body = parse(z.object({ currentPassword: z.string(), newPassword: z.string().min(8).max(100) }), req.body);
  const user = await User.findById(req.user!.id).select("+passwordHash");
  if (!user || !(await verifyPassword(body.currentPassword, user.passwordHash))) {
    throw new AppError("Current password is wrong", 400);
  }
  user.passwordHash = await hashPassword(body.newPassword);
  user.passwordChangedAt = passwordChangeStamp(); // signs out every other session
  await user.save();
  await revokeToken(req.user!);
  // a fresh token keeps this browser signed in
  res.json(authResponse(user));
});

export default router;
