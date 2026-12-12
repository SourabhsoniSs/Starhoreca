import { Redis } from "ioredis";
import { env } from "./env.js";

let client: Redis | null = null;

/**
 * Redis is optional. It powers response caching and makes rate limits and logouts
 * shared between API instances. Without it (REDIS_URL empty or Redis down) caching
 * is off and rate limits / logouts are kept in this process's memory instead,
 * which is correct for a single API instance.
 */
export const connectRedis = async (): Promise<void> => {
  if (!env.redisUrl) {
    console.warn("[redis] REDIS_URL not set - caching off; rate limits and logouts kept in memory (single instance only)");
    return;
  }
  client = new Redis(env.redisUrl, {
    lazyConnect: true,
    maxRetriesPerRequest: 2,
    // a slow or half-dead Redis must never hang API requests: fail fast and let the
    // memory fallbacks take over instead of queueing commands until TCP gives up
    commandTimeout: 500,
    enableOfflineQueue: false,
    connectTimeout: 5000,
    keepAlive: 10_000,
  });
  let lastError = "";
  client.on("error", (err: Error) => {
    // log each distinct error once instead of on every reconnect attempt
    if (err.message !== lastError) console.error(`[redis] ${err.message}`);
    lastError = err.message;
  });
  client.on("ready", () => {
    lastError = "";
    console.log("[redis] connected");
  });
  try {
    await client.connect();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (env.isProd) {
      // keep reconnecting in the background; memory fallbacks cover the gap
      console.warn(`[redis] unavailable (${message}); will keep retrying, using memory fallbacks meanwhile`);
      return;
    }
    console.warn(`[redis] unavailable (${message}); continuing without it`);
    // stop background reconnect attempts so the dev log stays readable
    client.disconnect();
    client = null;
  }
};

export const redis = (): Redis | null =>
  client && client.status === "ready" ? client : null;

export const getRedisStatus = () => ({
  configured: Boolean(env.redisUrl),
  connected: client?.status === "ready",
});

export const disconnectRedis = async (): Promise<void> => {
  if (client) {
    await client.quit().catch(() => undefined);
    client = null;
  }
};

/* ---------- small helpers (cache failures never fail a request) ---------- */

/*
 * Cache keys belong to a namespace: the part before the first ":" ("catalog", "dash").
 * Each namespace has a version number, and the version is part of the stored key. Clearing a
 * namespace just bumps its version (one INCR), so old entries are never read again and expire
 * by their TTL. This replaces scanning the whole keyspace on every write.
 */
const namespaceOf = (key: string) => key.split(":", 1)[0]!;

/*
 * Each namespace version is remembered in memory for up to a second, so a cache read costs one
 * Redis round trip instead of two. A bust on this instance takes effect at once; one on another
 * instance within a second.
 */
const VERSION_MEMO_MS = 1000;
const remoteVerMemo = new Map<string, { v: string; at: number }>();
/** Busts made on this instance; part of cacheVersion so in-process copies drop even without Redis. */
const localVer = new Map<string, number>();

const remoteVersion = async (r: Redis, ns: string) => {
  const m = remoteVerMemo.get(ns);
  if (m && Date.now() - m.at < VERSION_MEMO_MS) return m.v;
  const v = (await r.get(`ver:${ns}`)) ?? "0";
  remoteVerMemo.set(ns, { v, at: Date.now() });
  return v;
};

const versionedKey = async (r: Redis, key: string) => `${key}@v${await remoteVersion(r, namespaceOf(key))}`;

/**
 * The current version of a namespace, for copies kept in this process's memory: it changes
 * whenever the namespace is busted (on any instance, via Redis). Without Redis it also changes
 * every 30 seconds, so other instances' changes still show up within that time.
 */
export const cacheVersion = async (ns: string): Promise<string> => {
  const r = redis();
  let remote: string;
  try {
    remote = r ? await remoteVersion(r, ns) : `t${Math.floor(Date.now() / 30_000)}`;
  } catch {
    remote = `t${Math.floor(Date.now() / 30_000)}`;
  }
  return `${remote}.${localVer.get(ns) ?? 0}`;
};

export const cacheGet = async <T>(key: string): Promise<T | null> => {
  const r = redis();
  if (!r) return null;
  try {
    const raw = await r.get(await versionedKey(r, key));
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
};

export const cacheSet = async (key: string, value: unknown, ttlSeconds: number) => {
  const r = redis();
  if (!r) return;
  try {
    await r.set(await versionedKey(r, key), JSON.stringify(value), "EX", ttlSeconds);
  } catch {
    /* caching is best effort */
  }
};

/** Invalidate every cached entry of a namespace, e.g. cacheBust("catalog:"). O(1). */
export const cacheBust = async (prefix: string) => {
  const ns = namespaceOf(prefix);
  localVer.set(ns, (localVer.get(ns) ?? 0) + 1);
  remoteVerMemo.delete(ns);
  const r = redis();
  if (!r) return;
  try {
    const v = await r.incr(`ver:${ns}`);
    remoteVerMemo.set(ns, { v: String(v), at: Date.now() });
  } catch (err) {
    // the write that triggered this already succeeded; stale cache expires by TTL
    console.error(`[redis] cache bust "${prefix}" failed: ${(err as Error).message}`);
  }
};
