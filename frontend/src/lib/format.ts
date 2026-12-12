export const inr = (n: number | null | undefined, decimals = 0) =>
  `₹${(n ?? 0).toLocaleString("en-IN", { minimumFractionDigits: decimals, maximumFractionDigits: 2 })}`;

// Dates are shown in India time, as the business and the server count them, whatever time zone
// the staff member's computer is set to. Formatters are made once (creating one is slow).
const TZ = "Asia/Kolkata";
const DATE_FMT = new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: TZ });
const DATETIME_FMT = new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: TZ });
const DATETIME_YEAR_FMT = new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: TZ });
const YEAR_FMT = new Intl.DateTimeFormat("en-IN", { year: "numeric", timeZone: TZ });

export const date = (d?: string | Date | null) => (d ? DATE_FMT.format(new Date(d)) : "—");

/** Date and time; the year is added when it is not the current year (so last December is not mistaken for this one). */
export const dateTime = (d?: string | Date | null) => {
  if (!d) return "—";
  const when = new Date(d);
  return YEAR_FMT.format(when) === YEAR_FMT.format(new Date()) ? DATETIME_FMT.format(when) : DATETIME_YEAR_FMT.format(when);
};

export const STATUS_LABEL: Record<string, string> = {
  placed: "New",
  confirmed: "Confirmed",
  processing: "Picking",
  packed: "Packed",
  picked: "Picked up",
  dispatched: "Dispatched",
  out_for_delivery: "Out for delivery",
  delivered: "Delivered",
  cancelled: "Cancelled",
  unpaid: "Unpaid",
  partial: "Part paid",
  paid: "Paid",
  pending: "Pending",
  verified: "Verified",
  rejected: "Rejected",
  suspended: "Suspended",
  confirmed_payment: "Confirmed",
  open: "Open",
  in_progress: "In progress",
  resolved: "Resolved",
  closed: "Closed",
  requested: "Requested",
  approved: "Approved",
  completed: "Completed",
  cod: "Cash on delivery",
  credit: "Credit",
  prepaid: "Prepaid (UPI/Bank)",
  bank_transfer: "Bank transfer",
  credit_note: "Credit note",
  void: "Voided",
};

export const label = (s?: string | null) => (s ? STATUS_LABEL[s] ?? s.replace(/_/g, " ") : "—");

/** Tone used by status badges. */
export const toneFor = (s?: string): "gray" | "blue" | "amber" | "green" | "red" | "violet" => {
  switch (s) {
    case "delivered":
    case "paid":
    case "verified":
    case "completed":
    case "resolved":
    case "confirmed":
      return "green";
    case "cancelled":
    case "rejected":
    case "suspended":
    case "unpaid":
    case "void":
      return "red";
    case "placed":
    case "pending":
    case "requested":
    case "open":
    case "partial":
      return "amber";
    case "out_for_delivery":
    case "dispatched":
    case "picked":
      return "violet";
    case "processing":
    case "packed":
    case "approved":
    case "in_progress":
      return "blue";
    default:
      return "gray";
  }
};

export const partnerInitials = (partnerName?: string, brandName?: string, explicit?: string) => {
  if (explicit?.trim()) return explicit.trim();
  const base = (partnerName ?? "").replace(/^Chef\s+/i, "").trim() || (brandName ?? "");
  return (
    base
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? "")
      .join("") || "SH"
  );
};

/** Download rows as a CSV file (for report exports). */
export const downloadCsv = (filename: string, rows: Record<string, unknown>[]) => {
  if (!rows.length) return;
  const headers = Object.keys(rows[0]!);
  const cell = (v: unknown) => {
    let s = v === null || v === undefined ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
    // text starting with = + - @ (or a tab / carriage return) would run as a formula in Excel;
    // customer-typed names could abuse that, so such text gets a leading apostrophe. Plain
    // numbers (including negatives like -250) are left as numbers.
    if (typeof v !== "number" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [headers.map(cell).join(","), ...rows.map((r) => headers.map((h) => cell(r[h])).join(","))].join("\r\n");
  // the BOM makes Excel read the file as UTF-8, so ₹ and Hindi names show correctly
  const url = URL.createObjectURL(new Blob([String.fromCharCode(0xfeff), csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // some browsers start the download after click() returns: release the file a little later
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
};
