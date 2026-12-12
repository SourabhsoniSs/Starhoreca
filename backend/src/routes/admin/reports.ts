import { Router } from "express";
import { z } from "zod";
import { cacheGet, cacheSet } from "../../config/redis.js";
import { Product } from "../../models/Catalog.js";
import { Payment } from "../../models/Finance.js";
import { Order, ORDER_STATUSES } from "../../models/Order.js";
import { getSettings, Settings } from "../../models/Settings.js";
import { ReturnRequest, Ticket } from "../../models/Support.js";
import { User, type Area } from "../../models/User.js";
import { outstandingByCustomer } from "../../services/payments.js";
import { AppError } from "../../utils/AppError.js";
import { dayEnd, dayStart, parse, round2, safeUrl, str } from "../../utils/http.js";

const router = Router();
const SALE = { status: { $ne: "cancelled" } };

const startOf = (d: Date) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
};

/** Longest period one report may cover; a longer one would hold database time other work needs. */
const MAX_REPORT_DAYS = 366;

const range = (q: Record<string, unknown>) => {
  const to = str(q.to) ? dayEnd(str(q.to)!) : new Date();
  const from = str(q.from) ? dayStart(str(q.from)!) : new Date(startOf(new Date()).getTime() - 29 * 86400000);
  if (from > to) throw new AppError("The start date is after the end date", 400);
  if (to.getTime() - from.getTime() > MAX_REPORT_DAYS * 86400000) {
    throw new AppError(`A report can cover at most ${MAX_REPORT_DAYS} days. Choose a shorter period.`, 400);
  }
  return { from, to };
};

