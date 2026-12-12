import { useRef, useState } from "react";
import { useDebounced } from "../../hooks/useDebounced";
import { newIdempotencyKey } from "../../lib/idempotency";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, ClipboardList, FileText, Package, Phone, X } from "lucide-react";
import { toast } from "sonner";
import { openDocument } from "../../lib/documents";
import { date, dateTime, inr, label } from "../../lib/format";
import { useAppSelector } from "../../store";
import { errorMessage } from "../../store/api";
import { useAccessQuery } from "../../store/opsApi";
import {
  useAdminOrderQuery,
  useAdminOrdersQuery,
  useAssignOrderMutation,
  useBulkOrderStatusMutation,
  useHandoverOrderMutation,
  useGenerateInvoiceMutation,
  useRecordPaymentMutation,
  useSetOrderStatusMutation,
  useStaffQuery,
} from "../../store/adminApi";
import type { Order } from "../../types/api";
import {
  Button,
  Card,
  Checkbox,
  ErrorBox,
  Field,
  FilterBar,
  Input,
  Loading,
  Modal,
  PageHeader,
  Pager,
  RowActions,
  Select,
  StatusBadge,
  Table,
  Tabs,
  Td,
  Textarea,
  ToolbarField,
} from "../../ui/kit";

// Flow: New -> Confirmed (accepted) -> Out for delivery (handed over with invoice) -> Delivered (OTP).
// processing/packed/picked/dispatched only exist on orders from the older step-by-step flow.
const TABS = [
  { value: "", label: "All" },
  { value: "placed", label: "New" },
  { value: "confirmed,processing,packed", label: "To hand over" },
  { value: "picked,dispatched,out_for_delivery", label: "Out for delivery" },
  { value: "delivered", label: "Delivered" },
  { value: "cancelled", label: "Cancelled" },
];

const docError = (e: Error) => toast.error(e.message);

/* ---------------- list ---------------- */

