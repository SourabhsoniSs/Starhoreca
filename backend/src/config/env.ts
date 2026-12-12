import { randomBytes } from "node:crypto";
import dotenv from "dotenv";

dotenv.config();

// All business dates (financial year, "today" on the dashboard, report ranges) are Indian dates.
// Node re-reads TZ when it is assigned, so this works even on servers that run in UTC.
process.env.TZ = "Asia/Kolkata";

const parsePort = (value: string | undefined, fallback: number): number => {
  if (!value) return fallback;
  const parsed = Number.parseInt(value, 10);
  if (Number.isNaN(parsed) || parsed <= 0 || parsed > 65535) {
    throw new Error(`Invalid PORT value: "${value}"`);
  }
  return parsed;
};

const nodeEnv = process.env.NODE_ENV || "development";
const clientUrl = process.env.CLIENT_URL || "http://localhost:5173";

// A short HS256 secret can be guessed offline from any customer's token, which lets
// an attacker sign their own admin token. Require a long random one.
const MIN_SECRET_LENGTH = 32;
let jwtSecret = process.env.JWT_SECRET || "";
if (jwtSecret.length < MIN_SECRET_LENGTH) {
  if (nodeEnv === "production") {
    throw new Error(`JWT_SECRET must be at least ${MIN_SECRET_LENGTH} characters in production`);
  }
  console.warn(
    `[env] JWT_SECRET is missing or shorter than ${MIN_SECRET_LENGTH} characters; using a random one for this run (sessions end on restart)`
  );
  jwtSecret = randomBytes(48).toString("hex");
}

/**
 * TRUST_PROXY: hops of trusted proxies in front of the API ("1" behind one load balancer, the
 * default), a comma-separated list of proxy IPs/CIDRs, or "false" when clients connect directly.
 * If clients can reach the API without passing the proxy, they can fake X-Forwarded-For and
 * get around the per-IP login limits, so set this to the proxy's address range in production.
 */
const parseTrustProxy = (v: string | undefined): boolean | number | string[] => {
  if (!v) {
    if (nodeEnv === "production") console.warn("[env] TRUST_PROXY is not set; trusting 1 proxy hop. Set it to your load balancer's address range.");
    return 1;
  }
  if (v === "false") return false;
  if (v === "true") return true;
  if (/^\d+$/.test(v)) return Number(v);
  return v.split(",").map((s) => s.trim()).filter(Boolean);
};

export const env = {
  trustProxy: parseTrustProxy(process.env.TRUST_PROXY),
  nodeEnv,
  isProd: nodeEnv === "production",
  /** Raw error messages and stack traces go to the browser only when NODE_ENV is explicitly "development", never when it is just unset. */
  showErrorDetails: process.env.NODE_ENV === "development",
  port: parsePort(process.env.PORT, 5000),
  mongoUri: process.env.MONGO_URI || "mongodb://127.0.0.1:27017/starhoreca",
  redisUrl: process.env.REDIS_URL || "",
  clientUrl,
  clientOrigins: clientUrl
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
  jwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "7d",
  uploadDir: process.env.UPLOAD_DIR || "uploads",
  admin: {
    name: process.env.ADMIN_NAME || "Store Admin",
    email: process.env.ADMIN_EMAIL || "",
    phone: process.env.ADMIN_PHONE || "",
    password: process.env.ADMIN_PASSWORD || "",
  },
} as const;
