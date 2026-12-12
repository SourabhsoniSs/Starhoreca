import type { Request, Response } from "express";
import { getDatabaseStatus } from "../config/db.js";
import { env } from "../config/env.js";
import { getRedisStatus } from "../config/redis.js";

let shuttingDown = false;
/** Called on SIGTERM: readiness fails at once so the load balancer stops sending new requests. */
export const markShuttingDown = () => {
  shuttingDown = true;
};

/** Liveness: the process is up and its event loop answers. No dependency checks (a database blip must not restart pods). */
export const getLiveness = (_req: Request, res: Response): void => {
  res.status(200).json({ status: "ok" });
};

/** Readiness: can this instance serve traffic right now? 503 while the database is unreachable or during shutdown. */
export const getReadiness = (_req: Request, res: Response): void => {
  const db = getDatabaseStatus();
  const ready = db.connected && !shuttingDown;
  res.status(ready ? 200 : 503).json({
    status: ready ? "ready" : "not_ready",
    database: db.state,
    redis: getRedisStatus().connected ? "connected" : "unavailable (memory fallbacks)",
    shuttingDown,
  });
};

export const getHealth = (_req: Request, res: Response): void => {
  res.status(200).json({
    success: true,
    status: "ok",
    service: "starhoreca-api",
    environment: env.nodeEnv,
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
    database: getDatabaseStatus(),
    redis: getRedisStatus(),
  });
};
