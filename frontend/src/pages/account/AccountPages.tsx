import { useState } from "react";
import { Link, NavLink, Outlet, useParams } from "react-router-dom";
import { AlertTriangle, Check, CheckCircle2, Copy, FileText, KeyRound, MessageSquare, RotateCcw, ShieldCheck, Truck } from "lucide-react";
import { toast } from "sonner";
import { useStore } from "../../context/StoreContext";
import { openDocument } from "../../lib/documents";
import { date, dateTime, inr, label } from "../../lib/format";
import { BUSINESS_TYPES } from "../../lib/states";
import { useAppDispatch } from "../../store";
import { errorMessage } from "../../store/api";
import { authActions, cartActions } from "../../store/slices";
import {
  useAddAddressMutation,
  useCancelMyOrderMutation,
  useChangePasswordMutation,
  useCreateReturnMutation,
  useCreateTicketMutation,
  useDeleteAddressMutation,
  useGetAccountSummaryQuery,
  useGetProductsQuery,
  useMyOrderQuery,
  useMyOrdersQuery,
  useMyPaymentsQuery,
  useMyReturnsQuery,
  useMyTicketQuery,
  useMyTicketsQuery,
  useReplyTicketMutation,
  useUpdateAddressMutation,
  useUpdateProfileMutation,
} from "../../store/shopApi";
import type { Order } from "../../types/api";
import { Button, Card, ErrorBox, Field, Input, Loading, Modal, Pager, PasswordInput, Select, Stat, StatusBadge, Table, Td, Textarea } from "../../ui/kit";
import { AddressForm } from "./AddressForm";

/* ---------------- layout ---------------- */

const NAV = [
  { to: "/account", label: "Overview", end: true },
  { to: "/account/orders", label: "Orders" },
  { to: "/account/payments", label: "Payments & dues" },
  { to: "/account/support", label: "Support & returns" },
  { to: "/account/profile", label: "Business profile" },
];

export function AccountLayout() {
  const { user } = useStore();
  if (!user) {
    return (
      <div className="bg-m3-surface px-4 py-16">
        <div className="mx-auto max-w-lg rounded-[28px] bg-m3-surface-lowest p-8 text-center m3-elevation-1">
          <h1 className="font-display text-xl font-bold text-m3-on-surface">
            Sign in to your business account
          </h1>
          <p className="mt-2 text-sm text-m3-on-surface-variant">
            Manage wholesale orders, GST invoices, credit dues, and delivery addresses.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Link
              to="/login?redirect=/account"
              className="m3-state-layer inline-flex h-10 items-center justify-center rounded-full bg-m3-primary px-6 text-sm font-semibold text-m3-on-primary shadow-xs"
            >
              Sign in
            </Link>
            <Link
              to="/register?redirect=/account"
              className="m3-state-layer inline-flex h-10 items-center justify-center rounded-full bg-m3-secondary-container px-5 text-sm font-semibold text-m3-on-secondary-container"
            >
              Register business
            </Link>
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="min-h-[70vh] bg-m3-surface py-6">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <nav className="no-scrollbar mb-6 flex gap-1 overflow-x-auto rounded-full border border-m3-outline-variant/65 bg-m3-surface-lowest p-1.5 m3-elevation-1">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.end}
              className={({ isActive }) =>
                `m3-state-layer whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold transition ${
                  isActive
                    ? "bg-m3-secondary-container text-m3-on-secondary-container"
                    : "text-m3-on-surface-variant hover:bg-m3-surface-low hover:text-m3-on-surface"
                }`
              }
            >
              {n.label}
            </NavLink>
          ))}
        </nav>
        <Outlet />
      </div>
    </div>
  );
}

function VerificationBanner({ status, note }: { status?: string; note?: string }) {
  if (status === "verified") return null;
  const map: Record<string, string> = {
    pending: "Your business account is being verified. You can browse prices; ordering opens once approved.",
    rejected: "Verification was not approved. Please update your business details or contact support.",
    suspended: "Your account is suspended. Please contact support.",
  };
  return (
    <div className="mb-5 flex gap-3 rounded-2xl bg-m3-warning-container p-4 text-sm text-m3-on-warning-container">
      <AlertTriangle className="h-5 w-5 shrink-0" />
      <div>
        <p className="font-medium">{map[status ?? "pending"]}</p>
        {note && <p className="mt-1 opacity-85">Note from our team: {note}</p>}
      </div>
    </div>
  );
}

