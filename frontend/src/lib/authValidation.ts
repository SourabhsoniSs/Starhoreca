export const PHONE_REGEX = /^[6-9]\d{9}$/;
export const GSTIN_REGEX = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
export const PINCODE_REGEX = /^\d{6}$/;
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function digitsOnly(value: string, max: number): string {
  return value.replace(/\D/g, "").slice(0, max);
}

export function normalizeGstin(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 15);
}

export function isValidPhone(phone: string): boolean {
  return PHONE_REGEX.test(phone.trim());
}

export function isValidOptionalEmail(email: string): boolean {
  const clean = email.trim();
  return !clean || EMAIL_REGEX.test(clean);
}

export function isValidOptionalGstin(gstin: string): boolean {
  const clean = gstin.trim().toUpperCase();
  return !clean || GSTIN_REGEX.test(clean);
}

export function isValidPincode(pin: string): boolean {
  return PINCODE_REGEX.test(pin.trim());
}

export interface PasswordAssessment {
  minLength: boolean;
  hasLetter: boolean;
  hasNumberOrSymbol: boolean;
  score: 0 | 1 | 2 | 3;
  label: string;
}

export function assessPassword(pw: string): PasswordAssessment {
  const minLength = pw.length >= 8;
  const hasLetter = /[a-zA-Z]/.test(pw);
  const hasNumberOrSymbol = /[\d\W_]/.test(pw);
  const score = (minLength ? 1 : 0) + (hasLetter ? 1 : 0) + (hasNumberOrSymbol ? 1 : 0) as 0 | 1 | 2 | 3;
  const label = !pw
    ? ""
    : !minLength
      ? "Too short (min 8 chars)"
      : score === 3
        ? "Strong password"
        : "Good — add a number or symbol for extra strength";
  return { minLength, hasLetter, hasNumberOrSymbol, score, label };
}

export function safeRedirectTarget(raw: string | null | undefined, fallback: string): string {
  if (!raw) return fallback;
  // Prevent open redirects; only allow relative in-app paths starting with single slash
  // (browsers treat "/\evil.com" like "//evil.com", so backslashes are refused too)
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) return fallback;
  try {
    const url = new URL(raw, window.location.origin);
    if (url.origin !== window.location.origin) return fallback;
    return url.pathname + url.search + url.hash;
  } catch {
    return fallback;
  }
}
