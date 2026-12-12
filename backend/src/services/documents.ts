import type { OrderAttrs } from "../models/Order.js";
import type { SettingsAttrs } from "../models/Settings.js";
import { round2 } from "../utils/http.js";

type OrderLike = OrderAttrs & { _id: unknown; createdAt?: Date };

const esc = (v: unknown) =>
  String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

// one formatter each, made once: toLocaleString builds a new formatter on every call, which
// made up most of the time spent printing invoices and packing slips (~50x slower)
const INR_FORMAT = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const DATE_FORMAT = new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric" });

const inr = (n: number | null | undefined) => INR_FORMAT.format(n ?? 0);

const date = (d: Date | string | null | undefined) => (d ? DATE_FORMAT.format(new Date(d)) : "");

const ONES = [
  "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve",
  "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen",
];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
const twoDigits = (n: number): string =>
  n < 20 ? ONES[n]! : `${TENS[Math.floor(n / 10)]}${n % 10 ? " " + ONES[n % 10] : ""}`;
const threeDigits = (n: number): string =>
  n >= 100 ? `${ONES[Math.floor(n / 100)]} Hundred${n % 100 ? " " + twoDigits(n % 100) : ""}` : twoDigits(n);

/** 123456.5 -> "One Lakh Twenty Three Thousand Four Hundred Fifty Six Rupees and Fifty Paise Only" */
export const amountInWords = (amount: number) => {
  const rupees = Math.floor(amount);
  const paise = Math.round((amount - rupees) * 100);
  const parts: string[] = [];
  let n = rupees;
  const crore = Math.floor(n / 1e7);
  n %= 1e7;
  const lakh = Math.floor(n / 1e5);
  n %= 1e5;
  const thousand = Math.floor(n / 1e3);
  n %= 1e3;
  if (crore) parts.push(`${threeDigits(crore)} Crore`);
  if (lakh) parts.push(`${twoDigits(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigits(thousand)} Thousand`);
  if (n) parts.push(threeDigits(n));
  const words = parts.join(" ") || "Zero";
  return `${words} Rupees${paise ? ` and ${twoDigits(paise)} Paise` : ""} Only`;
};

const page = (title: string, body: string) => `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src * data: blob:; font-src * data:">
<title>${esc(title)}</title>
<style>
  *{box-sizing:border-box} body{font-family:Arial,Helvetica,sans-serif;color:#111;margin:24px;font-size:12px}
  h1{font-size:18px;margin:0} h2{font-size:14px;margin:0 0 6px} .muted{color:#555}
  table{width:100%;border-collapse:collapse;margin-top:10px} th,td{border:1px solid #bbb;padding:5px 6px;text-align:left;vertical-align:top}
  th{background:#f1f3f6;font-size:11px} td.r,th.r{text-align:right} .grid{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:12px}
  .box{border:1px solid #bbb;padding:8px} .head{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #0B1F3A;padding-bottom:8px}
  .tot td{font-weight:bold} .check{width:18px;height:18px;border:1px solid #333;display:inline-block}
  .sign{margin-top:40px;text-align:right} .pb{page-break-after:always}
  @media print{body{margin:8mm} .noprint{display:none}}
</style></head><body>
<div class="noprint" style="margin-bottom:12px"><button type="button" data-print>Print</button></div>
${body}
</body></html>`;

const sellerBlock = (s: SettingsAttrs) => `
  <h1>${esc(s.legalName || s.businessName)}</h1>
  <div class="muted">${esc(s.address)}</div>
  <div class="muted">${s.phone ? "Ph: " + esc(s.phone) : ""} ${s.email ? " | " + esc(s.email) : ""}</div>
  <div><b>GSTIN:</b> ${esc(s.gstin || "-")} &nbsp; <b>State:</b> ${esc(s.stateName)} (${esc(s.stateCode)})
  ${s.fssai ? ` &nbsp; <b>FSSAI:</b> ${esc(s.fssai)}` : ""}</div>`;

const addressBlock = (o: OrderLike) => {
  const a = o.shippingAddress ?? {};
  return `${esc(a.line1)}${a.line2 ? ", " + esc(a.line2) : ""}<br>${a.landmark ? esc(a.landmark) + "<br>" : ""}
    ${esc(a.city)}, ${esc(a.state)} - ${esc(a.pincode)}<br>Contact: ${esc(a.contactName)} ${esc(a.contactPhone)}`;
};

