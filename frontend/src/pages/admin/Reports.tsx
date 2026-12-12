import { useState, type ReactNode } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { downloadCsv, inr } from "../../lib/format";
import { errorMessage } from "../../store/api";
import { useReportQuery } from "../../store/adminApi";
import {
  Button,
  Card,
  ErrorBox,
  FilterBar,
  Input,
  Loading,
  PageHeader,
  Select,
  Stat,
  Table,
  Tabs,
  Td,
  ToolbarField,
} from "../../ui/kit";

type Kind = "sales" | "margin" | "products" | "categories" | "customers" | "gst" | "inventory";
type Row = Record<string, unknown>;
type ColDef = [key: string, label: string, format?: "money" | "number" | "right"];

const isoDaysAgo = (n: number) => new Date(Date.now() - n * 86400000).toLocaleDateString("en-CA");
const isoMonthStart = () => {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), 1).toLocaleDateString("en-CA");
};
const num = (v: unknown) => Number(v ?? 0);

export default function Reports() {
  const [kind, setKind] = useState<Kind>("sales");
  const [from, setFrom] = useState(isoDaysAgo(29));
  const [to, setTo] = useState(isoDaysAgo(0));
  const [groupBy, setGroupBy] = useState("day");
  const [marginBy, setMarginBy] = useState("product");
  const { data, isFetching, error } = useReportQuery({ kind, from, to, groupBy, by: kind === "margin" ? marginBy : undefined });

  const today = isoDaysAgo(0);
  const last7From = isoDaysAgo(6);
  const last30From = isoDaysAgo(29);
  const monthFrom = isoMonthStart();

  return (
    <>
      <PageHeader
        title="Reports & analytics"
        sub="Track sales performance, margins, tax breakup, and stock valuation."
      />
      <Tabs
        value={kind}
        onChange={setKind}
        items={[
          { value: "sales", label: "Sales" },
          { value: "margin", label: "Profit margin" },
          { value: "products", label: "Top products" },
          { value: "categories", label: "Categories" },
          { value: "customers", label: "Top customers" },
          { value: "gst", label: "GST summary" },
          { value: "inventory", label: "Inventory" },
        ]}
      />
      {kind !== "inventory" && (
        <Card tonal padded={false} className="mb-5">
          <div className="px-5 py-3.5">
            <FilterBar
              left={
                <>
                  <ToolbarField label="From">
                    <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-40" />
                  </ToolbarField>
                  <ToolbarField label="To">
                    <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-40" />
                  </ToolbarField>
                </>
              }
              right={
                <>
                  <Button
                    size="sm"
                    variant={from === last7From && to === today ? "tonal" : "secondary"}
                    onClick={() => {
                      setFrom(last7From);
                      setTo(today);
                    }}
                  >
                    Last 7d
                  </Button>
                  <Button
                    size="sm"
                    variant={from === last30From && to === today ? "tonal" : "secondary"}
                    onClick={() => {
                      setFrom(last30From);
                      setTo(today);
                    }}
                  >
                    Last 30d
                  </Button>
                  <Button
                    size="sm"
                    variant={from === monthFrom && to === today ? "tonal" : "secondary"}
                    onClick={() => {
                      setFrom(monthFrom);
                      setTo(today);
                    }}
                  >
                    This month
                  </Button>
                </>
              }
            />
          </div>
        </Card>
      )}
      {error ? (
        <ErrorBox message={errorMessage(error)} />
      ) : isFetching && !data ? (
        <Loading />
      ) : (
        data && (
          <>
            {kind === "sales" && <Sales rows={data.rows ?? []} groupBy={groupBy} setGroupBy={setGroupBy} />}
            {kind === "margin" && (
              <Margin summary={data.summary ?? null} rows={data.rows ?? []} by={marginBy} setBy={setMarginBy} />
            )}
            {kind === "products" && (
              <Simple
                title="Top products"
                rows={data.rows ?? []}
                file="top-products.csv"
                cols={[
                  ["name", "Product"],
                  ["sku", "SKU"],
                  ["quantity", "Qty sold", "number"],
                  ["orders", "Orders", "number"],
                  ["revenue", "Revenue", "money"],
                ]}
              />
            )}
            {kind === "categories" && (
              <Simple
                title="Sales by category"
                rows={data.rows ?? []}
                file="categories.csv"
                cols={[
                  ["name", "Category"],
                  ["quantity", "Qty sold", "number"],
                  ["revenue", "Revenue", "money"],
                ]}
              />
            )}
            {kind === "customers" && (
              <Simple
                title="Top customers"
                rows={data.rows ?? []}
                file="top-customers.csv"
                cols={[
                  ["business", "Business"],
                  ["name", "Contact"],
                  ["orders", "Orders", "number"],
                  ["revenue", "Revenue", "money"],
                ]}
              />
            )}
            {kind === "gst" && (
              <Gst byRate={data.byRate ?? []} byType={data.byType ?? []} credits={data.creditNotes?.byRate ?? []} creditCount={data.creditNotes?.count ?? 0} />
            )}
            {kind === "inventory" && <InventoryReport summary={data.summary ?? null} rows={data.rows ?? []} />}
          </>
        )
      )}
    </>
  );
}

