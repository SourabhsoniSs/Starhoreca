/**
 * A fresh key for one submit attempt (sent as the Idempotency-Key header). Keep the same key
 * while retrying the same submit: if the first attempt reached the server, the server returns
 * that result instead of placing the order or recording the payment twice.
 */
export const newIdempotencyKey = (): string =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;