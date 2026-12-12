import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ClipboardList, Package, RefreshCw } from "lucide-react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { inr } from "../../lib/format";
import { useAppSelector } from "../../store";
import { errorMessage } from "../../store/api";
import { useDashboardQuery, type Dashboard as DashboardData } from "../../store/adminApi";
import { useAccessQuery, type Area as Section } from "../../store/opsApi";
import { Button, Card, ErrorBox, Loading, PageHeader, Stat, StatusBadge, Table, Td } from "../../ui/kit";

// open stages of the order flow; older step-by-step statuses are counted in the nearest stage
const PIPELINE = [
  { label: "New", statuses: ["placed"] },
  { label: "To hand over", statuses: ["confirmed", "processing", "packed"] },
  { label: "Out for delivery", statuses: ["picked", "dispatched", "out_for_delivery"] },
];

type SeriesPoint = NonNullable<DashboardData["series"]>[number];

/** "2026-12-11" -> "11 Dec" (or "11 Dec 2026"), read as a calendar date so the viewer's timezone cannot shift it. */
const dayLabel = (key: string, withYear = false) => {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    ...(withYear ? { year: "numeric" } : {}),
    timeZone: "UTC",
  });
};

/** Axis amounts in Indian units: 1.2k, 3.5L, 1.1Cr. */
const compactInr = (v: number) => {
  const a = Math.abs(v);
  const sign = v < 0 ? "-" : "";
  const unit = (n: number, s: string) => `${sign}${+(a / n).toFixed(a / n < 10 ? 1 : 0)}${s}`;
  if (a >= 1e7) return unit(1e7, "Cr");
  if (a >= 1e5) return unit(1e5, "L");
  if (a >= 1e3) return unit(1e3, "k");
  return String(v);
};

const time = (ms?: number) => (ms ? new Date(ms).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : "earlier");