function Sales({ rows, groupBy, setGroupBy }: { rows: Row[]; groupBy: string; setGroupBy: (v: string) => void }) {
  const total = rows.reduce((s, r) => s + num(r.revenue), 0);
  const returns = rows.reduce((s, r) => s + num(r.returns), 0);
  const orders = rows.reduce((s, r) => s + num(r.orders), 0);
  const collected = rows.reduce((s, r) => s + num(r.collected), 0);
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Net sales" value={inr(total - returns)} sub={returns ? `${inr(total)} orders − ${inr(returns)} returns` : "No returns in this period"} />
        <Stat label="Orders" value={orders} />
        <Stat label="Average order" value={inr(orders ? total / orders : 0)} />
        <Stat label="Money received" value={inr(collected)} tone="green" sub="Payments in this period (credit notes excluded)" />
      </div>
      <Card
        title="Net sales"
        actions={
          <Select value={groupBy} onChange={(e) => setGroupBy(e.target.value)} className="w-36" aria-label="Group revenue">
            <option value="day">By day</option>
            <option value="month">By month</option>
          </Select>
        }
      >
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows.map((r) => ({ period: String(r._id), revenue: num(r.net ?? r.revenue) }))}>
              <CartesianGrid strokeDasharray="3 3" stroke="#C5CDD9" vertical={false} />
              <XAxis dataKey="period" tick={{ fontSize: 11, fill: "#44474F" }} minTickGap={16} />
              <YAxis
                tick={{ fontSize: 11, fill: "#44474F" }}
                width={48}
                tickFormatter={(v: number) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(v))}
              />
              <Tooltip
                formatter={(v) => inr(Number(v))}
                contentStyle={{
                  borderRadius: 12,
                  border: "none",
                  boxShadow: "0 4px 12px rgba(11, 31, 58, 0.1)",
                }}
              />
              <Bar dataKey="revenue" fill="#003366" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>
      <Simple
        title="Sales breakdown"
        rows={rows}
        file="sales.csv"
        cols={[
          ["_id", "Period"],
          ["orders", "Orders", "number"],
          ["taxable", "Taxable", "money"],
          ["gst", "GST", "money"],
          ["revenue", "Order value", "money"],
          ["returns", "Returns", "money"],
          ["net", "Net sales", "money"],
          ["collected", "Money received", "money"],
        ]}
      />
    </div>
  );
}