function CopyOtpButton({ otp }: { otp: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        void navigator.clipboard?.writeText(otp);
        setCopied(true);
        toast.success(`Delivery OTP ${otp} copied`);
        window.setTimeout(() => setCopied(false), 1800);
      }}
      className="m3-state-layer inline-flex h-7 cursor-pointer items-center gap-1 rounded-full bg-m3-surface-lowest px-2.5 text-[11px] font-semibold text-m3-primary shadow-2xs transition hover:shadow-xs"
      aria-label={`Copy OTP ${otp}`}
    >
      {copied ? <Check className="h-3 w-3 text-m3-success" /> : <Copy className="h-3 w-3" />}
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

/* ---------------- overview ---------------- */

export function AccountOverview() {
  const { data, isLoading, error } = useGetAccountSummaryQuery(undefined, {
    refetchOnFocus: true,
    refetchOnReconnect: true,
    pollingInterval: 15000,
  });
  if (isLoading) return <Loading />;
  if (error || !data) return <ErrorBox message={errorMessage(error)} />;
  const active = ["placed", "confirmed", "processing", "packed", "picked", "dispatched", "out_for_delivery"].reduce(
    (n, s) => n + (data.ordersByStatus[s] ?? 0),
    0
  );
  const otpOrders = data.recentOrders.filter((o) => Boolean(o.deliveryOtp));
  return (
    <>
      <VerificationBanner status={data.user.verification?.status} note={data.user.verification?.note} />
      {otpOrders.length > 0 && (
        <div className="mb-5 space-y-2.5">
          {otpOrders.map((o) => (
            <div
              key={o._id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-m3-primary-container p-4 text-sm text-m3-on-primary-container m3-elevation-1"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-m3-primary text-m3-on-primary">
                  <KeyRound className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-xs font-semibold opacity-85">
                    Delivery OTP for Order {o.orderNumber} ({label(o.status)})
                  </p>
                  <p className="mt-0.5 text-xs opacity-80">
                    Share this 6-digit code with the delivery person only when receiving your goods.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="rounded-xl bg-m3-surface-lowest px-3.5 py-1.5 font-mono text-lg font-extrabold tracking-[0.22em] text-m3-primary tabular-nums shadow-2xs">
                  {o.deliveryOtp}
                </span>
                <CopyOtpButton otp={o.deliveryOtp!} />
                <Link
                  to={`/account/orders/${o._id}`}
                  className="text-xs font-semibold text-m3-primary underline"
                >
                  Details
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
      <div className="mb-5 flex items-center gap-2.5">
        <h1 className="font-display text-2xl font-bold text-m3-on-surface">{data.user.business?.name || data.user.name}</h1>
        {data.user.verification?.status === "verified" && (
          <span className="inline-flex items-center gap-1 rounded-full bg-m3-success-container px-2.5 py-0.5 text-xs font-semibold text-m3-on-success-container">
            <ShieldCheck className="h-3.5 w-3.5" /> Verified
          </span>
        )}
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Active orders" value={active} />
        <Stat label="Outstanding" value={inr(data.dues.net)} tone={data.dues.overdue > 0 ? "red" : undefined} sub={data.dues.overdue > 0 ? `${inr(data.dues.overdue)} overdue` : undefined} />
        <Stat label="Credit limit" value={data.credit.limit ? inr(data.credit.limit) : "—"} sub={data.credit.limit ? `${data.credit.termsDays} day terms` : "Cash / prepaid only"} />
        <Stat label="Available credit" value={data.credit.limit ? inr(data.credit.available) : "—"} tone="green" />
      </div>
      <Card title="Recent orders" className="mt-5" padded={false} actions={<Link to="/account/orders" className="text-xs font-semibold text-m3-primary hover:underline">View all</Link>}>
        <OrderTable orders={data.recentOrders} />
      </Card>
    </>
  );
}

function OrderTable({ orders }: { orders: Order[] }) {
  return (
    <Table head={["Order", "Date", "Items", "Total", "Status", "Delivery OTP", "Payment"]} empty={!orders.length}>
      {orders.map((o) => (
        <tr key={o._id} className="hover:bg-m3-surface-low">
          <Td>
            <Link to={`/account/orders/${o._id}`} className="font-semibold text-m3-primary hover:underline">
              {o.orderNumber}
            </Link>
          </Td>
          <Td>{date(o.createdAt)}</Td>
          <Td>{o.items.length}</Td>
          <Td className="tabular-nums">{inr(o.grandTotal)}</Td>
          <Td>
            <StatusBadge status={o.status} />
          </Td>
          <Td>
            {o.deliveryOtp ? (
              <div className="inline-flex items-center gap-1.5 rounded-xl bg-m3-primary-container px-2.5 py-1 text-m3-on-primary-container">
                <KeyRound className="h-3.5 w-3.5 shrink-0" />
                <span className="font-mono text-xs font-extrabold tracking-widest tabular-nums">{o.deliveryOtp}</span>
                <CopyOtpButton otp={o.deliveryOtp} />
              </div>
            ) : o.status === "delivered" ? (
              <span className="text-xs font-medium text-m3-success">
                {o.proofOfDelivery?.method === "otp" ? "OTP verified" : "Delivered"}
              </span>
            ) : (
              <span className="text-xs text-m3-on-surface-variant">—</span>
            )}
          </Td>
          <Td>
            <StatusBadge status={o.paymentStatus} />
          </Td>
        </tr>
      ))}
    </Table>
  );
}

/* ---------------- orders ---------------- */

export function AccountOrders() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const { data, isFetching } = useMyOrdersQuery(
    { page, status: status || undefined },
    { refetchOnFocus: true, refetchOnReconnect: true, pollingInterval: 15000 }
  );
  return (
    <Card
      title="Your orders"
      padded={false}
      actions={
        <Select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} className="w-44">
          <option value="">All statuses</option>
          {["placed", "confirmed", "out_for_delivery", "delivered", "cancelled"].map((s) => (
            <option key={s} value={s}>{label(s)}</option>
          ))}
        </Select>
      }
    >
      {isFetching && !data ? <Loading /> : <OrderTable orders={data?.items ?? []} />}
      {data && <Pager page={data.page} pages={data.pages} onChange={setPage} />}
    </Card>
  );
}

const TRACK = ["placed", "confirmed", "out_for_delivery", "delivered"];
// orders from the older step-by-step flow show at the nearest stage
const TRACK_STAGE: Record<string, string> = { processing: "confirmed", packed: "confirmed", picked: "out_for_delivery", dispatched: "out_for_delivery" };

export function AccountOrderDetail() {
  const { id = "" } = useParams();
  const dispatch = useAppDispatch();
  const { data, isLoading, error } = useMyOrderQuery(id, {
    refetchOnFocus: true,
    refetchOnReconnect: true,
    pollingInterval: 15000,
  });
  const products = useGetProductsQuery();
  const [cancel, cancelState] = useCancelMyOrderMutation();
  const [returnOpen, setReturnOpen] = useState(false);
  const [ticketOpen, setTicketOpen] = useState(false);

  if (isLoading) return <Loading />;
  if (error || !data) return <ErrorBox message={errorMessage(error, "Order not found")} />;
  const o = data.order;
  const stepIndex = TRACK.indexOf(TRACK_STAGE[o.status] ?? o.status);

  const reorder = () => {
    const bySku = new Map((products.data ?? []).map((p) => [p.sku, p]));
    let added = 0;
    for (const item of o.items) {
      const p = bySku.get(item.sku);
      if (p?.inStock) {
        dispatch(cartActions.addToCart({ product: p, qty: item.quantity }));
        added++;
      }
    }
    toast[added ? "success" : "error"](added ? `${added} item(s) added to cart` : "These items are not available now");
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold text-m3-primary">Order {o.orderNumber}</h1>
          <p className="text-sm text-m3-on-surface-variant">
            Placed {dateTime(o.createdAt)} · {label(o.paymentMode)} {o.deliverySlot ? `· Slot ${o.deliverySlot}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {o.invoice?.number && (
            <Button variant="secondary" onClick={() => openDocument(`/customer/orders/${o._id}/invoice`).catch((e: Error) => toast.error(e.message))}>
              <FileText className="h-4 w-4" /> GST invoice
            </Button>
          )}
          <Button variant="secondary" onClick={reorder}>
            <RotateCcw className="h-4 w-4" /> Reorder
          </Button>
          <Button variant="secondary" onClick={() => setTicketOpen(true)}>
            <MessageSquare className="h-4 w-4" /> Get help
          </Button>
          {o.status === "delivered" && (
            <Button variant="secondary" onClick={() => setReturnOpen(true)}>
              Return items
            </Button>
          )}
          {["placed", "confirmed"].includes(o.status) && (
            <Button
              variant="danger"
              loading={cancelState.isLoading}
              onClick={async () => {
                if (!window.confirm("Cancel this order?")) return;
                try {
                  await cancel({ id: o._id }).unwrap();
                  toast.success("Order cancelled");
                } catch (e) {
                  toast.error(errorMessage(e));
                }
              }}
            >
              Cancel order
            </Button>
          )}
        </div>
      </div>

      {o.status === "cancelled" ? (
        <ErrorBox message={`This order was cancelled${o.cancelReason ? `: ${o.cancelReason}` : ""}.`} />
      ) : (
        <Card>
          <ol className="grid grid-cols-4 gap-1 text-center text-[11px] font-semibold">
            {TRACK.map((s, i) => (
              <li key={s} className={i <= stepIndex ? "text-m3-primary" : "text-m3-on-surface-variant/60"}>
                <div className={`mx-auto mb-1.5 h-1.5 rounded-full ${i <= stepIndex ? "bg-m3-primary" : "bg-m3-surface-highest"}`} />
                {label(s)}
              </li>
            ))}
          </ol>
          {o.deliveryOtp && ["confirmed", "processing", "packed", "picked", "dispatched", "out_for_delivery"].includes(o.status) && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-m3-primary-container p-4 text-sm text-m3-on-primary-container">
              <div className="flex items-center gap-3">
                <KeyRound className="h-5 w-5 shrink-0" />
                <span>
                  Delivery OTP: <b className="font-mono text-xl tracking-[0.22em] tabular-nums">{o.deliveryOtp}</b> — share it with the delivery person only when you receive the goods.
                </span>
              </div>
              <CopyOtpButton otp={o.deliveryOtp} />
            </div>
          )}
          {o.deliveryPerson && o.status !== "delivered" && (
            <p className="mt-3 flex items-center gap-2 text-sm text-m3-on-surface-variant">
              <Truck className="h-4 w-4" /> {o.deliveryPerson.name}
              {o.deliveryPerson.phone && (
                <a href={`tel:${o.deliveryPerson.phone}`} className="font-semibold text-m3-primary underline">
                  {o.deliveryPerson.phone}
                </a>
              )}
            </p>
          )}
          {o.status === "delivered" && (
            <p className="mt-3 flex items-center gap-2 text-sm font-medium text-m3-success">
              <CheckCircle2 className="h-4 w-4" /> Delivered {dateTime(o.deliveredAt)}
              {o.proofOfDelivery?.method === "otp"
                ? " · OTP verified"
                : o.proofOfDelivery?.method === "override"
                  ? " · confirmed by admin"
                  : ""}
              {o.proofOfDelivery?.receivedBy ? ` · received by ${o.proofOfDelivery.receivedBy}` : ""}
            </p>
          )}
        </Card>
      )}

      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <Card title="Items" padded={false}>
          <Table head={["Item", "Qty", "Rate", "GST", "Amount"]}>
            {o.items.map((i) => (
              <tr key={i._id}>
                <Td>
                  <p className="font-medium">{i.name}</p>
                  <p className="text-xs text-slate-500">{i.sku} · {i.packSize}{i.returnedQty ? ` · ${i.returnedQty} returned` : ""}</p>
                </Td>
                <Td>{i.quantity}</Td>
                <Td className="tabular-nums">{inr(i.unitPrice, 2)}</Td>
                <Td>{i.gstRate}%</Td>
                <Td className="tabular-nums">{inr(i.lineTotal, 2)}</Td>
              </tr>
            ))}
          </Table>
        </Card>
        <div className="space-y-5">
          <Card title="Bill">
            <dl className="space-y-1 text-sm text-slate-600">
              <Line k="Items" v={inr(o.subtotal, 2)} />
              <Line k="Delivery" v={o.deliveryFee ? inr(o.deliveryFee) : "FREE"} />
              <Line k="Taxable value" v={inr(o.taxableTotal, 2)} />
              <Line k={o.interState ? "IGST" : "CGST + SGST"} v={inr(o.igstTotal + o.cgstTotal + o.sgstTotal, 2)} />
              <div className="flex justify-between border-t border-slate-100 pt-2 font-bold text-[#0B1F3A]">
                <span>Total</span>
                <span>{inr(o.grandTotal)}</span>
              </div>
              <Line k="Paid / credited" v={inr(o.amountPaid, 2)} />
              <Line k="Balance" v={inr(o.grandTotal - o.amountPaid, 2)} />
              {o.dueDate && <Line k="Due date" v={date(o.dueDate)} />}
            </dl>
          </Card>
          <Card title="Deliver to">
            <p className="text-sm text-slate-700">
              {o.shippingAddress.line1}
              {o.shippingAddress.line2 ? `, ${o.shippingAddress.line2}` : ""}
              <br />
              {o.shippingAddress.city}, {o.shippingAddress.state} {o.shippingAddress.pincode}
            </p>
          </Card>
          {data.returns.length > 0 && (
            <Card title="Returns">
              {data.returns.map((r) => (
                <div key={r._id} className="flex justify-between text-sm">
                  <span>{r.returnNumber}</span>
                  <StatusBadge status={r.status} />
                </div>
              ))}
            </Card>
          )}
        </div>
      </div>

      <ReturnModal order={o} open={returnOpen} onClose={() => setReturnOpen(false)} />
      <NewTicketModal open={ticketOpen} onClose={() => setTicketOpen(false)} orderId={o._id} orderNumber={o.orderNumber} />
    </div>
  );
}

const Line = ({ k, v }: { k: string; v: string }) => (
  <div className="flex justify-between">
    <dt>{k}</dt>
    <dd className="tabular-nums">{v}</dd>
  </div>
);

function ReturnModal({ order, open, onClose }: { order: Order; open: boolean; onClose: () => void }) {
  const [qty, setQty] = useState<Record<string, number>>({});
  const [reason, setReason] = useState("");
  const [create, state] = useCreateReturnMutation();
  const submit = async () => {
    const items = Object.entries(qty)
      .filter(([, q]) => q > 0)
      .map(([orderItem, quantity]) => ({ orderItem, quantity }));
    if (!items.length) return toast.error("Choose at least one item");
    try {
      await create({ order: order._id, reason, items }).unwrap();
      toast.success("Return requested. Our team will contact you.");
      setQty({});
      setReason("");
      onClose();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  return (
    <Modal open={open} onClose={onClose} title="Request a return" footer={<Button loading={state.isLoading} onClick={submit} disabled={reason.trim().length < 3}>Submit request</Button>}>
      <div className="space-y-3">
        {order.items.map((i) => {
          const max = i.quantity - (i.returnedQty ?? 0);
          return (
            <div key={i._id} className="flex items-center justify-between gap-3 text-sm">
              <span>{i.name} <span className="text-m3-on-surface-variant">(max {max})</span></span>
              <Input type="number" min={0} max={max} step={1} inputMode="numeric" aria-label={`Quantity of ${i.name} to return`} className="w-20" value={qty[i._id] ?? 0} onChange={(e) => setQty((q) => ({ ...q, [i._id]: Math.min(max, Math.max(0, Math.floor(Number(e.target.value) || 0))) }))} />
            </div>
          );
        })}
        <Field label="Reason *">
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Damaged pack, wrong item, quality issue…" />
        </Field>
      </div>
    </Modal>
  );
}

function NewTicketModal({ open, onClose, orderId, orderNumber }: { open: boolean; onClose: () => void; orderId?: string; orderNumber?: string }) {
  const [subject, setSubject] = useState(orderNumber ? `Help with order ${orderNumber}` : "");
  const [category, setCategory] = useState(orderId ? "order" : "other");
  const [message, setMessage] = useState("");
  const [create, state] = useCreateTicketMutation();
  const submit = async () => {
    try {
      await create({ subject, category, message, order: orderId }).unwrap();
      toast.success("Ticket raised. We'll reply here soon.");
      setMessage("");
      onClose();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  return (
    <Modal open={open} onClose={onClose} title="Contact support" footer={<Button loading={state.isLoading} onClick={submit} disabled={subject.length < 3 || message.length < 3}>Send</Button>}>
      <div className="space-y-3">
        <Field label="Subject">
          <Input value={subject} onChange={(e) => setSubject(e.target.value)} />
        </Field>
        <Field label="Topic">
          <Select value={category} onChange={(e) => setCategory(e.target.value)}>
            {["order", "delivery", "payment", "quality", "account", "other"].map((c) => (
              <option key={c} value={c}>{c[0]!.toUpperCase() + c.slice(1)}</option>
            ))}
          </Select>
        </Field>
        <Field label="Message">
          <Textarea rows={5} value={message} onChange={(e) => setMessage(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

/* ---------------- payments ---------------- */

export function AccountPayments() {
  const [page, setPage] = useState(1);
  const summary = useGetAccountSummaryQuery();
  const { data, isLoading } = useMyPaymentsQuery({ page });
  const d = summary.data;
  return (
    <div className="space-y-5">
      {d && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Total due" value={inr(d.dues.due)} />
          <Stat label="Overdue" value={inr(d.dues.overdue)} tone={d.dues.overdue ? "red" : undefined} />
          <Stat label="Advance / credit notes" value={inr(d.dues.advance)} tone="green" />
          <Stat label="Net payable" value={inr(d.dues.net)} />
        </div>
      )}
      <Card title="Payments & credit notes" padded={false}>
        {isLoading ? (
          <Loading />
        ) : (
          <Table head={["Receipt", "Date", "Mode", "Amount", "Applied to", "Status"]} empty={!data?.items.length}>
            {data?.items.map((p) => (
              <tr key={p._id}>
                <Td className="font-medium">{p.receiptNumber}</Td>
                <Td>{date(p.createdAt)}</Td>
                <Td>{label(p.mode)}</Td>
                <Td className="tabular-nums">{inr(p.amount, 2)}</Td>
                <Td className="text-xs text-slate-500">{p.allocations.filter((a) => a.orderNumber).map((a) => `${a.orderNumber} (${inr(a.amount)})`).join(", ") || "—"}</Td>
                <Td><StatusBadge status={p.status === "confirmed" ? "paid" : p.status} /></Td>
              </tr>
            ))}
          </Table>
        )}
        {data && <Pager page={data.page} pages={data.pages} onChange={setPage} />}
      </Card>
    </div>
  );
}

/* ---------------- support & returns ---------------- */

export function AccountSupport() {
  const tickets = useMyTicketsQuery();
  const returns = useMyReturnsQuery();
  const [openTicket, setOpenTicket] = useState<string | null>(null);
  const [newOpen, setNewOpen] = useState(false);
  return (
    <div className="space-y-5">
      <Card title="Support tickets" padded={false} actions={<Button size="sm" onClick={() => setNewOpen(true)}>New ticket</Button>}>
        {tickets.isLoading ? (
          <Loading />
        ) : (
          <Table head={["Ticket", "Subject", "Updated", "Status"]} empty={!tickets.data?.items.length}>
            {tickets.data?.items.map((t) => (
              <tr key={t._id} className="cursor-pointer hover:bg-slate-50" onClick={() => setOpenTicket(t._id)}>
                <Td className="font-medium text-[#0B1F3A]">{t.ticketNumber}</Td>
                <Td>{t.subject}</Td>
                <Td>{dateTime(t.updatedAt)}</Td>
                <Td><StatusBadge status={t.status} /></Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
      <Card title="Returns" padded={false}>
        <Table head={["Return", "Order", "Items", "Amount", "Status"]} empty={!returns.data?.items.length}>
          {returns.data?.items.map((r) => (
            <tr key={r._id}>
              <Td className="font-medium">{r.returnNumber}</Td>
              <Td><Link className="text-[#0B1F3A] underline" to={`/account/orders/${r.order}`}>{r.orderNumber}</Link></Td>
              <Td className="text-xs">{r.items.map((i) => `${i.name} × ${i.quantity}`).join(", ")}</Td>
              <Td>{inr(r.amount, 2)}</Td>
              <Td><StatusBadge status={r.status} /></Td>
            </tr>
          ))}
        </Table>
      </Card>
      <NewTicketModal open={newOpen} onClose={() => setNewOpen(false)} />
      {openTicket && <TicketThread id={openTicket} onClose={() => setOpenTicket(null)} />}
    </div>
  );
}

function TicketThread({ id, onClose }: { id: string; onClose: () => void }) {
  const { data } = useMyTicketQuery(id);
  const [reply, state] = useReplyTicketMutation();
  const [text, setText] = useState("");
  const t = data?.ticket;
  return (
    <Modal open onClose={onClose} title={t ? `${t.ticketNumber} · ${t.subject}` : "Ticket"} wide
      footer={
        <div className="flex w-full gap-2">
          <Input aria-label="Reply" value={text} onChange={(e) => setText(e.target.value)} placeholder="Write a reply…" />
          <Button loading={state.isLoading} disabled={!text.trim()} onClick={async () => {
            try { await reply({ id, text }).unwrap(); setText(""); } catch (e) { toast.error(errorMessage(e)); }
          }}>Send</Button>
        </div>
      }>
      {!t ? <Loading /> : (
        <div className="space-y-3">
          {t.messages.map((m, i) => (
            <div
              key={i}
              className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm ${
                m.role === "customer"
                  ? "ml-auto bg-m3-primary text-m3-on-primary"
                  : "bg-m3-surface-container text-m3-on-surface"
              }`}
            >
              <p className="whitespace-pre-wrap">{m.text}</p>
              <p className={`mt-1 text-[10px] ${m.role === "customer" ? "text-white/75" : "text-m3-on-surface-variant"}`}>
                {m.role === "customer" ? "You" : "Support"} · {dateTime(m.at)}
              </p>
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}

/* ---------------- profile ---------------- */

export function AccountProfile() {
  const dispatch = useAppDispatch();
  const { data, isLoading } = useGetAccountSummaryQuery();
  const [update, updateState] = useUpdateProfileMutation();
  const [addAddress, addState] = useAddAddressMutation();
  const [updateAddress, editAddressState] = useUpdateAddressMutation();
  const [deleteAddress] = useDeleteAddressMutation();
  const [changePassword, pwState] = useChangePasswordMutation();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [pw, setPw] = useState({ currentPassword: "", newPassword: "", confirmPassword: "" });

  if (isLoading || !data) return <Loading />;
  const u = data.user;
  const currentType = u.business?.type?.trim();
  const typeOptions =
    currentType && !BUSINESS_TYPES.includes(currentType)
      ? [currentType, ...BUSINESS_TYPES]
      : BUSINESS_TYPES;
  const pwTooShort = Boolean(pw.newPassword && pw.newPassword.length < 8);
  const pwMismatch = Boolean(pw.confirmPassword && pw.newPassword !== pw.confirmPassword);

  const saveProfile = async (form: HTMLFormElement) => {
    const f = Object.fromEntries(new FormData(form)) as Record<string, string>;
    if (!f.email?.trim()) delete f.email;
    else f.email = f.email.trim();
    if (f.name !== undefined) f.name = f.name.trim();
    if (f.businessName !== undefined) f.businessName = f.businessName.trim();
    if (f.fssai !== undefined) f.fssai = f.fssai.trim();
    if (f.gstin !== undefined) f.gstin = f.gstin.trim().toUpperCase();
    try {
      const res = await update(f).unwrap();
      dispatch(authActions.updateUser(res.user));
      toast.success("Profile saved");
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <div className="space-y-5">
      <VerificationBanner status={u.verification?.status} note={u.verification?.note} />
      <Card title="Business details">
        <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void saveProfile(e.currentTarget); }}>
          <Field label="Business name"><Input name="businessName" defaultValue={u.business?.name} minLength={2} required /></Field>
          <Field label="Business type">
            <Select name="businessType" defaultValue={currentType ?? ""}>
              {!currentType && <option value="">Select business type</option>}
              {typeOptions.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </Select>
          </Field>
          <Field label="GSTIN" hint="Changing GSTIN or business name sends your account for re-verification."><Input name="gstin" defaultValue={u.business?.gstin} className="uppercase" maxLength={15} /></Field>
          <Field label="FSSAI"><Input name="fssai" defaultValue={u.business?.fssai} maxLength={20} /></Field>
          <Field label="Contact name"><Input name="name" defaultValue={u.name} minLength={2} required /></Field>
          <Field label="Email"><Input name="email" type="email" defaultValue={u.email} /></Field>
          <Field label="Mobile" hint="Contact support to change your login mobile."><Input value={u.phone ?? ""} disabled /></Field>
          <div className="flex items-end"><Button type="submit" loading={updateState.isLoading}>Save details</Button></div>
        </form>
      </Card>

      <Card title="Delivery addresses" actions={!adding && <Button size="sm" variant="tonal" onClick={() => setAdding(true)}>Add address</Button>}>
        {adding && (
          <div className="mb-4 rounded-2xl border border-m3-outline-variant/65 bg-m3-surface-low p-4">
            <AddressForm saving={addState.isLoading} onCancel={() => setAdding(false)} onSubmit={async (a) => {
              try { await addAddress(a).unwrap(); setAdding(false); toast.success("Address added"); } catch (e) { toast.error(errorMessage(e)); }
            }} />
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          {u.addresses.map((a) =>
            editing === a._id ? (
              <div key={a._id} className="rounded-2xl border border-m3-outline-variant/65 bg-m3-surface-low p-4 sm:col-span-2">
                <AddressForm initial={a} saving={editAddressState.isLoading} onCancel={() => setEditing(null)} onSubmit={async (v) => {
                  try { await updateAddress({ _id: a._id, ...v }).unwrap(); setEditing(null); } catch (e) { toast.error(errorMessage(e)); }
                }} />
              </div>
            ) : (
              <div key={a._id} className="rounded-2xl border border-m3-outline-variant/65 bg-m3-surface-low p-4 text-sm">
                <p className="font-semibold text-m3-on-surface">{a.label} {a.isDefault && <span className="text-xs font-semibold text-m3-success">(default)</span>}</p>
                <p className="text-m3-on-surface-variant">{a.line1}{a.line2 ? `, ${a.line2}` : ""}, {a.city}, {a.state} {a.pincode}</p>
                <div className="mt-3 flex gap-2">
                  <Button size="sm" variant="secondary" onClick={() => setEditing(a._id)}>Edit</Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      if (!window.confirm("Delete this address?")) return;
                      try {
                        await deleteAddress(a._id).unwrap();
                        toast.success("Address deleted");
                      } catch (e) {
                        toast.error(errorMessage(e, "Could not delete the address"));
                      }
                    }}
                  >
                    Delete
                  </Button>
                </div>
              </div>
            )
          )}
        </div>
      </Card>

      <Card title="Change password">
        <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" onSubmit={async (e) => {
          e.preventDefault();
          if (pw.newPassword.length < 8) {
            toast.error("New password must be at least 8 characters");
            return;
          }
          if (pw.newPassword !== pw.confirmPassword) {
            toast.error("New passwords do not match");
            return;
          }
          try {
            await changePassword({ currentPassword: pw.currentPassword, newPassword: pw.newPassword, role: "customer" }).unwrap();
            setPw({ currentPassword: "", newPassword: "", confirmPassword: "" });
            toast.success("Password changed");
          } catch (err) {
            toast.error(errorMessage(err));
          }
        }}>
          <Field label="Current password">
            <PasswordInput value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} autoComplete="current-password" required />
          </Field>
          <Field label="New password" error={pwTooShort ? "At least 8 characters" : undefined}>
            <PasswordInput minLength={8} value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} autoComplete="new-password" placeholder="At least 8 characters" required />
          </Field>
          <Field label="Confirm new password" error={pwMismatch ? "Passwords do not match" : undefined}>
            <PasswordInput minLength={8} value={pw.confirmPassword} onChange={(e) => setPw({ ...pw, confirmPassword: e.target.value })} autoComplete="new-password" required />
          </Field>
          <div className="flex items-start sm:pt-[22px]">
            <Button type="submit" loading={pwState.isLoading} disabled={pwTooShort || pwMismatch}>Update password</Button>
          </div>
        </form>
      </Card>
    </div>
  );
}