export const renderInvoice = (o: OrderLike, s: SettingsAttrs) => {
  const inter = o.interState;
  const rows = o.items
    .map(
      (i, idx) => `<tr>
      <td>${idx + 1}</td><td>${esc(i.name)}<div class="muted">${esc(i.sku)} · ${esc(i.packSize)}</div></td>
      <td>${esc(i.hsn)}</td><td class="r">${i.quantity}</td><td class="r">${inr(i.unitPrice)}</td>
      <td class="r">${inr(i.taxableValue)}</td><td class="r">${i.gstRate}%</td>
      ${inter ? `<td class="r">${inr(i.igst)}</td>` : `<td class="r">${inr(i.cgst)}</td><td class="r">${inr(i.sgst)}</td>`}
      <td class="r">${inr(i.lineTotal)}</td></tr>`
    )
    .join("");

  // HSN-wise summary (required on B2B tax invoices)
  const hsn = new Map<string, { taxable: number; cgst: number; sgst: number; igst: number; rate: number }>();
  for (const i of o.items) {
    const key = `${i.hsn || "-"}|${i.gstRate}`;
    const row = hsn.get(key) ?? { taxable: 0, cgst: 0, sgst: 0, igst: 0, rate: i.gstRate ?? 0 };
    row.taxable += i.taxableValue ?? 0;
    row.cgst += i.cgst ?? 0;
    row.sgst += i.sgst ?? 0;
    row.igst += i.igst ?? 0;
    hsn.set(key, row);
  }
  const hsnRows = [...hsn.entries()]
    .map(
      ([k, v]) => `<tr><td>${esc(k.split("|")[0])}</td><td class="r">${v.rate}%</td><td class="r">${inr(round2(v.taxable))}</td>
      ${inter ? `<td class="r">${inr(round2(v.igst))}</td>` : `<td class="r">${inr(round2(v.cgst))}</td><td class="r">${inr(round2(v.sgst))}</td>`}</tr>`
    )
    .join("");

  const c = o.customerSnapshot ?? {};
  const bank = s.bank;
  const taxCols = inter ? `<th class="r">IGST</th>` : `<th class="r">CGST</th><th class="r">SGST</th>`;
  const body = `
  <div class="head"><div>${sellerBlock(s)}</div>
    <div style="text-align:right"><h2>TAX INVOICE</h2>
      <div><b>Invoice No:</b> ${esc(o.invoice?.number)}</div><div><b>Date:</b> ${date(o.invoice?.date)}</div>
      <div><b>Order No:</b> ${esc(o.orderNumber)}</div><div><b>Place of supply:</b> ${esc(o.shippingAddress?.state)} (${esc(o.shippingAddress?.stateCode)})</div>
      <div><b>Payment:</b> ${esc(o.paymentMode?.toUpperCase())}${o.dueDate ? " · Due " + date(o.dueDate) : ""}</div>
    </div></div>
  <div class="grid">
    <div class="box"><b>Bill To</b><br>${esc(c.businessName || c.name)}<br>${esc(c.name)} · ${esc(c.phone)}<br><b>GSTIN:</b> ${esc(c.gstin || "Unregistered")}</div>
    <div class="box"><b>Ship To</b><br>${addressBlock(o)}</div>
  </div>
  <table><thead><tr><th>#</th><th>Item</th><th>HSN</th><th class="r">Qty</th><th class="r">Rate</th><th class="r">Taxable</th><th class="r">GST</th>${taxCols}<th class="r">Amount</th></tr></thead>
  <tbody>${rows}
  ${o.deliveryFee ? `<tr><td></td><td>Delivery charges</td><td>996813</td><td class="r">1</td><td class="r">${inr(o.deliveryFee)}</td><td colspan="${inter ? 3 : 4}"></td><td class="r">${inr(o.deliveryFee)}</td></tr>` : ""}
  </tbody></table>
  <div class="grid">
    <div>
      <table><thead><tr><th>HSN</th><th class="r">Rate</th><th class="r">Taxable</th>${taxCols}</tr></thead><tbody>${hsnRows}</tbody></table>
      <p><b>Amount in words:</b> ${amountInWords(o.grandTotal)}</p>
      ${bank?.accountNumber ? `<p><b>Bank:</b> ${esc(bank.bankName)} · A/c ${esc(bank.accountNumber)} · IFSC ${esc(bank.ifsc)}${bank.upiId ? " · UPI " + esc(bank.upiId) : ""}</p>` : ""}
    </div>
    <table>
      <tr><td>Taxable value</td><td class="r">${inr(o.taxableTotal)}</td></tr>
      ${inter ? `<tr><td>IGST</td><td class="r">${inr(o.igstTotal)}</td></tr>` : `<tr><td>CGST</td><td class="r">${inr(o.cgstTotal)}</td></tr><tr><td>SGST</td><td class="r">${inr(o.sgstTotal)}</td></tr>`}
      <tr><td>Round off</td><td class="r">${inr(o.roundOff)}</td></tr>
      <tr class="tot"><td>Grand total</td><td class="r">₹ ${inr(o.grandTotal)}</td></tr>
      <tr><td>Paid</td><td class="r">${inr(o.amountPaid)}</td></tr>
      <tr class="tot"><td>Balance due</td><td class="r">₹ ${inr(round2(o.grandTotal - (o.amountPaid ?? 0)))}</td></tr>
    </table>
  </div>
  <p class="muted">${esc(s.invoiceTerms)}</p>
  <div class="sign">For ${esc(s.legalName || s.businessName)}<br><br><br>Authorised Signatory</div>`;
  return page(`Invoice ${o.invoice?.number ?? o.orderNumber}`, body);
};