function Simple({
  title,
  rows,
  cols,
  file,
  toolbar,
}: {
  title: string;
  rows: Row[];
  cols: ColDef[];
  file: string;
  toolbar?: ReactNode;
}) {
  const exportBtn = (
    <Button
      size="sm"
      variant="secondary"
      disabled={!rows.length}
      onClick={() => downloadCsv(file, rows.map((r) => Object.fromEntries(cols.map(([k, h]) => [h, r[k]]))))}
    >
      Export CSV
    </Button>
  );

  return (
    <Card padded={false} title={title} actions={toolbar ? undefined : exportBtn} toolbar={toolbar}>
      <Table
        head={cols.map(([, h, fmt]) => (fmt ? { label: h, align: "right" as const } : h))}
        empty={!rows.length}
      >
        {rows.map((r, i) => (
          <tr key={i}>
            {cols.map(([k, , fmt]) => (
              <Td key={k} align={fmt ? "right" : "left"} className={fmt ? "tabular-nums" : ""}>
                {fmt === "money" ? inr(num(r[k]), 2) : String(r[k] ?? "—")}
              </Td>
            ))}
          </tr>
        ))}
      </Table>
    </Card>
  );
}

function Gst({ byRate, byType, credits, creditCount }: { byRate: Row[]; byType: Row[]; credits: Row[]; creditCount: number }) {
  const taxOf = (rows: Row[]) => rows.reduce((s, r) => s + num(r.cgst) + num(r.sgst) + num(r.igst), 0);
  const invoiceTax = taxOf(byRate);
  const creditTax = taxOf(credits);
  return (
    <div className="space-y-5">
      <p className="text-sm text-m3-on-surface-variant">
        Invoices by invoice date; credit notes by the date the return was completed. Use this for GSTR-1 / GSTR-3B
        preparation; verify with your accountant.
      </p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Stat label="Tax on invoices" value={inr(invoiceTax, 2)} />
        <Stat label="Tax on credit notes" value={inr(creditTax, 2)} sub={`${creditCount} return${creditCount === 1 ? "" : "s"}`} />
        <Stat label="Net tax" value={inr(invoiceTax - creditTax, 2)} sub="Invoices minus credit notes" />
      </div>
      <Card
        title="B2B vs B2C"
        padded={false}
        actions={
          <Button
            size="sm"
            variant="secondary"
            disabled={!byType.length}
            onClick={() =>
              downloadCsv(
                "gst-b2b-vs-b2c.csv",
                byType.map((r) => ({
                  Type: r._id,
                  Invoices: num(r.invoices),
                  Taxable: num(r.taxable),
                  Tax: num(r.tax),
                  Total: num(r.total),
                }))
              )
            }
          >
            Export CSV
          </Button>
        }
      >
        <Table
          head={[
            "Type",
            { label: "Invoices", align: "right" },
            { label: "Taxable", align: "right" },
            { label: "Tax", align: "right" },
            { label: "Total", align: "right" },
          ]}
          empty={!byType.length}
        >
          {byType.map((r) => (
            <tr key={String(r._id)}>
              <Td className="font-semibold text-m3-on-surface">{String(r._id)}</Td>
              <Td align="right" className="tabular-nums">
                {num(r.invoices)}
              </Td>
              <Td align="right" className="tabular-nums">
                {inr(num(r.taxable), 2)}
              </Td>
              <Td align="right" className="tabular-nums">
                {inr(num(r.tax), 2)}
              </Td>
              <Td align="right" className="font-medium tabular-nums">
                {inr(num(r.total), 2)}
              </Td>
            </tr>
          ))}
        </Table>
      </Card>
      <Simple
        title="GST by tax rate"
        rows={byRate.map((r) => ({ ...r, rate: `${num(r._id)}%` }))}
        file="gst-by-rate.csv"
        cols={[
          ["rate", "GST rate"],
          ["taxable", "Taxable", "money"],
          ["cgst", "CGST", "money"],
          ["sgst", "SGST", "money"],
          ["igst", "IGST", "money"],
          ["total", "Total", "money"],
        ]}
      />
      <Simple
        title="Credit notes (returns) by tax rate"
        rows={credits.map((r) => ({ ...r, rate: `${num(r._id)}%` }))}
        file="gst-credit-notes.csv"
        cols={[
          ["rate", "GST rate"],
          ["taxable", "Taxable", "money"],
          ["cgst", "CGST", "money"],
          ["sgst", "SGST", "money"],
          ["igst", "IGST", "money"],
          ["total", "Total", "money"],
        ]}
      />
    </div>
  );
}

