import { createRequire } from "node:module";
import { Worker } from "node:worker_threads";
import bcrypt from "bcryptjs";

/*
 * Password hashing and checking run in a small pool of worker threads. bcryptjs is pure
 * JavaScript: on the main thread each hash or check blocks the whole server for ~90 ms, so a
 * burst of morning logins stalled every other request. Same library and same hashes as before,
 * so existing passwords keep working unchanged.
 */

const COST = 10;
const POOL_SIZE = 2;
const require = createRequire(import.meta.url);

const WORKER_SOURCE = `
const { parentPort, workerData } = require("node:worker_threads");
const bcrypt = require(workerData.bcryptPath);
parentPort.on("message", ({ id, op, a, b }) => {
  try {
    const result = op === "hash" ? bcrypt.hashSync(a, b) : bcrypt.compareSync(a, b);
    parentPort.postMessage({ id, result });
  } catch (e) {
    parentPort.postMessage({ id, error: String((e && e.message) || e) });
  }
});
`;

type Job = { resolve: (v: unknown) => void; reject: (e: Error) => void };
type Slot = { worker: Worker; jobs: Map<number, Job> };

let pool: Slot[] | null = null;
let poolBroken = false;
let nextId = 0;
let turn = 0;

const startWorker = (): Slot => {
  const worker = new Worker(WORKER_SOURCE, {
    eval: true,
    workerData: { bcryptPath: require.resolve("bcryptjs") },
    execArgv: [], // plain JavaScript; no TypeScript loader needed in the worker
  });
  const slot: Slot = { worker, jobs: new Map() };
  worker.on("message", ({ id, result, error }: { id: number; result?: unknown; error?: string }) => {
    const job = slot.jobs.get(id);
    if (!job) return;
    slot.jobs.delete(id);
    if (error) job.reject(new Error(error));
    else job.resolve(result);
  });
  const fail = (err: Error) => {
    for (const job of slot.jobs.values()) job.reject(err);
    slot.jobs.clear();
    // replace the dead worker so later requests keep working
    if (pool) pool[pool.indexOf(slot)] = startWorker();
  };
  worker.on("error", fail);
  worker.on("exit", (code) => {
    if (code !== 0) fail(new Error(`password worker stopped (code ${code})`));
  });
  worker.unref(); // never keeps the process alive on shutdown
  return slot;
};

const run = <T>(op: "hash" | "compare", a: string, b: string | number): Promise<T> => {
  if (!poolBroken && !pool) {
    try {
      pool = Array.from({ length: POOL_SIZE }, startWorker);
    } catch (e) {
      poolBroken = true;
      console.error(`[passwords] worker threads unavailable, hashing on the main thread: ${(e as Error).message}`);
    }
  }
  if (!pool) {
    return (op === "hash" ? bcrypt.hash(a, b as number) : bcrypt.compare(a, b as string)) as Promise<T>;
  }
  const slot = pool[turn++ % pool.length]!;
  const id = nextId++;
  return new Promise<T>((resolve, reject) => {
    slot.jobs.set(id, { resolve: resolve as (v: unknown) => void, reject });
    slot.worker.postMessage({ id, op, a, b });
  });
};

export const hashPassword = (password: string) => run<string>("hash", password, COST);

export const verifyPassword = (password: string, hash: string) => run<boolean>("compare", password, hash);