export const renderPackingSlip = (orders: OrderLike[], s: SettingsAttrs) =>
  page(
    "Packing slips",
    orders
      .map(
        (o, idx) => `<div class="${idx < orders.length - 1 ? "pb" : ""}">
    <div class="head"><div>${sellerBlock(s)}</div>
      <div style="text-align:right"><h2>PACKING SLIP</h2><div><b>Order:</b> ${esc(o.orderNumber)}</div>
      <div><b>Date:</b> ${date(o.createdAt)}</div><div><b>Slot:</b> ${esc(o.deliverySlot || "-")}</div></div></div>
    <div class="grid"><div class="box"><b>Deliver To</b><br>${esc(o.customerSnapshot?.businessName || o.customerSnapshot?.name)}<br>${addressBlock(o)}</div>
      <div class="box"><b>Payment</b><br>${esc(o.paymentMode?.toUpperCase())} · ${o.paymentMode === "cod" ? `Collect ₹ ${inr(round2(o.grandTotal - (o.amountPaid ?? 0)))}` : "No cash to collect"}
      ${o.notes ? `<br><b>Notes:</b> ${esc(o.notes)}` : ""}</div></div>
    <table><thead><tr><th>#</th><th>SKU</th><th>Item</th><th>Pack</th><th class="r">Qty</th><th>Packed</th></tr></thead><tbody>
    ${o.items.map((i, n) => `<tr><td>${n + 1}</td><td>${esc(i.sku)}</td><td>${esc(i.name)}</td><td>${esc(i.packSize)}</td><td class="r">${i.quantity}</td><td><span class="check"></span></td></tr>`).join("")}
    </tbody></table>
    <p>Total packs: <b>${o.items.reduce((n, i) => n + i.quantity, 0)}</b></p>
    <div class="grid" style="margin-top:30px"><div>Packed by: __________________</div><div>Received by: __________________</div></div>
  </div>`
      )
      .join("")
  );

/** One consolidated pick list across orders, grouped by bin location so pickers walk the warehouse once. */
export const renderPickingList = (orders: OrderLike[], s: SettingsAttrs) => {
  const lines = new Map<string, { sku: string; name: string; pack: string; bin: string; qty: number; orders: string[] }>();
  for (const o of orders) {
    for (const i of o.items) {
      const key = String(i.product);
      const row = lines.get(key) ?? {
        sku: i.sku ?? "",
        name: i.name ?? "",
        pack: i.packSize ?? "",
        bin: i.binLocation ?? "",
        qty: 0,
        orders: [],
      };
      row.qty += i.quantity;
      row.orders.push(`${o.orderNumber} (${i.quantity})`);
      lines.set(key, row);
    }
  }
  const sorted = [...lines.values()].sort((a, b) => (a.bin || "~").localeCompare(b.bin || "~") || a.name.localeCompare(b.name));
  return page(
    "Picking list",
    `<div class="head"><div>${sellerBlock(s)}</div><div style="text-align:right"><h2>PICKING LIST</h2>
      <div>${date(new Date())} · ${orders.length} order(s)</div></div></div>
    <table><thead><tr><th>Bin</th><th>SKU</th><th>Item</th><th>Pack</th><th class="r">Total qty</th><th>Orders</th><th>Picked</th></tr></thead><tbody>
    ${sorted.map((r) => `<tr><td>${esc(r.bin || "-")}</td><td>${esc(r.sku)}</td><td>${esc(r.name)}</td><td>${esc(r.pack)}</td><td class="r"><b>${r.qty}</b></td><td class="muted">${esc(r.orders.join(", "))}</td><td><span class="check"></span></td></tr>`).join("")}
    </tbody></table>
    <div class="grid" style="margin-top:30px"><div>Picked by: __________________</div><div>Checked by: __________________</div></div>`
  );
};
