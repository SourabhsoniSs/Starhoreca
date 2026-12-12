/**
 * Unit tests for the logic that handles money, dates and access. No database needed.
 * Run with: npm test
 */
import "../src/config/env.js"; // sets the India time zone, as the server does
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Types } from "mongoose";
import { financialYear } from "../src/models/Finance.js";
import { bannerInput, faqInput, sectionInput, testimonialInput } from "../src/routes/admin/content.js";
import { areaFor, canAccess, resolveAreas } from "../src/services/access.js";
import { amountInWords } from "../src/services/documents.js";
import { gstBreakup, unitPriceFor } from "../src/services/pricing.js";
import { nextRunAfter } from "../src/services/standingOrders.js";
import { hit, resetRateLimits } from "../src/middleware/rateLimit.js";
import { oneOf, safeUrl } from "../src/utils/http.js";

const product = (price: number, slabs: { minQty: number; price: number }[] = []) => ({
  _id: new Types.ObjectId(),
  price,
  slabs,
});
const noDeals = { discountPercent: 0, overrides: new Map<string, number>() };

describe("unitPriceFor", () => {
  it("uses the base price when nothing better applies", () => {
    assert.deepEqual(unitPriceFor(product(100), 1, noDeals), { unitPrice: 100, source: "base" });
  });

  it("uses the highest slab the quantity reaches", () => {
    const p = product(100, [{ minQty: 10, price: 95 }, { minQty: 50, price: 85 }]);
    assert.deepEqual(unitPriceFor(p, 9, noDeals), { unitPrice: 100, source: "base" });
    assert.deepEqual(unitPriceFor(p, 10, noDeals), { unitPrice: 95, source: "slab" });
    assert.deepEqual(unitPriceFor(p, 60, noDeals), { unitPrice: 85, source: "slab" });
  });

  it("picks the cheaper of slab and group discount", () => {
    const p = product(100, [{ minQty: 10, price: 95 }]);
    const tenPercent = { discountPercent: 10, overrides: new Map<string, number>() };
    assert.deepEqual(unitPriceFor(p, 10, tenPercent), { unitPrice: 90, source: "discount" });
  });

  it("a negotiated customer price always wins, even when higher", () => {
    const p = product(100, [{ minQty: 1, price: 80 }]);
    const ctx = { discountPercent: 50, overrides: new Map([[String(p._id), 92]]) };
    assert.deepEqual(unitPriceFor(p, 5, ctx), { unitPrice: 92, source: "customer" });
  });
});

describe("gstBreakup", () => {
  it("splits a GST-inclusive amount into CGST + SGST within the state", () => {
    assert.deepEqual(gstBreakup(118, 18, true, false), { taxableValue: 100, cgst: 9, sgst: 9, igst: 0, lineTotal: 118 });
  });

  it("charges IGST between states", () => {
    assert.deepEqual(gstBreakup(118, 18, true, true), { taxableValue: 100, cgst: 0, sgst: 0, igst: 18, lineTotal: 118 });
  });

  it("adds GST on top when prices exclude it", () => {
    assert.deepEqual(gstBreakup(100, 5, false, false), { taxableValue: 100, cgst: 2.5, sgst: 2.5, igst: 0, lineTotal: 105 });
  });

  it("handles zero-rated goods", () => {
    assert.deepEqual(gstBreakup(50, 0, true, false), { taxableValue: 50, cgst: 0, sgst: 0, igst: 0, lineTotal: 50 });
  });
});

describe("dates use India time whatever the server clock", () => {
  it("1 April 00:30 IST is already the new financial year", () => {
    // 2027-04-01 00:30 IST = 2027-03-31 19:00 UTC; a UTC server used to say 2026-27
    assert.equal(financialYear(new Date("2027-03-31T19:00:00Z")), "2027-28");
  });

  it("31 March 23:59 IST is still the old financial year", () => {
    assert.equal(financialYear(new Date("2027-03-31T18:29:00Z")), "2026-27");
  });
});

describe("nextRunAfter (standing orders)", () => {
  it("runs today at 05:00 IST when it is earlier than that", () => {
    // 04:00 IST on 10 Dec -> 05:00 IST on 10 Dec (= 23:30 UTC on 9 Dec)
    const next = nextRunAfter({ runTime: "05:00" }, new Date("2026-12-09T22:30:00Z"));
    assert.equal(next.toISOString(), "2026-12-09T23:30:00.000Z");
  });

  it("moves to tomorrow once today's run time has passed", () => {
    const next = nextRunAfter({ runTime: "05:00" }, new Date("2026-12-09T23:30:00Z"));
    assert.equal(next.toISOString(), "2026-12-10T23:30:00.000Z");
  });

  it("weekly orders only run on the chosen days", () => {
    // Thursday 10 Dec 2026 -> next Monday 14 Dec, 05:00 IST
    const next = nextRunAfter({ frequency: "weekly", daysOfWeek: [1], runTime: "05:00" }, new Date("2026-12-10T00:00:00Z"));
    assert.equal(next.toISOString(), "2026-12-13T23:30:00.000Z");
  });
});

