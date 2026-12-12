import type { NextFunction, Request, Response } from "express";
import { AREAS, User, type AdminRole, type Area } from "../models/User.js";
import { AppError } from "../utils/AppError.js";

export { AREAS, type Area };

const ALL: readonly Area[] = [...AREAS];
export const ROLE_AREAS: Record<AdminRole, readonly Area[]> = {
  owner: ALL,
  manager: ALL.filter((a) => a !== "settings" && a !== "team"),
  accountant: ["dashboard", "orders", "customers", "finance", "purchases", "reports"],
  warehouse: ["dashboard", "orders", "inventory", "purchases", "delivery"],
  custom: ["dashboard"],
};

/** Resolves effective allowed sections for an admin account, honoring custom per-user sections. */
export const resolveAreas = (
  role: AdminRole | undefined,
  customAreas?: readonly Area[] | null
): readonly Area[] => {
  const effectiveRole = role ?? "owner";
  if (effectiveRole === "owner") return ALL;
  if (Array.isArray(customAreas) && customAreas.length > 0) {
    const valid = new Set<Area>(AREAS);
    const deduped = Array.from(new Set(customAreas.filter((a) => valid.has(a))));
    if (deduped.length > 0) return deduped;
  }
  return ROLE_AREAS[effectiveRole] ?? ROLE_AREAS.custom;
};

/** First path segment of an admin API route -> the area that guards it. Unlisted = any admin. */
const SEGMENT_AREA: Record<string, Area> = {
  dashboard: "dashboard",
  orders: "orders",
  documents: "orders",
  "standing-orders": "orders",
  categories: "catalog",
  products: "catalog",
  pricing: "catalog",
  sections: "catalog",
  inventory: "inventory",
  suppliers: "purchases",
  purchases: "purchases",
  reorder: "purchases",
  "supplier-payments": "purchases",
  payables: "purchases",
  customers: "customers",
  staff: "delivery",
  payments: "finance",
  dues: "finance",
  tickets: "support",
  returns: "support",
  reports: "reports",
  banners: "content",
  testimonials: "content",
  faqs: "content",
  settings: "settings",
  team: "team",
  audit: "team",
};

/** Lookup lists every admin needs to fill forms (product, customer and staff pickers). */
const SHARED_READ: Area[] = ["catalog", "customers", "delivery"];

/** Admin routes any signed-in admin may use (their own access info, global search). */
const OPEN_SEGMENTS = new Set(["access", "search"]);

/**
 * The section guarding an admin path: an Area, "open" for routes every admin may use, or
 * "deny" for anything unknown. Routing ignores letter case, so the lookup must too: otherwise
 * "/SETTINGS" would match the settings handler without matching the settings section.
 */
export const areaFor = (path: string): Area | "open" | "deny" => {
  const segment = (path.split("/")[1] ?? "").toLowerCase();
  if (OPEN_SEGMENTS.has(segment)) return "open";
  return SEGMENT_AREA[segment] ?? "deny";
};

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      adminRole?: AdminRole;
      adminAreas?: readonly Area[];
    }
  }
}

/** Loads the admin's role & sections (fresh from the DB) and enforces area access. */
export const enforceAdminAccess = async (req: Request, _res: Response, next: NextFunction) => {
  // loaded by requireAuth with the account check; read here only if that did not happen
  const user = req.account ?? (await User.findById(req.user!.id).select("adminRole adminAreas").lean());
  const role = (user?.adminRole as AdminRole | undefined) ?? "owner";
  const areas = resolveAreas(role, user?.adminAreas as Area[] | undefined);
  req.adminRole = role;
  req.adminAreas = areas;
  const area = areaFor(req.path);
  if (area === "open" || (area !== "deny" && areas.includes(area))) return next();
  // unknown path: no handler exists for it, so answer 404 exactly as before, but never let it through
  if (area === "deny") throw new AppError("Not found", 404);
  if (req.method === "GET" && SHARED_READ.includes(area)) return next();
  throw new AppError("Your account does not have access to this section", 403);
};

const isAreaArray = (v: unknown): v is readonly Area[] => Array.isArray(v);

export const canAccess = (roleOrAreas: AdminRole | readonly Area[] | undefined, area: Area) =>
  isAreaArray(roleOrAreas)
    ? roleOrAreas.includes(area)
    : ROLE_AREAS[(roleOrAreas as AdminRole | undefined) ?? "owner"].includes(area);