export function OrdersList() {
  const [params, setParams] = useSearchParams();
  const [status, setStatus] = useState(params.get("status") ?? "");
  const [search, setSearch] = useState("");
  // ask the server only once typing pauses, not on every keystroke
  const query = useDebounced(search.trim(), 300);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [picked, setPicked] = useState<Set<string>>(() => new Set());
  const deliveryPerson = params.get("deliveryPerson") ?? undefined;
  const { data, isFetching, error } = useAdminOrdersQuery({
    page,
    status: status || undefined,
    search: query || undefined,
    from: from || undefined,
    to: to || undefined,
    deliveryPerson,
  });
  const [bulk, bulkState] = useBulkOrderStatusMutation();

  const toggle = (id: string) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const allIds = data?.items.map((o) => o._id) ?? [];
  const selectedIds = Array.from(picked);
  const hasFilters = Boolean(status || search || from || to || deliveryPerson);

  const clearDeliveryPerson = () => {
    const next = new URLSearchParams(params);
    next.delete("deliveryPerson");
    setParams(next);
    setPage(1);
    setPicked(new Set());
  };

  const clearFilters = () => {
    setStatus("");
    setSearch("");
    setFrom("");
    setTo("");
    setPage(1);
    setPicked(new Set());
    if (params.has("deliveryPerson") || params.has("status")) {
      setParams({});
    }
  };

  const runBulk = async (next: "confirmed") => {
    try {
      const { results } = await bulk({ ids: selectedIds, status: next }).unwrap();
      const failed = results.filter((r) => !r.ok);
      toast[failed.length ? "warning" : "success"](
        `${results.length - failed.length} updated${failed.length ? `, ${failed.length} skipped (${failed[0]?.error})` : ""}`
      );
      setPicked(new Set());
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <>
      <PageHeader title="Orders" sub="Confirm new orders, hand them over with the invoice, and mark them delivered with the customer's OTP" />
      <Tabs
        value={status}
        onChange={(v) => {
          setStatus(v);
          setPage(1);
          setPicked(new Set());
        }}
        items={TABS.map((t) => {
          const n = t.value ? t.value.split(",").reduce((s, k) => s + (data?.statusCounts?.[k] ?? 0), 0) : undefined;
          return {
            value: t.value,
            label: (
              <>
                {t.label}
                {n ? <span className="ml-1.5 rounded-full bg-m3-surface-container px-2 py-0.5 text-xs text-m3-on-surface">{n}</span> : null}
              </>
            ),
          };
        })}
      />

      {error && <ErrorBox message={errorMessage(error)} className="mb-4" />}

      <Card
        padded={false}
        toolbar={
          <FilterBar
            left={
              <>
                <Input
                  placeholder="Order no., invoice, customer, phone"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  className="w-64"
                  aria-label="Search orders"
                />
                <ToolbarField label="From">
                  <Input
                    type="date"
                    value={from}
                    onChange={(e) => {
                      setFrom(e.target.value);
                      setPage(1);
                    }}
                    className="w-36"
                    aria-label="From date"
                  />
                </ToolbarField>
                <ToolbarField label="To">
                  <Input
                    type="date"
                    value={to}
                    onChange={(e) => {
                      setTo(e.target.value);
                      setPage(1);
                    }}
                    className="w-36"
                    aria-label="To date"
                  />
                </ToolbarField>
                {deliveryPerson && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-m3-secondary-container px-3 py-1 text-xs font-semibold text-m3-on-secondary-container">
                    Delivery filter active
                    <button
                      type="button"
                      onClick={clearDeliveryPerson}
                      className="inline-flex cursor-pointer items-center gap-0.5 underline hover:opacity-80"
                    >
                      Clear
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                )}
              </>
            }
            right={
              <>
                {hasFilters && (
                  <Button size="sm" variant="ghost" onClick={clearFilters}>
                    Clear filters
                  </Button>
                )}
                {data && (
                  <span className="text-xs font-medium tabular-nums text-m3-on-surface-variant">
                    {data.total} orders
                  </span>
                )}
              </>
            }
          />
        }
      >
        {picked.size > 0 && (
          <div className="flex flex-wrap items-center gap-2 bg-m3-secondary-container/60 px-5 py-2.5 text-sm text-m3-on-secondary-container shadow-2xs">
            <b>{picked.size} selected</b>
            <Button size="sm" loading={bulkState.isLoading} onClick={() => runBulk("confirmed")}>
              Confirm
            </Button>
            <Button size="sm" variant="secondary" onClick={() => openDocument("/admin/documents/picking-list", { ids: selectedIds }).catch(docError)}>
              <ClipboardList className="h-3.5 w-3.5" /> Picking list
            </Button>
            <Button size="sm" variant="secondary" onClick={() => openDocument("/admin/documents/packing-slips", { ids: selectedIds }).catch(docError)}>
              <Package className="h-3.5 w-3.5" /> Packing slips
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setPicked(new Set())}>
              Clear
            </Button>
          </div>
        )}
        {isFetching && !data ? (
          <Loading />
        ) : (
          <Table
            head={[
              <input
                key="all"
                type="checkbox"
                className="h-4 w-4 cursor-pointer accent-m3-primary"
                aria-label="Select all"
                checked={allIds.length > 0 && allIds.every((id) => picked.has(id))}
                onChange={(e) => setPicked(e.target.checked ? new Set(allIds) : new Set())}
              />,
              "Order",
              "Customer",
              "Placed",
              { label: "Items", align: "right" },
              { label: "Total", align: "right" },
              "Payment",
              "Status",
              "Delivery",
              { label: "Actions", align: "right" },
            ]}
            empty={!data?.items.length}
          >
            {data?.items.map((o) => (
              <tr key={o._id}>
                <Td>
                  <input
                    type="checkbox"
                    className="h-4 w-4 cursor-pointer accent-m3-primary"
                    checked={picked.has(o._id)}
                    onChange={() => toggle(o._id)}
                    aria-label={`Select ${o.orderNumber}`}
                  />
                </Td>
                <Td>
                  <Link to={`/admin/orders/${o._id}`} className="font-semibold text-m3-primary hover:underline">
                    {o.orderNumber}
                  </Link>
                  {o.invoice?.number && <p className="text-[11px] text-m3-on-surface-variant">{o.invoice.number}</p>}
                </Td>
                <Td>
                  {o.customerSnapshot.businessName || o.customerSnapshot.name}
                  <p className="text-xs text-m3-on-surface-variant">{o.shippingAddress.city}</p>
                </Td>
                <Td className="whitespace-nowrap">{dateTime(o.createdAt)}</Td>
                <Td align="right" className="tabular-nums">
                  {o.items.length}
                </Td>
                <Td align="right" className="font-medium tabular-nums">
                  {inr(o.grandTotal)}
                </Td>
                <Td className="text-xs">
                  {label(o.paymentMode)}
                  <br />
                  <StatusBadge status={o.paymentStatus} />
                </Td>
                <Td>
                  <StatusBadge status={o.status} />
                </Td>
                <Td className="text-xs text-m3-on-surface-variant">{o.deliveryPerson?.name ?? "—"}</Td>
                <Td align="right">
                  <RowActions>
                    <Link
                      to={`/admin/orders/${o._id}`}
                      className="m3-state-layer inline-flex h-8 items-center rounded-full bg-m3-surface-lowest px-3 text-xs font-semibold text-m3-primary shadow-xs transition hover:shadow-sm"
                    >
                      View
                    </Link>
                  </RowActions>
                </Td>
              </tr>
            ))}
          </Table>
        )}
        {data && <Pager page={data.page} pages={data.pages} onChange={setPage} />}
      </Card>
    </>
  );
}

