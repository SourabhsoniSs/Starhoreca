import { StandingOrder, type StandingOrderDoc } from "../models/StandingOrder.js";
import { AppError } from "../utils/AppError.js";
import { AccountBusyError, placeOrder } from "./orders.js";

const IST_OFFSET_MS = 330 * 60000; // India has no daylight saving, so a fixed offset is exact
const DAY_MS = 86400000;
/** A run more than this late (e.g. the server was down) is skipped instead of placed. */
const MAX_LATENESS_MS = 6 * 3600000;

type Schedule = { frequency?: string | null; daysOfWeek?: number[] | null; runTime?: string | null };

/** The first scheduled run strictly after `after`. */
export const nextRunAfter = (s: Schedule, after: Date = new Date()): Date => {
  const [hh, mm] = (s.runTime || "05:00").split(":").map(Number);
  const days = s.frequency === "weekly" && s.daysOfWeek?.length ? s.daysOfWeek : [0, 1, 2, 3, 4, 5, 6];
  // midnight of today's date in India, expressed as a UTC timestamp
  const istNow = new Date(after.getTime() + IST_OFFSET_MS);
  const istMidnight = Date.UTC(istNow.getUTCFullYear(), istNow.getUTCMonth(), istNow.getUTCDate()) - IST_OFFSET_MS;
  for (let i = 0; i <= 7; i++) {
    const run = new Date(istMidnight + i * DAY_MS + ((hh ?? 5) * 60 + (mm ?? 0)) * 60000);
    const weekday = new Date(run.getTime() + IST_OFFSET_MS).getUTCDay();
    if (run > after && days.includes(weekday)) return run;
  }
  throw new Error("Standing order has no valid run days");
};

/** Places one order from a standing order and records the outcome on it. Never throws. */
export const executeStandingOrder = async (so: StandingOrderDoc, idempotencyKey?: string) => {
  try {
    const order = await placeOrder(String(so.customer), {
      items: so.items.map((i) => ({ product: String(i.product), quantity: i.quantity })),
      addressId: so.addressId ?? undefined,
      paymentMode: so.paymentMode as "cod" | "credit" | "prepaid",
      deliverySlot: so.deliverySlot ?? undefined,
      notes: [`Standing order ${so.code}`, so.notes].filter(Boolean).join(" · "),
      idempotencyKey,
    });
    await StandingOrder.updateOne(
      { _id: so._id },
      { $set: { lastRunAt: new Date(), lastOrder: order?._id, lastOrderNumber: order?.orderNumber, lastError: "" }, $inc: { runs: 1 } }
    );
    return { ok: true as const, orderNumber: order?.orderNumber };
  } catch (e) {
    const message = e instanceof Error ? e.message : "Failed to place order";
    await StandingOrder.updateOne({ _id: so._id }, { $set: { lastRunAt: new Date(), lastError: message } });
    // the customer was placing another order at that exact moment: worth trying again shortly
    const status = e instanceof AppError ? e.statusCode : 500;
    return { ok: false as const, error: message, status, retry: e instanceof AccountBusyError };
  }
};

/** How soon a run that hit a busy account is tried again. */
const RETRY_MS = 60_000;

/** Runs every standing order that is due. Safe with several API instances: each run is claimed atomically. */
export const runDueStandingOrders = async () => {
  const now = new Date();
  const due = await StandingOrder.find({ isActive: true, nextRunAt: { $lte: now } }).limit(100);
  for (const so of due) {
    if (stopping) return; // shutting down: unclaimed runs stay due for the next instance
    const scheduledFor = so.nextRunAt!;
    const nextRun = nextRunAfter(so, now);
    const claimed = await StandingOrder.findOneAndUpdate(
      { _id: so._id, isActive: true, nextRunAt: scheduledFor },
      { $set: { nextRunAt: nextRun } }
    );
    if (!claimed) continue; // another instance took it
    if (now.getTime() - scheduledFor.getTime() > MAX_LATENESS_MS) {
      await StandingOrder.updateOne(
        { _id: so._id },
        { $set: { lastError: `Missed the run due ${scheduledFor.toISOString()} (server was offline); not placed late` } }
      );
      continue;
    }
    const result = await executeStandingOrder(so);
    if (!result.ok) {
      console.warn(`[standing-orders] ${so.code} failed: ${result.error}`);
      // retry a busy-account run soon (the lateness limit above still applies to it), as long
      // as nobody has rescheduled it meanwhile
      if (result.retry && Date.now() + RETRY_MS - scheduledFor.getTime() <= MAX_LATENESS_MS) {
        await StandingOrder.updateOne(
          { _id: so._id, nextRunAt: nextRun },
          { $set: { nextRunAt: scheduledFor, lastError: `${result.error} (will retry)` } }
        );
      }
    }
  }
};

let timer: NodeJS.Timeout | null = null;
let current: Promise<void> | null = null;
let stopping = false;

export const startStandingOrderScheduler = (everyMs = 60000) => {
  if (timer) return;
  stopping = false;
  const tick = () => {
    if (current || stopping) return;
    current = runDueStandingOrders()
      .catch((e) => console.error("[standing-orders] scheduler error", e))
      .finally(() => {
        current = null;
      });
  };
  timer = setInterval(tick, everyMs);
  timer.unref();
  tick();
};

/** Stops scheduling and waits for a run in progress to finish its current order. */
export const stopStandingOrderScheduler = async () => {
  stopping = true;
  if (timer) clearInterval(timer);
  timer = null;
  await current;
};