export default function Dashboard() {
  const session = useAppSelector((s) => s.auth.admin);
  const access = useAccessQuery(session?.user._id ?? "", { skip: !session });
  const can = (area: Section) => Boolean(access.data?.areas.includes(area));

  const { data, isLoading, error, isFetching, refetch, fulfilledTimeStamp } = useDashboardQuery(undefined, {
    pollingInterval: 60000,
    skipPollingIfUnfocused: true,
  });
  if (isLoading) return <Loading />;
  if (!data) return <ErrorBox message={errorMessage(error)} />;

  const stats: ReactNode[] = [];
  if (data.today) {
    stats.push(
      <Stat
        key="today"
        label="Today's net sales"
        value={inr(data.today.revenue)}
        sub={`${data.today.orders} orders placed${data.today.returns ? ` · ${inr(data.today.returns)} returns deducted` : ""}`}
      />
    );
  }
  if (data.month) {
    stats.push(
      <Stat
        key="month"
        label="This month (net)"
        value={inr(data.month.revenue)}
        sub={`${data.month.orders} orders · ${data.month.activeCustomers} buyers${data.month.returns ? ` · ${inr(data.month.returns)} returns` : ""}`}
      />
    );
  }
  if (data.receivable !== undefined) {
    stats.push(
      <Stat
        key="receivable"
        label="Receivable"
        value={inr(data.receivable)}
        sub={`${data.overdue ? `${inr(data.overdue)} overdue` : "Nothing overdue"} · includes undelivered orders`}
        tone={data.overdue ? "red" : undefined}
      />
    );
  }
  if (data.customers) {
    stats.push(
      <Stat key="customers" label="Customers" value={data.customers.total} sub={`${data.customers.verified} verified`} />
    );
  }

  const alerts: ReactNode[] = [];
  if (data.customers) {
    alerts.push(
      <AlertTile key="verify" to="/admin/customers?status=pending" n={data.customers.pendingVerification} text="registrations to verify" />
    );
  }
  if (data.pendingCash) {
    alerts.push(
      <AlertTile
        key="cash"
        to="/admin/payments?tab=pending"
        n={data.pendingCash.count}
        text={`staff collections to confirm (${inr(data.pendingCash.total)})`}
      />
    );
  }
  if (data.openTickets !== undefined) {
    alerts.push(<AlertTile key="tickets" to="/admin/support" n={data.openTickets} text="open support tickets" />);
  }
  if (data.openReturns !== undefined) {
    alerts.push(<AlertTile key="returns" to="/admin/support?tab=returns" n={data.openReturns} text="open return requests" />);
  }

  const chart = data.series && (
    <Card
      title="Net sales, last 30 days"
      subtitle="Value of orders placed each day, minus returns credited that day"
      className="min-w-0"
    >
      <div className="h-64 min-w-0">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data.series} margin={{ left: 8, right: 8, top: 8 }}>
            <defs>
              <linearGradient id="dashboardRevenueFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#003366" stopOpacity={0.22} />
                <stop offset="95%" stopColor="#E8A838" stopOpacity={0.04} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#C5CDD9" vertical={false} />
            <XAxis
              dataKey="date"
              tickFormatter={(d: string) => dayLabel(d)}
              tick={{ fontSize: 11, fill: "#44474F" }}
              axisLine={{ stroke: "#C5CDD9" }}
              tickLine={false}
              minTickGap={20}
            />
            <YAxis
              tick={{ fontSize: 11, fill: "#44474F" }}
              axisLine={false}
              tickLine={false}
              tickFormatter={(v: number) => compactInr(v)}
              width={48}
            />
            <Tooltip content={({ active, payload }) => <ChartTip active={active} point={payload?.[0]?.payload as SeriesPoint | undefined} />} />
            <Area
              type="monotone"
              dataKey="revenue"
              name="Net sales"
              stroke="#003366"
              fill="url(#dashboardRevenueFill)"
              strokeWidth={2.25}
              activeDot={{ r: 5, fill: "#E8A838", stroke: "#003366", strokeWidth: 2 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );

  const pipeline = data.ordersByStatus && (
    <Card
      title="Order pipeline"
      subtitle="Open fulfilment stages"
      className="min-w-0"
      actions={
        <Link to="/admin/orders" className="text-xs font-semibold text-m3-primary hover:underline">
          View all
        </Link>
      }
    >
      <ul className="space-y-1 text-sm">
        {PIPELINE.map((stage) => (
          <li key={stage.label}>
            <Link
              to={`/admin/orders?status=${stage.statuses.join(",")}`}
              className="m3-state-layer flex items-center justify-between rounded-full px-3.5 py-2 transition hover:bg-m3-surface-low"
            >
              <span className="text-m3-on-surface">{stage.label}</span>
              <span className="font-bold tabular-nums text-m3-primary">
                {stage.statuses.reduce((n, s) => n + (data.ordersByStatus?.[s] ?? 0), 0)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );

  const recent = data.recentOrders && (
    <Card
      title="Recent orders"
      padded={false}
      className="min-w-0"
      actions={
        <Link to="/admin/orders" className="text-xs font-semibold text-m3-primary hover:underline">
          View all
        </Link>
      }
    >
      <Table head={["Order", "Customer", { label: "Total", align: "right" }, "Status"]} empty={!data.recentOrders.length}>
        {data.recentOrders.map((o) => (
          <tr key={o._id}>
            <Td>
              <Link to={`/admin/orders/${o._id}`} className="font-semibold text-m3-primary hover:underline">
                {o.orderNumber}
              </Link>
            </Td>
            <Td>{o.customerSnapshot?.businessName || o.customerSnapshot?.name || "—"}</Td>
            <Td align="right" className="font-medium tabular-nums">
              {inr(o.grandTotal)}
            </Td>
            <Td>
              <StatusBadge status={o.status} />
            </Td>
          </tr>
        ))}
      </Table>
    </Card>
  );

  const lowStock = data.lowStock && (
    <Card
      title="Low stock"
      padded={false}
      className="min-w-0"
      actions={
        <Link to="/admin/inventory?stock=low" className="text-xs font-semibold text-m3-primary hover:underline">
          View all
        </Link>
      }
    >
      <Table
        head={["Product", "SKU", { label: "Stock", align: "right" }, { label: "Reorder at", align: "right" }]}
        empty={!data.lowStock.length}
      >
        {data.lowStock.map((p) => (
          <tr key={p._id}>
            <Td className="font-medium text-m3-on-surface">{p.name}</Td>
            <Td className="text-xs text-m3-on-surface-variant">{p.sku}</Td>
            <Td align="right" className={`tabular-nums ${p.stock <= 0 ? "font-bold text-m3-error" : "font-semibold text-m3-warning"}`}>
              {p.stock}
            </Td>
            <Td align="right" className="tabular-nums text-m3-on-surface-variant">
              {p.lowStockThreshold}
            </Td>
          </tr>
        ))}
      </Table>
    </Card>
  );

  const empty = !stats.length && !alerts.length && !chart && !pipeline && !recent && !lowStock;

  return (
    <>
      <PageHeader
        title="Dashboard"
        sub="Sales, orders, customers and revenue at a glance"
        actions={
          <>
            {can("catalog") && (
              <Link
                to="/admin/products"
                className="m3-state-layer m3-ease inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-full bg-m3-surface-lowest px-4 text-sm font-semibold text-m3-primary shadow-xs transition-all duration-150 hover:shadow-sm active:scale-[0.985]"
              >
                <Package className="h-4 w-4" />
                Products
              </Link>
            )}
            {can("orders") && (
              <Link
                to="/admin/orders"
                className="m3-state-layer m3-ease inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-full bg-m3-secondary-container px-4 text-sm font-semibold text-m3-on-secondary-container transition-all duration-150 hover:shadow-xs active:scale-[0.985]"
              >
                <ClipboardList className="h-4 w-4" />
                View orders
              </Link>
            )}
          </>
        }
      />

      {error && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-m3-error-container px-4 py-3 text-sm text-m3-on-error-container">
          <span>Couldn't refresh the dashboard. Showing figures from {time(fulfilledTimeStamp)}.</span>
          <Button size="sm" variant="secondary" loading={isFetching} onClick={() => refetch()}>
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </Button>
        </div>
      )}

      {empty ? (
        <Card title="Nothing to show yet">
          <p className="text-sm text-m3-on-surface-variant">
            None of the dashboard figures belong to sections your account can open. Ask an owner to add sections in Team.
          </p>
        </Card>
      ) : (
        <div className="space-y-5">
          {(stats.length > 0 || alerts.length > 0) && (
            <div>
              {stats.length > 0 && <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">{stats}</div>}
              {alerts.length > 0 && (
                <div className={`grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4 ${stats.length ? "mt-4" : ""}`}>{alerts}</div>
              )}
            </div>
          )}

          {(chart || pipeline) && (
            <div className={`grid gap-5 ${chart && pipeline ? "lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]" : ""}`}>
              {chart}
              {pipeline}
            </div>
          )}

          {(recent || lowStock) && (
            <div className={`grid gap-5 ${recent && lowStock ? "lg:grid-cols-2" : ""}`}>
              {recent}
              {lowStock}
            </div>
          )}
        </div>
      )}
    </>
  );
}

function ChartTip({ active, point }: { active?: boolean; point?: SeriesPoint }) {
  if (!active || !point) return null;
  return (
    <div className="rounded-[14px] bg-white px-3 py-2 text-xs shadow-[0_4px_12px_rgba(11,31,58,0.1)]">
      <p className="mb-1 font-semibold text-m3-on-surface">{dayLabel(point.date, true)}</p>
      <p className="tabular-nums text-m3-primary">Net sales: {inr(point.revenue)}</p>
      {point.returns > 0 && <p className="tabular-nums text-m3-on-surface-variant">Returns deducted: {inr(point.returns)}</p>}
      <p className="tabular-nums text-m3-on-surface-variant">
        {point.orders} order{point.orders === 1 ? "" : "s"}
      </p>
    </div>
  );
}

function AlertTile({ to, n, text }: { to: string; n: number; text: string }) {
  return (
    <Link
      to={to}
      className={`m3-state-layer block rounded-2xl p-3.5 text-sm transition m3-elevation-1 hover:m3-elevation-2 ${
        n
          ? "bg-m3-secondary-container text-m3-on-secondary-container"
          : "bg-m3-surface-lowest text-m3-on-surface-variant"
      }`}
    >
      <b className="font-display text-lg tabular-nums">{n}</b> {text}
    </Link>
  );
}
