import mongoose from "mongoose";
import { env } from "./env.js";

const READY_STATE_LABELS: Record<number, string> = {
  0: "disconnected",
  1: "connected",
  2: "connecting",
  3: "disconnecting",
};

export interface DatabaseStatus {
  state: string;
  connected: boolean;
  name: string | null;
  host: string | null;
}

export const getDatabaseStatus = (): DatabaseStatus => {
  const { readyState, name, host } = mongoose.connection;
  return {
    state: READY_STATE_LABELS[readyState] ?? "unknown",
    connected: readyState === 1,
    name: readyState === 1 ? name || null : null,
    host: readyState === 1 ? host || null : null,
  };
};

/**
 * Every aggregation (reports, dashboard, dues) gets a server-side time limit, so one heavy
 * report can never hold database time that order placing needs. Registered before any model
 * is compiled (this module loads first), so it applies to every schema.
 */
export const AGGREGATE_MAX_MS = 30_000;
mongoose.plugin((schema) => {
  schema.pre("aggregate", function () {
    if (this.options.maxTimeMS === undefined) this.option({ maxTimeMS: AGGREGATE_MAX_MS });
  });
});

export const connectDatabase = async (): Promise<boolean> => {
  try {
    const conn = await mongoose.connect(env.mongoUri, {
      serverSelectionTimeoutMS: 5000,
      // explicit pool and socket limits instead of driver defaults
      maxPoolSize: Number(process.env.MONGO_POOL_SIZE) || 50,
      minPoolSize: 2,
      socketTimeoutMS: 60_000,
      maxIdleTimeMS: 60_000,
    });
    console.log(
      `[db] MongoDB connected: ${conn.connection.host}/${conn.connection.name}`
    );
    return true;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (env.nodeEnv === "production") {
      console.error(`[db] MongoDB connection failed: ${message}`);
      throw error;
    }
    console.warn(
      `[db] MongoDB unavailable (${message}). API will continue running in development mode.`
    );
    return false;
  }
};

export const disconnectDatabase = async (): Promise<void> => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    console.log("[db] MongoDB disconnected");
  }
};
