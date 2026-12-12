import compression from "compression";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import morgan from "morgan";
import { env } from "./config/env.js";
import { getLiveness, getReadiness } from "./controllers/health.controller.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { notFoundHandler } from "./middleware/notFound.js";
import { rateLimit } from "./middleware/rateLimit.js";
import { uploadRoot } from "./middleware/upload.js";
import apiRouter from "./routes/index.js";

export const createApp = () => {
  const app = express();

  // how many proxies (or which proxy addresses) sit in front of the API; client IPs for rate
  // limiting are read from X-Forwarded-For only through these. See TRUST_PROXY in config/env.ts.
  app.set("trust proxy", env.trustProxy);
  // probes for the load balancer / Kubernetes: before every other middleware, so they are
  // never rate limited, logged or slowed by Redis
  app.get("/healthz", getLiveness);
  app.get("/readyz", getReadiness);
  app.use(helmet());
  app.use(
    cors({
      origin: env.clientOrigins,
      credentials: true,
    })
  );
  app.use(compression());
  app.use(morgan(env.isProd ? "combined" : "dev"));
  // spreadsheet imports may be larger (3,000 product rows are ~1.8 MB); every other request
  // stays at 1 MB. A body parsed here is skipped by the general parser below.
  app.use(["/api/admin/products/import", "/api/admin/pricing/import"], express.json({ limit: "8mb" }));
  app.use(express.json({ limit: "1mb" }));
  app.use(express.urlencoded({ extended: true }));

  // uploaded images may be shown by the storefront on another domain: only these are cross-origin readable
  app.use(
    "/uploads",
    helmet.crossOriginResourcePolicy({ policy: "cross-origin" }),
    express.static(uploadRoot, { maxAge: "30d", immutable: true })
  );
  // broad per-IP ceiling against scripts hammering the API; tighter limits sit on login, register, uploads
  app.use("/api", rateLimit("api", 600, 60), apiRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
};