/** Credit notes issued for completed returns carry the return number ("RET/..."); cancellation credits do not. */
const RETURN_CREDIT = { mode: "credit_note", status: "confirmed", reference: /^RET\// };

/* ---------------- dashboard ---------------- */

type DashboardBody = Record<string, unknown>;

/** Which dashboard figures each section unlocks; a staff member only receives the ones their sections allow. */
const DASHBOARD_FIELDS: [field: string, areas: Area[]][] = [
  ["today", ["reports", "finance"]],
  ["month", ["reports", "finance"]],
  ["series", ["reports", "finance"]],
  ["receivable", ["finance"]],
  ["overdue", ["finance"]],
  ["pendingCash", ["finance"]],
  ["customers", ["customers"]],
  ["ordersByStatus", ["orders"]],
  ["recentOrders", ["orders"]],
  ["lowStock", ["inventory"]],
  ["openTickets", ["support"]],
  ["openReturns", ["support"]],
];

const forAreas = (body: DashboardBody, areas: readonly Area[]): DashboardBody => {
  const out: DashboardBody = { success: true };
  for (const [field, need] of DASHBOARD_FIELDS) {
    if (need.some((a) => areas.includes(a))) out[field] = body[field];
  }
  return out;
};

// one dashboard computation at a time per API instance: when the cache is empty, every admin
// tab that asks at that moment waits for the same result instead of each re-running ~12 queries
let dashboardInFlight: Promise<DashboardBody> | null = null;

router.get("/dashboard", async (req, res) => {
  const areas = req.adminAreas ?? [];
  const cached = await cacheGet<DashboardBody>("dash:main");
  if (cached) return void res.json(forAreas(cached, areas));
  dashboardInFlight ??= buildDashboard().finally(() => {
    dashboardInFlight = null;
  });
  res.json(forAreas(await dashboardInFlight, areas));
});

/** Count of orders per status, one indexed count per status instead of grouping every order. */
const countByStatus = async () => {
  const statuses = ORDER_STATUSES;
  const counts = await Promise.all(statuses.map((s) => Order.countDocuments({ status: s })));
  return statuses.map((s, i) => ({ _id: s, n: counts[i]! })).filter((r) => r.n > 0);
};

const buildDashboard = async (): Promise<DashboardBody> => {
  const today = startOf(new Date());
  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
  const last30 = new Date(today.getTime() - 29 * 86400000);
  // the earliest date any sales figure needs (month start can be before or after the 30-day window)
  const salesFrom = monthStart < last30 ? monthStart : last30;

  const [todayAgg, monthAgg, statusCounts, customers, daily, lowStock, recent, pendingCash, openTickets, openReturns, dues, credits] =
    await Promise.all([
      Order.aggregate([
        { $match: { ...SALE, createdAt: { $gte: today } } },
        { $group: { _id: null, revenue: { $sum: "$grandTotal" }, orders: { $sum: 1 } } },
      ]),
      Order.aggregate([
        { $match: { ...SALE, createdAt: { $gte: monthStart } } },
        { $group: { _id: null, revenue: { $sum: "$grandTotal" }, orders: { $sum: 1 }, customers: { $addToSet: "$customer" } } },
      ]),
      countByStatus(),
      User.aggregate<{ _id: string; n: number }>([
        { $match: { role: "customer" } },
        { $group: { _id: "$verification.status", n: { $sum: 1 } } },
      ]),
      Order.aggregate<{ _id: string; revenue: number; orders: number }>([
        { $match: { ...SALE, createdAt: { $gte: last30 } } },
        {
          $group: {
            _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: "Asia/Kolkata" } },
            revenue: { $sum: "$grandTotal" },
            orders: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      Product.find({ isActive: true, trackInventory: true, $expr: { $lte: ["$stock", "$lowStockThreshold"] } })
        .select("name sku stock lowStockThreshold")
        .sort({ stock: 1 })
        .limit(8)
        .lean(),
      Order.find().select("orderNumber customerSnapshot grandTotal status paymentMode createdAt").sort({ createdAt: -1 }).limit(8).lean(),
      Payment.aggregate([{ $match: { status: "pending" } }, { $group: { _id: null, total: { $sum: "$amount" }, n: { $sum: 1 } } }]),
      Ticket.countDocuments({ status: { $in: ["open", "in_progress"] } }),
      ReturnRequest.countDocuments({ status: { $in: ["requested", "approved"] } }),
      outstandingByCustomer(),
      // credit notes for completed returns (reference = return number "RET/...") are deducted from sales on the
      // day issued. Credit notes for cancelled orders are left out: cancelled orders are already excluded from sales.
      Payment.aggregate<{ _id: string; amount: number }>([
        { $match: { ...RETURN_CREDIT, createdAt: { $gte: salesFrom } } },
        {
          $group: {
            _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: "Asia/Kolkata" } },
            amount: { $sum: "$amount" },
          },
        },
      ]),
    ]);

  const dayKey = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const creditMap = new Map(credits.map((c) => [c._id, c.amount]));
  const creditsSince = (from: Date) => {
    const key = dayKey(from);
    return credits.reduce((s, c) => (c._id >= key ? s + c.amount : s), 0);
  };

  // fill missing days so the chart has a continuous axis
  const dailyMap = new Map(daily.map((d) => [d._id, d]));
  const series = Array.from({ length: 30 }, (_, i) => {
    const key = dayKey(new Date(last30.getTime() + i * 86400000));
    const row = dailyMap.get(key);
    const returns = creditMap.get(key) ?? 0;
    return { date: key, revenue: round2((row?.revenue ?? 0) - returns), returns: round2(returns), orders: row?.orders ?? 0 };
  });

  let receivable = 0;
  let overdue = 0;
  for (const d of dues.values()) {
    receivable += d.net;
    overdue += d.overdue;
  }
  const customerCounts = Object.fromEntries(customers.map((c) => [c._id ?? "pending", c.n]));
  const todayReturns = creditsSince(today);
  const monthReturns = creditsSince(monthStart);
  const body: DashboardBody = {
    success: true,
    today: {
      revenue: round2((todayAgg[0]?.revenue ?? 0) - todayReturns),
      returns: round2(todayReturns),
      orders: todayAgg[0]?.orders ?? 0,
    },
    month: {
      revenue: round2((monthAgg[0]?.revenue ?? 0) - monthReturns),
      returns: round2(monthReturns),
      orders: monthAgg[0]?.orders ?? 0,
      activeCustomers: monthAgg[0]?.customers?.length ?? 0,
    },
    customers: {
      total: customers.reduce((s, c) => s + c.n, 0),
      pendingVerification: customerCounts.pending ?? 0,
      verified: customerCounts.verified ?? 0,
    },
    ordersByStatus: Object.fromEntries(statusCounts.map((s) => [s._id, s.n])),
    series,
    lowStock,
    recentOrders: recent,
    receivable: round2(receivable),
    overdue: round2(overdue),
    pendingCash: { total: round2(pendingCash[0]?.total ?? 0), count: pendingCash[0]?.n ?? 0 },
    openTickets,
    openReturns,
  };
  await cacheSet("dash:main", body, 60);
  return body;
};

/* ---------------- reports ---------------- */

router.get("/reports/sales", async (req, res) => {
  const { from, to } = range(req.query as Record<string, unknown>);
  const fmt = req.query.groupBy === "month" ? "%Y-%m" : "%Y-%m-%d";
  const period = { $dateToString: { format: fmt, date: "$createdAt", timezone: "Asia/Kolkata" } };
  const inRange = { createdAt: { $gte: from, $lte: to } };
  const [sales, returns, received] = await Promise.all([
    Order.aggregate<{ _id: string; orders: number; revenue: number; taxable: number; gst: number }>([
      { $match: { ...SALE, ...inRange } },
      {
        $group: {
          _id: period,
          orders: { $sum: 1 },
          revenue: { $sum: "$grandTotal" },
          taxable: { $sum: "$taxableTotal" },
          gst: { $sum: { $add: ["$cgstTotal", "$sgstTotal", "$igstTotal"] } },
        },
      },
    ]),
    // returns are deducted in the period the credit note was issued
    Payment.aggregate<{ _id: string; amount: number }>([
      { $match: { ...RETURN_CREDIT, ...inRange } },
      { $group: { _id: period, amount: { $sum: "$amount" } } },
    ]),
    // real money received in the period (credit notes are not money)
    Payment.aggregate<{ _id: string; amount: number }>([
      { $match: { status: "confirmed", mode: { $ne: "credit_note" }, ...inRange } },
      { $group: { _id: period, amount: { $sum: "$amount" } } },
    ]),
  ]);
  const byPeriod = new Map<string, { _id: string; orders: number; revenue: number; taxable: number; gst: number; returns: number; net: number; collected: number }>();
  const row = (id: string) => {
    let r = byPeriod.get(id);
    if (!r) byPeriod.set(id, (r = { _id: id, orders: 0, revenue: 0, taxable: 0, gst: 0, returns: 0, net: 0, collected: 0 }));
    return r;
  };
  for (const s of sales) Object.assign(row(s._id), { orders: s.orders, revenue: round2(s.revenue), taxable: round2(s.taxable), gst: round2(s.gst) });
  for (const r of returns) row(r._id).returns = round2(r.amount);
  for (const p of received) row(p._id).collected = round2(p.amount);
  const rows = [...byPeriod.values()].sort((a, b) => a._id.localeCompare(b._id));
  for (const r of rows) r.net = round2(r.revenue - r.returns);
  res.json({ success: true, from, to, rows });
});

router.get("/reports/products", async (req, res) => {
  const { from, to } = range(req.query as Record<string, unknown>);
  const rows = await Order.aggregate([
    { $match: { ...SALE, createdAt: { $gte: from, $lte: to } } },
    { $unwind: "$items" },
    {
      $group: {
        _id: "$items.product",
        name: { $first: "$items.name" },
        sku: { $first: "$items.sku" },
        quantity: { $sum: "$items.quantity" },
        revenue: { $sum: "$items.lineTotal" },
        orders: { $sum: 1 },
      },
    },
    { $sort: { revenue: -1 } },
    { $limit: 100 },
  ]);
  res.json({ success: true, from, to, rows });
});

router.get("/reports/categories", async (req, res) => {
  const { from, to } = range(req.query as Record<string, unknown>);
  const rows = await Order.aggregate([
    { $match: { ...SALE, createdAt: { $gte: from, $lte: to } } },
    { $unwind: "$items" },
    // add up per product first (at most a few thousand groups), then look each product up once,
    // instead of one lookup per order line
    { $group: { _id: "$items.product", quantity: { $sum: "$items.quantity" }, revenue: { $sum: "$items.lineTotal" } } },
    { $lookup: { from: "products", localField: "_id", foreignField: "_id", as: "p", pipeline: [{ $project: { category: 1 } }] } },
    { $unwind: "$p" },
    { $group: { _id: "$p.category", quantity: { $sum: "$quantity" }, revenue: { $sum: "$revenue" } } },
    { $lookup: { from: "categories", localField: "_id", foreignField: "_id", as: "c", pipeline: [{ $project: { name: 1 } }] } },
    { $unwind: "$c" },
    { $project: { _id: 1, name: "$c.name", quantity: 1, revenue: 1 } },
    { $sort: { revenue: -1 } },
  ]);
  res.json({ success: true, from, to, rows });
});

router.get("/reports/customers", async (req, res) => {
  const { from, to } = range(req.query as Record<string, unknown>);
  const rows = await Order.aggregate([
    { $match: { ...SALE, createdAt: { $gte: from, $lte: to } } },
    {
      $group: {
        _id: "$customer",
        name: { $first: "$customerSnapshot.name" },
        business: { $first: "$customerSnapshot.businessName" },
        orders: { $sum: 1 },
        revenue: { $sum: "$grandTotal" },
        lastOrder: { $max: "$createdAt" },
      },
    },
    { $sort: { revenue: -1 } },
    { $limit: 100 },
  ]);
  res.json({ success: true, from, to, rows });
});

/** GST summary (GSTR-1 style) by tax rate, plus B2B vs B2C split, invoiced orders only. */
router.get("/reports/gst", async (req, res) => {
  const { from, to } = range(req.query as Record<string, unknown>);
  const match = { ...SALE, "invoice.date": { $gte: from, $lte: to } };
  const [byRate, byType] = await Promise.all([
    Order.aggregate([
      { $match: match },
      { $unwind: "$items" },
      {
        $group: {
          _id: "$items.gstRate",
          taxable: { $sum: "$items.taxableValue" },
          cgst: { $sum: "$items.cgst" },
          sgst: { $sum: "$items.sgst" },
          igst: { $sum: "$items.igst" },
          total: { $sum: "$items.lineTotal" },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    Order.aggregate([
      { $match: match },
      {
        $group: {
          _id: { $cond: [{ $gt: [{ $strLenCP: { $ifNull: ["$customerSnapshot.gstin", ""] } }, 0] }, "B2B", "B2C"] },
          invoices: { $sum: 1 },
          taxable: { $sum: "$taxableTotal" },
          tax: { $sum: { $add: ["$cgstTotal", "$sgstTotal", "$igstTotal"] } },
          total: { $sum: "$grandTotal" },
        },
      },
    ]),
  ]);
  res.json({ success: true, from, to, byRate, byType, creditNotes: await returnCreditTax(from, to) });
});

/**
 * GST inside credit notes for returns completed in the period, split by tax rate.
 * Each returned line takes its share of the original invoice line (qty returned / qty sold);
 * if the admin credited a different amount than the goods' value, the tax is scaled to match.
 */
const returnCreditTax = async (from: Date, to: Date) => {
  const returns = await ReturnRequest.find({
    status: "completed",
    amount: { $gt: 0 },
    $or: [{ completedAt: { $gte: from, $lte: to } }, { completedAt: null, updatedAt: { $gte: from, $lte: to } }],
  }).lean();
  const orders = await Order.find({ _id: { $in: returns.map((r) => r.order) } }).select("items").lean();
  const orderById = new Map(orders.map((o) => [String(o._id), o]));
  const byRate = new Map<number, { _id: number; taxable: number; cgst: number; sgst: number; igst: number; total: number }>();
  for (const ret of returns) {
    const order = orderById.get(String(ret.order));
    if (!order) continue;
    const lines = ret.items
      .map((l) => {
        const item = order.items.find((i) => String(i._id) === String(l.orderItem));
        if (!item || !item.quantity) return null;
        const share = (l.quantity ?? 0) / item.quantity;
        return {
          rate: item.gstRate ?? 0,
          taxable: (item.taxableValue ?? 0) * share,
          cgst: (item.cgst ?? 0) * share,
          sgst: (item.sgst ?? 0) * share,
          igst: (item.igst ?? 0) * share,
          total: (item.lineTotal ?? 0) * share,
        };
      })
      .filter((l): l is NonNullable<typeof l> => l !== null);
    const goods = lines.reduce((s, l) => s + l.total, 0);
    if (goods <= 0) continue;
    const scale = (ret.amount ?? 0) / goods;
    for (const l of lines) {
      const r = byRate.get(l.rate) ?? { _id: l.rate, taxable: 0, cgst: 0, sgst: 0, igst: 0, total: 0 };
      r.taxable += l.taxable * scale;
      r.cgst += l.cgst * scale;
      r.sgst += l.sgst * scale;
      r.igst += l.igst * scale;
      r.total += l.total * scale;
      byRate.set(l.rate, r);
    }
  }
  const rows = [...byRate.values()]
    .sort((a, b) => a._id - b._id)
    .map((r) => ({ _id: r._id, taxable: round2(r.taxable), cgst: round2(r.cgst), sgst: round2(r.sgst), igst: round2(r.igst), total: round2(r.total) }));
  return { count: returns.length, byRate: rows };
};

router.get("/reports/inventory", async (_req, res) => {
  const [summary, products] = await Promise.all([
    Product.aggregate([
      { $match: { isActive: true, trackInventory: true } },
      {
        $group: {
          _id: null,
          skus: { $sum: 1 },
          units: { $sum: "$stock" },
          value: { $sum: { $multiply: [{ $max: ["$stock", 0] }, "$price"] } },
          costValue: { $sum: { $multiply: [{ $max: ["$stock", 0] }, { $ifNull: ["$costPrice", 0] }] } },
          uncosted: { $sum: { $cond: [{ $and: [{ $gt: ["$stock", 0] }, { $lte: [{ $ifNull: ["$costPrice", 0] }, 0] }] }, 1, 0] } },
          outOfStock: { $sum: { $cond: [{ $lte: ["$stock", 0] }, 1, 0] } },
          low: { $sum: { $cond: [{ $lte: ["$stock", "$lowStockThreshold"] }, 1, 0] } },
        },
      },
    ]),
    Product.find({ isActive: true, trackInventory: true })
      .select("name sku stock lowStockThreshold price binLocation +costPrice")
      .sort({ stock: 1 })
      .limit(500)
      .lean(),
  ]);
  res.json({ success: true, summary: summary[0] ?? null, rows: products });
});

/**
 * Gross margin = taxable sales value - purchase cost of the goods sold (both excl. GST).
 * Cost comes from the snapshot taken when the order was placed; older orders fall back to
 * the product's current cost. Lines with no cost at all are reported as "uncosted".
 */
router.get("/reports/margin", async (req, res) => {
  const { from, to } = range(req.query as Record<string, unknown>);
  const by = req.query.by === "customer" ? "customer" : req.query.by === "category" ? "category" : "product";
  // Lines are first added up per product (per customer + product for the customer view) using
  // the cost snapshot taken at sale; only then is each product looked up once for the fallback
  // cost of lines without a snapshot. Same result as costing line by line, without a database
  // lookup for every order line.
  const finalGroup =
    by === "customer"
      ? { _id: "$_id.c", name: { $first: "$cname" } }
      : by === "category"
        ? { _id: "$p.category", name: { $first: "$c.name" } }
        : { _id: "$_id.p", name: { $first: "$pname" }, sku: { $first: "$sku" } };
  const hasSnap = { $gt: ["$snapCost", 0] };
  const rows = await Order.aggregate([
    { $match: { ...SALE, createdAt: { $gte: from, $lte: to } } },
    { $unwind: "$items" },
    {
      $addFields: {
        snapCost: {
          $ifNull: [
            { $first: { $map: { input: { $filter: { input: { $ifNull: ["$itemCosts", []] }, cond: { $eq: ["$$this.product", "$items.product"] } } }, in: "$$this.unitCost" } } },
            0,
          ],
        },
      },
    },
    {
      $group: {
        _id: by === "customer" ? { c: "$customer", p: "$items.product" } : { p: "$items.product" },
        cname: { $first: { $ifNull: ["$customerSnapshot.businessName", "$customerSnapshot.name"] } },
        pname: { $first: "$items.name" },
        sku: { $first: "$items.sku" },
        quantity: { $sum: "$items.quantity" },
        sales: { $sum: "$items.taxableValue" },
        snapSales: { $sum: { $cond: [hasSnap, "$items.taxableValue", 0] } },
        snapCostTotal: { $sum: { $multiply: ["$snapCost", "$items.quantity"] } },
        restQty: { $sum: { $cond: [hasSnap, 0, "$items.quantity"] } },
        restSales: { $sum: { $cond: [hasSnap, 0, "$items.taxableValue"] } },
      },
    },
    { $lookup: { from: "products", localField: "_id.p", foreignField: "_id", as: "p", pipeline: [{ $project: { costPrice: 1, category: 1 } }] } },
    { $unwind: { path: "$p", preserveNullAndEmptyArrays: true } },
    { $addFields: { fallback: { $ifNull: ["$p.costPrice", 0] } } },
    {
      $addFields: {
        costedSales: { $add: ["$snapSales", { $cond: [{ $gt: ["$fallback", 0] }, "$restSales", 0] }] },
        cost: { $add: ["$snapCostTotal", { $multiply: ["$fallback", "$restQty"] }] },
        uncostedQty: { $cond: [{ $gt: ["$fallback", 0] }, 0, "$restQty"] },
      },
    },
    ...(by === "category"
      ? [
          { $lookup: { from: "categories", localField: "p.category", foreignField: "_id", as: "c", pipeline: [{ $project: { name: 1 } }] } },
          { $unwind: { path: "$c", preserveNullAndEmptyArrays: true } },
        ]
      : []),
    {
      $group: {
        ...finalGroup,
        quantity: { $sum: "$quantity" },
        sales: { $sum: "$sales" },
        costedSales: { $sum: "$costedSales" },
        cost: { $sum: "$cost" },
        uncostedQty: { $sum: "$uncostedQty" },
      },
    },
    {
      $addFields: {
        margin: { $subtract: ["$costedSales", "$cost"] },
        marginPct: { $cond: [{ $gt: ["$costedSales", 0] }, { $multiply: [{ $divide: [{ $subtract: ["$costedSales", "$cost"] }, "$costedSales"] }, 100] }, null] },
      },
    },
    { $sort: { margin: -1 } },
    { $limit: 500 },
  ]);
  const t = rows.reduce(
    (a, r) => ({ sales: a.sales + r.sales, costedSales: a.costedSales + r.costedSales, cost: a.cost + r.cost, uncostedQty: a.uncostedQty + r.uncostedQty }),
    { sales: 0, costedSales: 0, cost: 0, uncostedQty: 0 }
  );
  const summary = {
    sales: round2(t.sales),
    cost: round2(t.cost),
    margin: round2(t.costedSales - t.cost),
    marginPct: t.costedSales > 0 ? round2(((t.costedSales - t.cost) / t.costedSales) * 100) : null,
    uncostedQty: t.uncostedQty,
  };
  res.json({ success: true, from, to, by, summary, rows: rows.map((r) => ({ ...r, marginPct: r.marginPct === null ? null : round2(r.marginPct) })) });
});

router.get("/reports/delivery", async (req, res) => {
  const { from, to } = range(req.query as Record<string, unknown>);
  const rows = await Order.aggregate([
    { $match: { status: "delivered", deliveredAt: { $gte: from, $lte: to }, deliveryPerson: { $ne: null } } },
    {
      $group: {
        _id: "$deliveryPerson",
        delivered: { $sum: 1 },
        value: { $sum: "$grandTotal" },
        avgHours: { $avg: { $divide: [{ $subtract: ["$deliveredAt", "$assignedAt"] }, 3600000] } },
        otp: { $sum: { $cond: [{ $eq: ["$proofOfDelivery.method", "otp"] }, 1, 0] } },
        photo: { $sum: { $cond: [{ $eq: ["$proofOfDelivery.method", "photo"] }, 1, 0] } },
      },
    },
    { $lookup: { from: "users", localField: "_id", foreignField: "_id", as: "u" } },
    { $project: { delivered: 1, value: 1, avgHours: { $round: ["$avgHours", 1] }, otp: 1, photo: 1, name: { $first: "$u.name" } } },
    { $sort: { delivered: -1 } },
  ]);
  res.json({ success: true, from, to, rows });
});

/* ---------------- settings ---------------- */

router.get("/settings", async (_req, res) => {
  res.json({ success: true, settings: await getSettings() });
});

const settingsInput = z
  .object({
    businessName: z.string().max(120),
    legalName: z.string().max(160),
    gstin: z.string().trim().toUpperCase().max(15),
    pan: z.string().trim().toUpperCase().max(10),
    fssai: z.string().max(20),
    stateName: z.string().max(60),
    stateCode: z.string().regex(/^\d{2}$/),
    address: z.string().max(400),
    phone: z.string().max(20),
    email: z.string().max(120),
    bank: z.object({
      accountName: z.string().max(120),
      accountNumber: z.string().max(30),
      ifsc: z.string().max(15),
      bankName: z.string().max(80),
      upiId: z.string().max(80),
    }).partial(),
    socialLinks: z.object({
      linkedin: safeUrl,
      instagram: safeUrl,
      youtube: safeUrl,
      facebook: safeUrl,
      x: safeUrl,
    }).partial(),
    invoicePrefix: z.string().min(1).max(10),
    invoiceTerms: z.string().max(1000),
    pricesIncludeGst: z.boolean(),
    minOrderValue: z.number().min(0),
    deliveryFee: z.number().min(0),
    freeDeliveryThreshold: z.number().min(0),
    codEnabled: z.boolean(),
    creditEnabled: z.boolean(),
    requireVerificationToOrder: z.boolean(),
    deliverySlots: z.array(z.string().max(60)).max(10),
    returnWindowDays: z.number().int().min(0).max(30),
  })
  .partial();

router.put("/settings", async (req, res) => {
  const body = parse(settingsInput, req.body);
  const settings = await Settings.findByIdAndUpdate("store", body, { returnDocument: "after", upsert: true, runValidators: true });
  res.json({ success: true, settings });
});

export default router;