describe("amountInWords (invoice)", () => {
  it("uses the Indian lakh/crore system", () => {
    assert.equal(amountInWords(123456), "One Lakh Twenty Three Thousand Four Hundred Fifty Six Rupees Only");
    assert.equal(amountInWords(10000000), "One Crore Rupees Only");
  });

  it("includes paise", () => {
    assert.equal(amountInWords(1.5), "One Rupees and Fifty Paise Only");
  });
});

describe("content edits only change the fields sent (regression)", () => {
  // "Hide" used to send { isActive: false } and come back with every other field reset to its default
  for (const [name, schema] of Object.entries({ bannerInput, testimonialInput, faqInput, sectionInput })) {
    it(`${name}.partial() keeps unsent fields untouched`, () => {
      assert.deepEqual(schema.partial().parse({ isActive: false }), { isActive: false });
    });
  }
});

describe("admin section access", () => {
  it("custom sections are honoured, not the role's defaults (regression)", () => {
    const areas = resolveAreas("custom", ["dashboard", "catalog"]);
    assert.equal(canAccess(areas, "catalog"), true);
    const managerWithoutCatalog = resolveAreas("manager", ["dashboard", "orders"]);
    assert.equal(canAccess(managerWithoutCatalog, "catalog"), false);
  });

  it("owners can open everything", () => {
    assert.equal(canAccess(resolveAreas("owner"), "team"), true);
  });
});

describe("rate limiter (memory mode, no Redis)", () => {
  it("allows up to the limit, then blocks with a retry time", async () => {
    resetRateLimits();
    for (let i = 0; i < 3; i++) assert.equal((await hit("rl:test:1.2.3.4", 3, 60)).limited, false);
    const blocked = await hit("rl:test:1.2.3.4", 3, 60);
    assert.equal(blocked.limited, true);
    assert.ok(blocked.retryAfter > 0 && blocked.retryAfter <= 60);
  });

  it("counts each key separately", async () => {
    resetRateLimits();
    for (let i = 0; i < 3; i++) await hit("rl:test:a", 3, 60);
    assert.equal((await hit("rl:test:b", 3, 60)).limited, false);
  });
});

describe("admin section check (areaFor)", () => {
  it("ignores letter case, so /SETTINGS is guarded like /settings", () => {
    assert.equal(areaFor("/SETTINGS"), "settings");
    assert.equal(areaFor("/Payments/abc"), "finance");
    assert.equal(areaFor("/orders/1/status"), "orders");
  });
  it("leaves only the open routes open and denies unknown ones", () => {
    assert.equal(areaFor("/access"), "open");
    assert.equal(areaFor("/Search"), "open");
    assert.equal(areaFor("/nonexistent"), "deny");
    assert.equal(areaFor("/"), "deny");
  });
});

describe("safe links", () => {
  it("accepts http(s) links, site paths and empty", () => {
    for (const v of ["https://x.com/a.png", "http://x.in", "/uploads/a.jpg", ""]) assert.equal(safeUrl.safeParse(v).success, true, v);
  });
  it("rejects script and protocol-relative links", () => {
    for (const v of ["javascript:alert(1)", "data:text/html,x", "//evil.com/x", "/\\evil.com", "JavaScript:x"]) {
      assert.equal(safeUrl.safeParse(v).success, false, v);
    }
  });
});

describe("list filters (oneOf)", () => {
  it("passes allowed values and rejects others with 400", () => {
    assert.equal(oneOf("paid", ["paid", "unpaid"], "status"), "paid");
    assert.equal(oneOf("", ["paid"], "status"), undefined);
    assert.equal(oneOf("open,closed", ["open", "closed"], "status", true), "open,closed");
    assert.throws(() => oneOf("weird", ["paid"], "status"), /Unknown status/);
  });
});

describe("gstBreakup always adds up", () => {
  it("taxable + taxes = line total to the paisa", () => {
    for (let i = 1; i < 5000; i++) {
      const amount = i * 0.37;
      for (const rate of [5, 12, 18, 28]) for (const inc of [true, false]) {
        const g = gstBreakup(amount, rate, inc, false);
        assert.equal(Math.round((g.taxableValue + g.cgst + g.sgst) * 100), Math.round(g.lineTotal * 100));
      }
    }
  });
});