function InventoryReport({ summary, rows }: { summary: Row | null; rows: Row[] }) {
  return (
    <div className="space-y-5">
      {summary && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Tracked SKUs" value={num(summary.skus)} />
          <Stat
            label="Stock value at cost"
            value={inr(num(summary.costValue))}
            sub={
              num(summary.uncosted)
                ? `${num(summary.uncosted)} in-stock SKUs have no cost yet`
                : `${inr(num(summary.value))} at selling price`
            }
          />
          <Stat label="Low stock" value={num(summary.low)} tone={num(summary.low) ? "red" : undefined} />
          <Stat label="Out of stock" value={num(summary.outOfStock)} tone={num(summary.outOfStock) ? "red" : undefined} />
        </div>
      )}
      <Simple
        title="Current stock valuation"
        rows={rows}
        file="inventory.csv"
        cols={[
          ["name", "Product"],
          ["sku", "SKU"],
          ["binLocation", "Bin"],
          ["stock", "Stock", "number"],
          ["lowStockThreshold", "Alert at", "number"],
          ["costPrice", "Cost", "money"],
          ["price", "Base price", "money"],
        ]}
      />
    </div>
  );
}

function Margin({ summary, rows, by, setBy }: { summary: Row | null; rows: Row[]; by: string; setBy: (v: string) => void }) {
  const pct = summary?.marginPct;
  const formattedRows = rows.map((r) => ({
    ...r,
    pct: r.marginPct === null || r.marginPct === undefined ? "—" : `${num(r.marginPct).toFixed(1)}%`,
  }));
  const cols: ColDef[] = [
    ["name", by === "customer" ? "Customer" : by === "category" ? "Category" : "Product"],
    ...(by === "product" ? ([["sku", "SKU"]] as ColDef[]) : []),
    ["quantity", "Qty", "number"],
    ["sales", "Sales", "money"],
    ["cost", "Cost", "money"],
    ["margin", "Margin", "money"],
    ["pct", "Margin %", "right"],
    ["uncostedQty", "Uncosted qty", "number"],
  ];
  const file = `margin-by-${by}.csv`;

  return (
    <div className="space-y-5">
      <p className="text-sm text-m3-on-surface-variant">
        Sales and cost are both before GST. Cost is the average purchase cost when the order was placed (older orders use
        today&apos;s cost). Record purchases under Purchases &amp; suppliers, or set a cost on each product, to fill gaps.
      </p>
      {summary && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Sales (excl. GST)" value={inr(num(summary.sales))} />
          <Stat label="Cost of goods sold" value={inr(num(summary.cost))} />
          <Stat
            label="Gross margin"
            value={inr(num(summary.margin))}
            sub={pct === null || pct === undefined ? "No cost data yet" : `${num(pct).toFixed(1)}% of costed sales`}
            tone={num(summary.margin) < 0 ? "red" : "green"}
          />
          <Stat
            label="Units sold without a cost"
            value={num(summary.uncostedQty)}
            tone={num(summary.uncostedQty) ? "red" : undefined}
            sub={num(summary.uncostedQty) ? "Left out of the margin" : "All sales costed"}
          />
        </div>
      )}
      <Simple
        title="Gross margin breakdown"
        rows={formattedRows}
        file={file}
        cols={cols}
        toolbar={
          <FilterBar
            left={
              <ToolbarField label="Group by">
                <Select value={by} onChange={(e) => setBy(e.target.value)} className="w-44">
                  <option value="product">By product</option>
                  <option value="category">By category</option>
                  <option value="customer">By customer</option>
                </Select>
              </ToolbarField>
            }
            right={
              <Button
                size="sm"
                variant="secondary"
                disabled={!formattedRows.length}
                onClick={() =>
                  downloadCsv(
                    file,
                    formattedRows.map((r) =>
                      Object.fromEntries(cols.map(([k, h]) => [h, (r as Record<string, unknown>)[k]]))
                    )
                  )
                }
              >
                Export CSV
              </Button>
            }
          />
        }
      />
    </div>
  );
}
