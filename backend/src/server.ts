import { connectDatabase, disconnectDatabase } from "./config/db.js";
import { env } from "./config/env.js";
import { connectRedis, disconnectRedis } from "./config/redis.js";
import { createApp } from "./app.js";
import { markShuttingDown } from "./controllers/health.controller.js";
import { startStandingOrderScheduler, stopStandingOrderScheduler } from "./services/standingOrders.js";

/** Kubernetes waits 30s (terminationGracePeriodSeconds default) before killing; finish before that. */
const SHUTDOWN_DEADLINE_MS = 25_000;
/** Time for the load balancer to see the failed readiness probe before connections close. */
const DRAIN_DELAY_MS = 5_000;

const startServer = async (): Promise<void> => {
  await connectDatabase();
  await connectRedis();

  const app = createApp();
  const server = app.listen(env.port, () => {
    console.log(
      `[server] API listening on http://localhost:${env.port} (${env.nodeEnv})`
    );
  });
  if (process.env.DISABLE_SCHEDULER !== "true") startStandingOrderScheduler();

  let shuttingDown = false;
  const shutdown = async (signal: string): Promise<void> => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[server] Received ${signal}. Shutting down gracefully...`);
    // never hang: if requests or a standing-order run do not finish in time, exit anyway
    setTimeout(() => {
      console.error("[server] Shutdown took too long; exiting");
      process.exit(1);
    }, SHUTDOWN_DEADLINE_MS).unref();

    // 1. stop receiving traffic: readiness fails now, and the load balancer gets a moment to notice
    markShuttingDown();
    if (env.isProd) await new Promise((r) => setTimeout(r, DRAIN_DELAY_MS));
    // 2. stop accepting connections and let in-flight requests finish
    const closed = new Promise<void>((resolve) =>
      server.close((err) => {
        if (err) console.error("[server] Error closing HTTP server:", err);
        resolve();
      })
    );
    server.closeIdleConnections();
    // 3. let a standing-order run finish the order it is placing, so none is cut off half-way
    await Promise.all([closed, stopStandingOrderScheduler()]);
    await disconnectDatabase();
    await disconnectRedis();
    process.exit(0);
  };

  process.on("SIGINT", () => {
    void shutdown("SIGINT");
  });
  process.on("SIGTERM", () => {
    void shutdown("SIGTERM");
  });
};

startServer().catch((error) => {
  console.error("[server] Failed to start:", error);
  process.exit(1);
});