/* ---------------- detail ---------------- */

const ACTION_LABEL: Record<string, string> = {
  confirmed: "Confirm order",
  out_for_delivery: "Hand over to delivery",
  delivered: "Mark delivered",
  cancelled: "Cancel order",
};

/** Steps that open a dialog instead of changing status straight away. */
const DIALOG_STEPS = { cancelled: "cancelled", delivered: "delivered", out_for_delivery: "handover" } as const;

export function OrderDetail() {
  const { id = "" } = useParams();
  const { data, isLoading, error } = useAdminOrderQuery(id);
  const staff = useStaffQuery();
  const [setStatus, statusState] = useSetOrderStatusMutation();
  const [assign] = useAssignOrderMutation();
  const [invoice, invoiceState] = useGenerateInvoiceMutation();
  const [dialog, setDialog] = useState<"cancelled" | "delivered" | "handover" | "payment" | "back" | null>(null);
  const me = useAppSelector((s) => s.auth.admin?.user._id);
  const isOwner = useAccessQuery(me ?? "", { skip: !me }).data?.adminRole === "owner";

  if (isLoading) return <Loading />;
  if (error || !data) return <ErrorBox message={errorMessage(error, "Order not found")} />;
  const o = data.order;
  const customer = typeof o.customer === "object" ? o.customer : null;
  const balance = o.grandTotal - o.amountPaid;

  const move = async (status: string, extra: Record<string, string> = {}) => {
    try {
      await setStatus({ id: o._id, status, ...extra }).unwrap();
      toast.success(`Order ${label(status).toLowerCase()}`);
      setDialog(null);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <>
      <PageHeader
        title={`Order ${o.orderNumber}`}
        sub={
          <>
            Placed {dateTime(o.createdAt)} · <StatusBadge status={o.status} /> · {label(o.paymentMode)}{" "}
            <StatusBadge status={o.paymentStatus} />
          </>
        }
        actions={
          <>
            <Link
              to="/admin/orders"
              className="m3-state-layer inline-flex h-10 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold text-m3-primary hover:bg-m3-surface-low"
            >
              <ArrowLeft className="h-4 w-4" />
              All orders
            </Link>
            <Button variant="secondary" onClick={() => openDocument("/admin/documents/picking-list", { ids: [o._id] }).catch(docError)}>
              <ClipboardList className="h-4 w-4" /> Picking list
            </Button>
            <Button variant="secondary" onClick={() => openDocument("/admin/documents/packing-slips", { ids: [o._id] }).catch(docError)}>
              <Package className="h-4 w-4" /> Packing slip
            </Button>
            {o.invoice?.number ? (
              <Button variant="secondary" onClick={() => openDocument(`/admin/orders/${o._id}/invoice.html`).catch(docError)}>
                <FileText className="h-4 w-4" /> Invoice {o.invoice.number}
              </Button>
            ) : (
              data.canInvoice && (
                <Button
                  variant="secondary"
                  loading={invoiceState.isLoading}
                  onClick={() =>
                    invoice(o._id)
                      .unwrap()
                      .then(() => toast.success("GST invoice generated"))
                      .catch((e) => toast.error(errorMessage(e)))
                  }
                >
                  <FileText className="h-4 w-4" /> Generate GST invoice
                </Button>
              )
            )}
          </>
        }
      />

      {data.nextStatuses.length > 0 && (
        <Card tonal className="mb-5">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="mr-1 text-xs font-semibold uppercase tracking-wide text-m3-on-surface-variant">Next step</span>
            {data.nextStatuses.map((s) =>
              // out for delivery -> confirmed = the delivery failed and the goods come back
              o.status === "out_for_delivery" && s === "confirmed" ? (
                <Button key={s} variant="secondary" onClick={() => setDialog("back")}>
                  Delivery failed: back to warehouse
                </Button>
              ) : s in DIALOG_STEPS ? (
                <Button
                  key={s}
                  variant={s === "cancelled" ? "danger" : "primary"}
                  onClick={() => setDialog(DIALOG_STEPS[s as keyof typeof DIALOG_STEPS])}
                >
                  {ACTION_LABEL[s]}
                </Button>
              ) : (
                <Button key={s} loading={statusState.isLoading} onClick={() => move(s)}>
                  {ACTION_LABEL[s] ?? label(s)}
                </Button>
              )
            )}
          </div>
          {o.status === "out_for_delivery" && (
            <p className="mt-3 text-xs text-m3-on-surface-variant">
              With {o.deliveryPerson?.name ?? "the delivery person"}. Once the goods are delivered, the customer gives them the
              6-digit OTP from their order page; enter it under Mark delivered.
            </p>
          )}
        </Card>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-5">
          <Card title="Items" padded={false}>
            <Table
              head={[
                "Item",
                "Bin",
                { label: "Qty", align: "right" },
                { label: "Rate", align: "right" },
                { label: "Taxable", align: "right" },
                { label: "GST", align: "right" },
                { label: "Amount", align: "right" },
              ]}
            >
              {o.items.map((i) => (
                <tr key={i._id}>
                  <Td>
                    <p className="font-medium text-m3-on-surface">{i.name}</p>
                    <p className="text-xs text-m3-on-surface-variant">
                      {i.sku} · {i.packSize} · HSN {i.hsn || "—"}
                      {i.priceSource && i.priceSource !== "base" ? ` · ${i.priceSource} price` : ""}
                      {i.returnedQty ? ` · ${i.returnedQty} returned` : ""}
                    </p>
                  </Td>
                  <Td className="text-m3-on-surface-variant">{i.binLocation || "—"}</Td>
                  <Td align="right" className="tabular-nums">
                    {i.quantity}
                  </Td>
                  <Td align="right" className="tabular-nums">
                    {inr(i.unitPrice, 2)}
                  </Td>
                  <Td align="right" className="tabular-nums">
                    {inr(i.taxableValue, 2)}
                  </Td>
                  <Td align="right" className="whitespace-nowrap text-xs tabular-nums">
                    {i.gstRate}% · {inr(i.cgst + i.sgst + i.igst, 2)}
                  </Td>
                  <Td align="right" className="font-medium tabular-nums">
                    {inr(i.lineTotal, 2)}
                  </Td>
                </tr>
              ))}
            </Table>
            <div className="mx-5 mb-5 mt-3 grid gap-1 rounded-xl bg-m3-surface-low/65 p-4 text-sm sm:ml-auto sm:w-72">
              <Row k="Items" v={inr(o.subtotal, 2)} />
              <Row k="Delivery" v={inr(o.deliveryFee, 2)} />
              <Row k="Taxable" v={inr(o.taxableTotal, 2)} />
              {o.interState ? (
                <Row k="IGST" v={inr(o.igstTotal, 2)} />
              ) : (
                <>
                  <Row k="CGST" v={inr(o.cgstTotal, 2)} />
                  <Row k="SGST" v={inr(o.sgstTotal, 2)} />
                </>
              )}
              <Row k="Round off" v={inr(o.roundOff, 2)} />
              <div className="mt-1 flex justify-between pt-1.5 font-bold text-m3-primary">
                <span>Total</span>
                <span className="tabular-nums">{inr(o.grandTotal)}</span>
              </div>
            </div>
          </Card>

          <Card
            title="Payments"
            padded={false}
            actions={
              o.status !== "cancelled" &&
              balance > 0 && (
                <Button size="sm" onClick={() => setDialog("payment")}>
                  Record payment
                </Button>
              )
            }
          >
            <div className={`grid grid-cols-1 gap-3 p-5 text-sm sm:grid-cols-3 ${data.payments.length > 0 ? "bg-m3-surface-low/45" : ""}`}>
              <div>
                <p className="text-xs text-m3-on-surface-variant">Total</p>
                <b className="tabular-nums text-m3-on-surface">{inr(o.grandTotal)}</b>
              </div>
              <div>
                <p className="text-xs text-m3-on-surface-variant">Received</p>
                <b className="tabular-nums text-m3-success">{inr(o.amountPaid, 2)}</b>
              </div>
              <div>
                <p className="text-xs text-m3-on-surface-variant">Balance{o.dueDate ? ` · due ${date(o.dueDate)}` : ""}</p>
                <b className={`tabular-nums ${balance > 0 ? "text-m3-error" : "text-m3-on-surface"}`}>{inr(balance, 2)}</b>
              </div>
            </div>
            {data.payments.length > 0 && (
              <Table head={["Receipt", "Date", "Mode", { label: "Amount", align: "right" }, "Status"]}>
                {data.payments.map((p) => (
                  <tr key={p._id}>
                    <Td className="font-medium">{p.receiptNumber}</Td>
                    <Td className="whitespace-nowrap">{date(p.createdAt)}</Td>
                    <Td>
                      {label(p.mode)}
                      {p.reference ? ` · ${p.reference}` : ""}
                    </Td>
                    <Td align="right" className="tabular-nums">
                      {/* an advance can settle the same order in several parts: add them all up */}
                      {inr(
                        p.allocations.some((a) => a.order === o._id)
                          ? p.allocations.filter((a) => a.order === o._id).reduce((s, a) => s + a.amount, 0)
                          : p.amount,
                        2
                      )}
                    </Td>
                    <Td>
                      <StatusBadge status={p.status} />
                    </Td>
                  </tr>
                ))}
              </Table>
            )}
          </Card>

          <Card title="Timeline">
            <ol className="space-y-2 text-sm">
              {o.statusHistory?.map((h, i) => (
                <li key={i} className="flex gap-3">
                  <span className="w-32 shrink-0 text-xs text-m3-on-surface-variant">{dateTime(h.at)}</span>
                  <span>
                    <StatusBadge status={h.status} />{" "}
                    {typeof h.by === "object" && h.by ? <span className="text-xs text-m3-on-surface-variant">by {h.by.name}</span> : null}{" "}
                    {h.note && <span className="text-m3-on-surface">— {h.note}</span>}
                  </span>
                </li>
              ))}
            </ol>
          </Card>
        </div>

        <div className="min-w-0 space-y-5">
          <Card title="Customer">
            <p className="font-semibold text-m3-on-surface">{o.customerSnapshot.businessName}</p>
            <p className="text-sm text-m3-on-surface">{o.customerSnapshot.name}</p>
            <p className="mt-1 text-sm">
              <a className="inline-flex items-center gap-1 text-m3-primary underline" href={`tel:${o.customerSnapshot.phone}`}>
                <Phone className="h-3.5 w-3.5" />
                {o.customerSnapshot.phone}
              </a>
            </p>
            <p className="mt-1.5 text-xs text-m3-on-surface-variant">GSTIN: {o.customerSnapshot.gstin || "Unregistered"}</p>
            {customer?.credit?.limit ? (
              <p className="mt-1 text-xs text-m3-on-surface-variant">
                Credit limit {inr(customer.credit.limit)} · {customer.credit.termsDays} days
              </p>
            ) : null}
          </Card>
          <Card title="Ship to">
            <p className="text-sm text-m3-on-surface">
              {o.shippingAddress.line1}
              {o.shippingAddress.line2 ? `, ${o.shippingAddress.line2}` : ""}
              <br />
              {o.shippingAddress.landmark && (
                <>
                  {o.shippingAddress.landmark}
                  <br />
                </>
              )}
              {o.shippingAddress.city}, {o.shippingAddress.state} {o.shippingAddress.pincode}
            </p>
            <p className="mt-1.5 text-xs text-m3-on-surface-variant">
              Receiver: {o.shippingAddress.contactName} {o.shippingAddress.contactPhone}
            </p>
            <p className="mt-1 text-xs text-m3-on-surface-variant">Slot: {o.deliverySlot || "—"}</p>
            {o.notes && (
              <p className="mt-2.5 rounded-xl bg-m3-warning-container p-2.5 text-xs font-medium text-m3-on-warning-container">
                Note: {o.notes}
              </p>
            )}
          </Card>
          <Card title="Delivery person">
            <Select
              value={o.deliveryPerson?._id ?? ""}
              disabled={["delivered", "cancelled"].includes(o.status)}
              onChange={(e) =>
                assign({ id: o._id, deliveryPerson: e.target.value || null })
                  .unwrap()
                  .then(() => toast.success("Assignment saved"))
                  .catch((err) => toast.error(errorMessage(err)))
              }
            >
              <option value="">Not assigned</option>
              {staff.data?.items
                .filter((s) => s.isActive || s._id === o.deliveryPerson?._id)
                .map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.name} ({s.activeOrders} active)
                  </option>
                ))}
            </Select>
            {o.proofOfDelivery?.at && (
              <p className="mt-2.5 text-xs text-m3-on-surface-variant">
                Delivered {dateTime(o.proofOfDelivery.at)} ·{" "}
                {o.proofOfDelivery.method === "otp"
                  ? "OTP verified"
                  : o.proofOfDelivery.method === "override"
                    ? "confirmed by owner without OTP"
                    : "manual confirmation"}
                {o.proofOfDelivery.receivedBy ? ` · received by ${o.proofOfDelivery.receivedBy}` : ""}
                {o.proofOfDelivery.note ? ` · ${o.proofOfDelivery.note}` : ""}
              </p>
            )}
          </Card>
          {data.returns.length > 0 && (
            <Card title="Returns">
              <div className="space-y-1.5">
                {data.returns.map((r) => (
                  <p key={r._id} className="flex items-center justify-between text-sm">
                    <span className="font-medium text-m3-on-surface">{r.returnNumber}</span>
                    <StatusBadge status={r.status} />
                  </p>
                ))}
              </div>
              <Link to="/admin/support?tab=returns" className="mt-3 inline-block text-xs font-semibold text-m3-primary underline">
                Manage returns
              </Link>
            </Card>
          )}
        </div>
      </div>

      {dialog === "back" && (
        <ReasonDialog
          title="Delivery failed: back to warehouse"
          cta="Move back to warehouse"
          hint="Why was it not delivered? The order can be handed over again later with the same invoice."
          minLength={5}
          loading={statusState.isLoading}
          onClose={() => setDialog(null)}
          onSubmit={(note) => move("confirmed", { note })}
        />
      )}
      {dialog === "cancelled" && (
        <ReasonDialog
          title="Cancel order"
          cta="Cancel order"
          danger
          loading={statusState.isLoading}
          onClose={() => setDialog(null)}
          onSubmit={(note) => move("cancelled", { note })}
        />
      )}
      {dialog === "delivered" && (
        <DeliverDialog
          isOwner={isOwner}
          loading={statusState.isLoading}
          onClose={() => setDialog(null)}
          onSubmit={(v) => move("delivered", v)}
        />
      )}
      {dialog === "handover" && (
        <HandoverDialog
          order={o}
          staff={(staff.data?.items ?? []).filter((s) => s.isActive)}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === "payment" && <PaymentDialog order={o} onClose={() => setDialog(null)} />}
    </>
  );
}

const Row = ({ k, v }: { k: string; v: string }) => (
  <div className="flex justify-between text-m3-on-surface-variant">
    <span>{k}</span>
    <span className="tabular-nums">{v}</span>
  </div>
);

function ReasonDialog({
  title,
  cta,
  danger,
  loading,
  onClose,
  onSubmit,
  hint = "Reason (stock is returned to inventory)",
  minLength = 2,
}: {
  title: string;
  cta: string;
  hint?: string;
  minLength?: number;
  danger?: boolean;
  loading?: boolean;
  onClose: () => void;
  onSubmit: (note: string) => void;
}) {
  const [note, setNote] = useState("");
  return (
    <Modal
      open
      onClose={onClose}
      title={title}
      footer={
        <>
          <Button variant="secondary" disabled={loading} onClick={onClose}>
            Cancel
          </Button>
          <Button variant={danger ? "danger" : "primary"} loading={loading} disabled={note.trim().length < minLength} onClick={() => onSubmit(note)}>
            {cta}
          </Button>
        </>
      }
    >
      <Field label={hint}>
        <Textarea value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
    </Modal>
  );
}

/**
 * Hand-over: pick the delivery person; the server issues the GST invoice and marks the order
 * out for delivery. The invoice and packing slip open in new tabs for printing.
 */
function HandoverDialog({ order, staff, onClose }: { order: Order; staff: { _id: string; name: string; activeOrders: number }[]; onClose: () => void }) {
  const [handover, state] = useHandoverOrderMutation();
  const [person, setPerson] = useState(order.deliveryPerson?._id ?? "");
  const [print, setPrint] = useState(true);

  const submit = async () => {
    // open the print tabs now, while the click still counts, or the browser blocks them
    const invoiceTab = print ? window.open("", "_blank") : null;
    const slipTab = print ? window.open("", "_blank") : null;
    try {
      await handover({ id: order._id, deliveryPerson: person }).unwrap();
    } catch (e) {
      invoiceTab?.close();
      slipTab?.close();
      toast.error(errorMessage(e));
      return;
    }
    toast.success(`Order handed over to ${staff.find((s) => s._id === person)?.name ?? "delivery"}`);
    onClose();
    if (print) {
      openDocument(`/admin/orders/${order._id}/invoice.html`, undefined, invoiceTab).catch(docError);
      openDocument("/admin/documents/packing-slips", { ids: [order._id] }, slipTab).catch(docError);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={`Hand over ${order.orderNumber}`}
      footer={
        <>
          <Button variant="secondary" disabled={state.isLoading} onClick={onClose}>
            Cancel
          </Button>
          <Button loading={state.isLoading} disabled={!person} onClick={submit}>
            Hand over
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <p className="text-sm text-m3-on-surface-variant">
          The GST invoice is created now and the order is marked out for delivery. The customer gets their delivery OTP on their
          order page.
        </p>
        <Field label="Delivery person *">
          <Select value={person} onChange={(e) => setPerson(e.target.value)}>
            <option value="">Choose…</option>
            {staff.map((s) => (
              <option key={s._id} value={s._id}>
                {s.name} ({s.activeOrders} active)
              </option>
            ))}
          </Select>
        </Field>
        {!staff.length && (
          <p className="text-xs text-m3-error">
            No active delivery people. Add one under <Link to="/admin/delivery" className="underline">Delivery team</Link>.
          </p>
        )}
        <Checkbox label="Print the invoice and packing slip to give with the goods" checked={print} onChange={setPrint} />
      </div>
    </Modal>
  );
}

/** Proof of delivery is the customer's OTP; only an owner can confirm without it, giving a reason. */
function DeliverDialog({
  isOwner,
  loading,
  onClose,
  onSubmit,
}: {
  isOwner: boolean;
  loading?: boolean;
  onClose: () => void;
  onSubmit: (v: Record<string, string>) => void;
}) {
  const [otp, setOtp] = useState("");
  const [receivedBy, setReceivedBy] = useState("");
  const [override, setOverride] = useState(false);
  const [reason, setReason] = useState("");
  const ready = override ? reason.trim().length >= 5 : otp.length === 6 || otp.length === 4; // 6 digits; orders placed before the change have 4
  return (
    <Modal
      open
      onClose={onClose}
      title="Confirm delivery"
      footer={
        <>
          <Button variant="secondary" disabled={loading} onClick={onClose}>
            Cancel
          </Button>
          <Button
            loading={loading}
            disabled={!ready}
            onClick={() =>
              onSubmit({
                ...(override ? { note: reason.trim() } : { otp }),
                ...(receivedBy ? { receivedBy } : {}),
              })
            }
          >
            Mark delivered
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <p className="text-sm text-m3-on-surface-variant">
          The customer gives the 6-digit OTP from their order page to the delivery person once they receive the goods. Enter
          the OTP the delivery person tells you.
        </p>
        {!override && (
          <Field label="Customer's delivery OTP *">
            <Input
              value={otp}
              maxLength={6}
              inputMode="numeric"
              autoFocus
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
              className="text-lg tracking-[0.4em]"
            />
          </Field>
        )}
        <Field label="Received by">
          <Input value={receivedBy} onChange={(e) => setReceivedBy(e.target.value)} placeholder="Name of the person who took the goods" />
        </Field>
        {isOwner && (
          <>
            <Checkbox label="Customer cannot give the OTP (owner confirms without it)" checked={override} onChange={setOverride} />
            {override && (
              <Field label="Reason *" hint="Saved on the order and in the audit log.">
                <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Customer's phone was off; manager signed the invoice copy" />
              </Field>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}

function PaymentDialog({ order, onClose }: { order: Order; onClose: () => void }) {
  const [record, state] = useRecordPaymentMutation();
  // one key per receipt being entered: a double click or retry records it once
  const paymentKey = useRef(newIdempotencyKey());
  const [amount, setAmount] = useState(String(Math.round((order.grandTotal - order.amountPaid) * 100) / 100));
  const [mode, setMode] = useState("cash");
  const [reference, setReference] = useState("");
  const customerId = typeof order.customer === "object" ? order.customer._id : order.customer;
  const submit = async () => {
    try {
      await record({ customer: customerId, order: order._id, amount: Number(amount), mode, reference: reference || undefined, idempotencyKey: paymentKey.current }).unwrap();
      toast.success("Payment recorded");
      onClose();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={`Record payment · ${order.orderNumber}`}
      footer={
        <>
          <Button variant="secondary" disabled={state.isLoading} onClick={onClose}>
            Cancel
          </Button>
          <Button loading={state.isLoading} disabled={!(Number(amount) > 0)} onClick={submit}>
            Save
          </Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Amount ₹" hint="Anything above this order's balance goes to older dues, then to advance.">
          <Input type="number" min={0} value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
        <Field label="Mode">
          <Select value={mode} onChange={(e) => setMode(e.target.value)}>
            <option value="cash">Cash</option>
            <option value="upi">UPI</option>
            <option value="bank_transfer">Bank transfer</option>
            <option value="cheque">Cheque</option>
            <option value="card">Card</option>
          </Select>
        </Field>
        <Field label="Reference" className="sm:col-span-2">
          <Input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="UTR / cheque no." />
        </Field>
      </div>
    </Modal>
  );
}

/* ---------------- invoices ---------------- */

export function Invoices() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const query = useDebounced(search.trim(), 300);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const { data, isFetching, error } = useAdminOrdersQuery({
    page,
    invoiced: "true",
    search: query || undefined,
    from: from || undefined,
    to: to || undefined,
  });

  const hasFilters = Boolean(search || from || to);

  return (
    <>
      <PageHeader title="GST invoices" sub="Invoices are numbered per financial year and created automatically on dispatch (or manually from an order)." />

      {error && <ErrorBox message={errorMessage(error)} className="mb-4" />}

      <Card
        padded={false}
        toolbar={
          <FilterBar
            left={
              <>
                <Input
                  placeholder="Invoice, order, customer"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  className="w-64"
                  aria-label="Search invoices"
                />
                <ToolbarField label="From">
                  <Input
                    type="date"
                    value={from}
                    onChange={(e) => {
                      setFrom(e.target.value);
                      setPage(1);
                    }}
                    className="w-36"
                    aria-label="From date"
                  />
                </ToolbarField>
                <ToolbarField label="To">
                  <Input
                    type="date"
                    value={to}
                    onChange={(e) => {
                      setTo(e.target.value);
                      setPage(1);
                    }}
                    className="w-36"
                    aria-label="To date"
                  />
                </ToolbarField>
              </>
            }
            right={
              <>
                {hasFilters && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setSearch("");
                      setFrom("");
                      setTo("");
                      setPage(1);
                    }}
                  >
                    Clear filters
                  </Button>
                )}
                {data && (
                  <span className="text-xs font-medium tabular-nums text-m3-on-surface-variant">
                    {data.total} {data.total === 1 ? "invoice" : "invoices"}
                  </span>
                )}
              </>
            }
          />
        }
      >
        {isFetching && !data ? (
          <Loading />
        ) : (
          <Table
            head={[
              "Invoice",
              "Date",
              "Customer",
              "GSTIN",
              { label: "Taxable", align: "right" },
              { label: "GST", align: "right" },
              { label: "Total", align: "right" },
              "Payment",
              { label: "Action", align: "right" },
            ]}
            empty={!data?.items.length}
          >
            {data?.items.map((o) => (
              <tr key={o._id}>
                <Td className="font-semibold text-m3-on-surface">
                  {o.invoice?.number}
                  <p className="text-xs font-normal">
                    <Link to={`/admin/orders/${o._id}`} className="text-m3-primary hover:underline">
                      {o.orderNumber}
                    </Link>
                  </p>
                </Td>
                <Td className="whitespace-nowrap">{date(o.invoice?.date)}</Td>
                <Td>{o.customerSnapshot.businessName || o.customerSnapshot.name}</Td>
                <Td className="text-xs text-m3-on-surface-variant">{o.customerSnapshot.gstin || "B2C"}</Td>
                <Td align="right" className="tabular-nums">
                  {inr(o.taxableTotal, 2)}
                </Td>
                <Td align="right" className="tabular-nums">
                  {inr(o.cgstTotal + o.sgstTotal + o.igstTotal, 2)}
                </Td>
                <Td align="right" className="font-medium tabular-nums">
                  {inr(o.grandTotal)}
                </Td>
                <Td>
                  <StatusBadge status={o.paymentStatus} />
                </Td>
                <Td align="right">
                  <RowActions>
                    <Button size="sm" variant="secondary" onClick={() => openDocument(`/admin/orders/${o._id}/invoice.html`).catch(docError)}>
                      Print
                    </Button>
                  </RowActions>
                </Td>
              </tr>
            ))}
          </Table>
        )}
        {data && <Pager page={data.page} pages={data.pages} onChange={setPage} />}
      </Card>
    </>
  );
}
