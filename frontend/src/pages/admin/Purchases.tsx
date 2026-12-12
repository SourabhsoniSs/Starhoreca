import { useMemo, useRef, useState } from "react";
import { newIdempotencyKey } from "../../lib/idempotency";
import { useSearchParams } from "react-router-dom";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useDebounced } from "../../hooks/useDebounced";
import { date, dateTime, inr } from "../../lib/format";
import { errorMessage } from "../../store/api";
import { useAdminProductsQuery } from "../../store/adminApi";
import {
  usePayablesQuery,
  usePaySupplierMutation,
  usePurchaseQuery,
  usePurchasesQuery,
  usePurchaseStatusMutation,
  useReceivePurchaseMutation,
  useReorderQuery,
  useSavePurchaseMutation,
  useSaveSupplierMutation,
  useSupplierPaymentsQuery,
  useSuppliersQuery,
  useVoidSupplierPaymentMutation,
  type PurchaseOrder,
  type Supplier,
  type SupplierPaymentRow,
} from "../../store/opsApi";
import { VoidDialog } from "./VoidDialog";
import {
  Badge,
  Button,
  Card,
  Checkbox,
  ErrorBox,
  Field,
  FilterBar,
  Input,
  IntInput,
  Loading,
  Modal,
  PageHeader,
  Pager,
  RowActions,
  Select,
  Stat,
  Table,
  Tabs,
  Td,
  Textarea,
  ToolbarField,
} from "../../ui/kit";

type Tab = "orders" | "reorder" | "suppliers" | "payables";

const PO_TONE: Record<string, "gray" | "blue" | "amber" | "green" | "red" | "violet"> = {
  draft: "gray",
  ordered: "blue",
  partial: "amber",
  received: "green",
  closed: "violet",
  cancelled: "red",
};
const PoBadge = ({ status }: { status: string }) => <Badge tone={PO_TONE[status] ?? "gray"}>{status === "partial" ? "part received" : status}</Badge>;
const PayBadge = ({ status }: { status: string }) => <Badge tone={status === "paid" ? "green" : status === "partial" ? "amber" : "gray"}>{status === "partial" ? "part paid" : status}</Badge>;

const lineTotal = (qty: number, cost: number, gst: number) => qty * cost * (1 + gst / 100);
const GST_RATES = [0, 5, 12, 18, 28];

interface Draft {
  _id?: string;
  supplier: string;
  expectedDate: string;
  notes: string;
  items: { product: string; name: string; sku: string; quantity: number; unitCost: number; gstRate: number }[];
}

export default function Purchases() {
  const [params, setParams] = useSearchParams();
  const tab = (params.get("tab") as Tab) || "orders";
  const openId = params.get("open");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [supplierEditing, setSupplierEditing] = useState<Partial<Supplier> | null>(null);
  const [payingSupplier, setPayingSupplier] = useState<string | null>(null);

  const setTab = (t: Tab) => setParams(t === "orders" ? {} : { tab: t });
  const openPo = (id: string | null) => {
    const next = new URLSearchParams(params);
    if (id) next.set("open", id);
    else next.delete("open");
    setParams(next);
  };

  const pageAction =
    tab === "suppliers" ? (
      <Button
        variant="primary"
        onClick={() => setSupplierEditing({ isActive: true, paymentTermsDays: 15, leadTimeDays: 2 })}
      >
        <Plus className="h-4 w-4" /> Add supplier
      </Button>
    ) : tab === "payables" ? (
      <Button variant="primary" onClick={() => setPayingSupplier("")}>
        <Plus className="h-4 w-4" /> Record supplier payment
      </Button>
    ) : (
      <Button
        variant="primary"
        onClick={() => setDraft({ supplier: "", expectedDate: "", notes: "", items: [] })}
      >
        <Plus className="h-4 w-4" /> New purchase order
      </Button>
    );

  return (
    <>
      <PageHeader
        title="Purchases & suppliers"
        sub="Buy stock from suppliers, receive it into inventory at cost, and track what you owe"
        actions={pageAction}
      />
      <Tabs
        value={tab}
        onChange={setTab}
        items={[
          { value: "orders", label: "Purchase orders" },
          { value: "reorder", label: "Reorder suggestions" },
          { value: "suppliers", label: "Suppliers" },
          { value: "payables", label: "Payables & payments" },
        ]}
      />
      {tab === "orders" && <PoList onOpen={openPo} />}
      {tab === "reorder" && <Reorder onDraft={setDraft} />}
      {tab === "suppliers" && <Suppliers initialSearch={params.get("search") ?? ""} onEdit={setSupplierEditing} />}
      {tab === "payables" && <Payables onPay={(id) => setPayingSupplier(id)} />}

      {draft && (
        <PoForm
          draft={draft}
          onClose={() => setDraft(null)}
          onSaved={(id) => {
            setDraft(null);
            openPo(id);
          }}
        />
      )}
      {openId && (
        <PoDetail
          id={openId}
          onClose={() => openPo(null)}
          onEdit={(d) => {
            openPo(null);
            setDraft(d);
          }}
        />
      )}
      {supplierEditing && <SupplierForm supplier={supplierEditing} onClose={() => setSupplierEditing(null)} />}
      {payingSupplier !== null && (
        <PaySupplierModal supplierId={payingSupplier} onClose={() => setPayingSupplier(null)} />
      )}
    </>
  );
}

/* ---------------- purchase order list ---------------- */

function PoList({ onOpen }: { onOpen: (id: string) => void }) {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const query = useDebounced(search.trim());
  const { data, isFetching, error } = usePurchasesQuery({
    page,
    status: status || undefined,
    search: query || undefined,
  });

  return (
    <Card
      padded={false}
      title="Purchase orders"
      toolbar={
        <FilterBar
          left={
            <>
              <Input
                placeholder="PO no., supplier, bill no."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="w-56"
              />
              <Select
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value);
                  setPage(1);
                }}
                className="w-44"
                aria-label="Filter by status"
              >
                <option value="">All statuses</option>
                <option value="draft">Draft</option>
                <option value="ordered,partial">Awaiting goods</option>
                <option value="received">Received</option>
                <option value="closed">Closed short</option>
                <option value="cancelled">Cancelled</option>
              </Select>
            </>
          }
          right={
            data ? (
              <span className="text-xs font-medium tabular-nums text-m3-on-surface-variant">
                {data.total} {data.total === 1 ? "order" : "orders"}
              </span>
            ) : null
          }
        />
      }
    >
      {error ? (
        <ErrorBox message={errorMessage(error)} className="m-5" />
      ) : isFetching && !data ? (
        <Loading />
      ) : (
        <Table
          head={[
            "PO",
            "Supplier",
            "Date",
            "Expected",
            { label: "Ordered value", align: "right" },
            { label: "Received", align: "right" },
            "Payment",
            "Status",
          ]}
          empty={!data?.items.length}
        >
          {data?.items.map((po) => (
            <tr key={po._id} className="cursor-pointer hover:bg-m3-surface-low" onClick={() => onOpen(po._id)}>
              <Td className="font-semibold text-m3-primary">{po.poNumber}</Td>
              <Td>{po.supplierName}</Td>
              <Td className="text-m3-on-surface-variant">{date(po.createdAt)}</Td>
              <Td
                className={
                  po.expectedDate && new Date(po.expectedDate) < new Date() && ["ordered", "partial"].includes(po.status)
                    ? "font-semibold text-m3-error"
                    : "text-m3-on-surface-variant"
                }
              >
                {date(po.expectedDate)}
              </Td>
              <Td align="right" className="tabular-nums">{inr(po.orderedTotal, 2)}</Td>
              <Td align="right" className="tabular-nums">{inr(po.receivedValue, 2)}</Td>
              <Td>{po.receivedValue > 0 ? <PayBadge status={po.paymentStatus} /> : "—"}</Td>
              <Td><PoBadge status={po.status} /></Td>
            </tr>
          ))}
        </Table>
      )}
      {data && <Pager page={data.page} pages={data.pages} onChange={setPage} />}
    </Card>
  );
}

/* ---------------- create / edit PO ---------------- */

function PoForm({ draft, onClose, onSaved }: { draft: Draft; onClose: () => void; onSaved: (id: string) => void }) {
  const [f, setF] = useState(draft);
  const [search, setSearch] = useState("");
  const suppliers = useSuppliersQuery({ active: "true" });
  const productQuery = useDebounced(search.trim());
  const products = useAdminProductsQuery({ search: productQuery || undefined, limit: 12, active: "true" }, { skip: productQuery.length < 2 });
  const [save, state] = useSavePurchaseMutation();
  const total = f.items.reduce((s, i) => s + lineTotal(i.quantity, i.unitCost, i.gstRate), 0);
  const setItem = (idx: number, patch: Partial<Draft["items"][number]>) =>
    setF({ ...f, items: f.items.map((x, j) => (j === idx ? { ...x, ...patch } : x)) });

  const submit = async (status?: "draft" | "ordered") => {
    if (!f.supplier) return toast.error("Choose a supplier");
    if (!f.items.length) return toast.error("Add at least one product");
    try {
      const res = await save({
        _id: f._id,
        supplier: f.supplier,
        expectedDate: f.expectedDate || null,
        notes: f.notes,
        items: f.items.map((i) => ({ product: i.product, quantity: i.quantity, unitCost: i.unitCost, gstRate: i.gstRate })),
        ...(f._id ? {} : { status }),
      }).unwrap();
      toast.success(f._id ? "Purchase order updated" : `Purchase order ${res.po.poNumber} created`);
      onSaved(res.po._id);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={f._id ? "Edit purchase order" : "New purchase order"}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          {f._id ? (
            <Button variant="primary" loading={state.isLoading} onClick={() => submit()}>Save changes</Button>
          ) : (
            <>
              <Button variant="secondary" loading={state.isLoading} onClick={() => submit("draft")}>Save as draft</Button>
              <Button variant="primary" loading={state.isLoading} onClick={() => submit("ordered")}>Save &amp; mark ordered</Button>
            </>
          )}
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Supplier *">
            <Select value={f.supplier} onChange={(e) => setF({ ...f, supplier: e.target.value })}>
              <option value="">Choose…</option>
              {suppliers.data?.items.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
            </Select>
          </Field>
          <Field label="Expected delivery" hint="Blank = today + supplier lead time">
            <Input type="date" value={f.expectedDate} onChange={(e) => setF({ ...f, expectedDate: e.target.value })} />
          </Field>
          <Field label="Notes">
            <Input value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} />
          </Field>
        </div>
        {!suppliers.isLoading && !suppliers.data?.items.length && (
          <p className="text-sm font-medium text-m3-warning">Add a supplier first in the Suppliers tab.</p>
        )}

        <div>
          <Field label="Add product">
            <Input placeholder="Type 2+ letters of name or SKU" value={search} onChange={(e) => setSearch(e.target.value)} />
          </Field>
          {search.trim().length >= 2 && (
            <div className="mt-1.5 max-h-48 overflow-y-auto rounded-2xl bg-m3-surface-lowest m3-elevation-2">
              {products.data?.items.map((p) => (
                <button
                  key={p._id}
                  type="button"
                  className="flex w-full cursor-pointer items-center justify-between px-3.5 py-2 text-left text-sm hover:bg-m3-surface-low"
                  onClick={() => {
                    if (f.items.some((i) => i.product === p._id)) return toast.info("Already on this order");
                    setF({
                      ...f,
                      items: [
                        ...f.items,
                        {
                          product: p._id,
                          name: p.name,
                          sku: p.sku,
                          quantity: Math.max(1, p.lowStockThreshold * 2 - p.stock),
                          unitCost: p.costPrice || 0,
                          gstRate: p.gstRate,
                        },
                      ],
                    });
                    setSearch("");
                  }}
                >
                  <span>
                    {p.name} <span className="text-xs text-m3-on-surface-variant">{p.sku} · {p.packSize}</span>
                  </span>
                  <span className="text-xs text-m3-on-surface-variant">
                    stock {p.stock}
                    {p.costPrice ? ` · cost ${inr(p.costPrice, 2)}` : ""}
                  </span>
                </button>
              ))}
              {products.data && !products.data.items.length && (
                <p className="px-3.5 py-2 text-sm text-m3-on-surface-variant">No match</p>
              )}
            </div>
          )}
        </div>

        <Table
          head={[
            "Product",
            "Qty",
            "Unit cost (excl. GST)",
            "GST",
            { label: "Line total", align: "right" },
            { label: "", align: "right" },
          ]}
          empty={!f.items.length}
        >
          {f.items.map((i, idx) => (
            <tr key={i.product} className="hover:bg-m3-surface-low">
              <Td>
                <p className="font-medium text-m3-on-surface">{i.name}</p>
                <p className="text-xs text-m3-on-surface-variant">{i.sku}</p>
              </Td>
              <Td>
                <IntInput
                  className="w-24"
                  aria-label="Quantity"
                  value={i.quantity}
                  onValueChange={(n) => setItem(idx, { quantity: n })}
                />
              </Td>
              <Td>
                <Input
                  type="number"
                  min={0}
                  step="0.01"
                  className="w-28"
                  value={i.unitCost}
                  onChange={(e) => setItem(idx, { unitCost: Math.max(0, Number(e.target.value) || 0) })}
                />
              </Td>
              <Td>
                <Select className="w-24" value={i.gstRate} onChange={(e) => setItem(idx, { gstRate: Number(e.target.value) })}>
                  {[...new Set([...GST_RATES, i.gstRate])].map((r) => (
                    <option key={r} value={r}>{r}%</option>
                  ))}
                </Select>
              </Td>
              <Td align="right" className="tabular-nums font-medium">{inr(lineTotal(i.quantity, i.unitCost, i.gstRate), 2)}</Td>
              <Td align="right">
                <button
                  type="button"
                  aria-label="Remove line"
                  className="cursor-pointer rounded-full p-1.5 text-m3-on-surface-variant transition-colors hover:bg-m3-error-container/50 hover:text-m3-error"
                  onClick={() => setF({ ...f, items: f.items.filter((_, j) => j !== idx) })}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </Td>
            </tr>
          ))}
        </Table>
        <p className="text-right text-sm text-m3-on-surface-variant">
          Order total incl. GST: <b className="tabular-nums text-m3-primary">{inr(total, 2)}</b>
        </p>
      </div>
    </Modal>
  );
}

/* ---------------- PO detail, receiving, payments ---------------- */

function PoDetail({ id, onClose, onEdit }: { id: string; onClose: () => void; onEdit: (d: Draft) => void }) {
  const { data, isLoading, error } = usePurchaseQuery(id);
  const [setStatus, statusState] = usePurchaseStatusMutation();
  const [mode, setMode] = useState<"view" | "receive" | "pay">("view");
  const po = data?.po;

  const act = async (status: "ordered" | "cancelled" | "closed", confirmText?: string) => {
    if (confirmText && !window.confirm(confirmText)) return;
    try {
      await setStatus({ id, status }).unwrap();
      toast.success("Updated");
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const supplier = po && typeof po.supplier === "object" ? po.supplier : null;
  const balance = po ? po.receivedValue - po.amountPaid : 0;
  const editable = po && ["draft", "ordered"].includes(po.status) && !po.receipts?.length;

  return (
    <Modal open wide onClose={onClose} title={po ? `${po.poNumber} · ${po.supplierName}` : "Purchase order"}>
      {error ? (
        <ErrorBox message={errorMessage(error)} />
      ) : isLoading || !po ? (
        <Loading />
      ) : (
        <div className="space-y-4 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <PoBadge status={po.status} />
            {po.receivedValue > 0 && <PayBadge status={po.paymentStatus} />}
            <span className="text-m3-on-surface-variant">
              Created {date(po.createdAt)} · expected {date(po.expectedDate)}
              {po.dueDate ? ` · payment due ${date(po.dueDate)}` : ""}
            </span>
          </div>
          {supplier && (
            <p className="text-m3-on-surface-variant">
              {supplier.contactName}{" "}
              {supplier.phone && (
                <a className="font-medium text-m3-primary underline" href={`tel:${supplier.phone}`}>
                  {supplier.phone}
                </a>
              )}{" "}
              {supplier.gstin && `· GSTIN ${supplier.gstin}`}
            </p>
          )}
          {po.notes && (
            <p className="rounded-xl bg-m3-surface-low p-3 text-m3-on-surface-variant shadow-2xs">
              {po.notes}
            </p>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Stat label="Ordered (incl. GST)" value={inr(po.orderedTotal, 2)} />
            <Stat label="Received value" value={inr(po.receivedValue, 2)} />
            <Stat label="Balance to pay" value={inr(balance, 2)} tone={balance > 0.009 ? "red" : "green"} />
          </div>

          {mode === "receive" ? (
            <ReceiveForm po={po} onDone={() => setMode("view")} />
          ) : mode === "pay" ? (
            <InlinePoPayForm supplierId={supplier?._id ?? String(po.supplier)} po={po} onDone={() => setMode("view")} />
          ) : (
            <>
              <Table
                head={[
                  "Product",
                  { label: "Ordered", align: "right" },
                  { label: "Received", align: "right" },
                  { label: "Pending", align: "right" },
                  { label: "Unit cost", align: "right" },
                  { label: "GST", align: "right" },
                ]}
              >
                {po.items.map((i) => (
                  <tr key={i._id} className="hover:bg-m3-surface-low">
                    <Td>
                      <p className="font-medium text-m3-on-surface">{i.name}</p>
                      <p className="text-xs text-m3-on-surface-variant">
                        {i.sku}
                        {i.packSize ? ` · ${i.packSize}` : ""}
                      </p>
                    </Td>
                    <Td align="right" className="tabular-nums">{i.quantity}</Td>
                    <Td align="right" className={`tabular-nums ${i.receivedQty >= i.quantity ? "text-m3-success font-medium" : ""}`}>
                      {i.receivedQty}
                    </Td>
                    <Td align="right" className={`tabular-nums ${i.quantity - i.receivedQty > 0 ? "font-semibold" : ""}`}>
                      {Math.max(0, i.quantity - i.receivedQty)}
                    </Td>
                    <Td align="right" className="tabular-nums">{inr(i.unitCost, 2)}</Td>
                    <Td align="right" className="tabular-nums">{i.gstRate}%</Td>
                  </tr>
                ))}
              </Table>
              <div className="flex flex-wrap gap-2">
                {po.status === "draft" && (
                  <Button loading={statusState.isLoading} onClick={() => act("ordered")}>
                    Mark as ordered
                  </Button>
                )}
                {["ordered", "partial"].includes(po.status) && (
                  <Button onClick={() => setMode("receive")}>Receive goods</Button>
                )}
                {balance > 0.009 && (
                  <Button variant="gold" onClick={() => setMode("pay")}>
                    Pay supplier
                  </Button>
                )}
                {editable && (
                  <Button
                    variant="secondary"
                    onClick={() =>
                      onEdit({
                        _id: po._id,
                        supplier: supplier?._id ?? String(po.supplier),
                        expectedDate: po.expectedDate?.slice(0, 10) ?? "",
                        notes: po.notes ?? "",
                        items: po.items.map((i) => ({
                          product: String(i.product),
                          name: i.name,
                          sku: i.sku,
                          quantity: i.quantity,
                          unitCost: i.unitCost,
                          gstRate: i.gstRate,
                        })),
                      })
                    }
                  >
                    Edit
                  </Button>
                )}
                {po.status === "partial" && (
                  <Button
                    variant="secondary"
                    onClick={() => act("closed", "Close this PO? The supplier will not deliver the remaining quantity.")}
                  >
                    Close short
                  </Button>
                )}
                {editable && (
                  <Button variant="danger" onClick={() => act("cancelled", "Cancel this purchase order?")}>
                    Cancel PO
                  </Button>
                )}
              </div>
            </>
          )}

          {!!po.receipts?.length && (
            <Card title="Goods received" padded={false}>
              <Table head={["When", "Bill no.", "Items", { label: "Value", align: "right" }, "By"]}>
                {po.receipts.map((r) => (
                  <tr key={r._id} className="hover:bg-m3-surface-low">
                    <Td className="whitespace-nowrap text-m3-on-surface-variant">{dateTime(r.at)}</Td>
                    <Td>{r.supplierInvoiceNo || "—"}</Td>
                    <Td className="text-xs text-m3-on-surface-variant">
                      {r.lines.map((l) => `${l.name} × ${l.quantity}`).join(", ")}
                    </Td>
                    <Td align="right" className="tabular-nums">{inr(r.value, 2)}</Td>
                    <Td className="text-xs text-m3-on-surface-variant">{r.by?.name ?? "—"}</Td>
                  </tr>
                ))}
              </Table>
            </Card>
          )}
          {!!data.payments.length && (
            <Card title="Payments" padded={false}>
              <Table head={["Paid on", "Number", "Mode", { label: "Applied to this PO", align: "right" }]}>
                {data.payments.map((p) => (
                  <tr key={p._id} className="hover:bg-m3-surface-low">
                    <Td className="text-m3-on-surface-variant">{date(p.paidAt)}</Td>
                    <Td className="font-medium">{p.paymentNumber}</Td>
                    <Td className="capitalize text-m3-on-surface-variant">
                      {p.mode.replace("_", " ")}
                      {p.reference ? ` · ${p.reference}` : ""}
                    </Td>
                    <Td align="right" className="tabular-nums font-medium">
                      {inr(p.allocations.find((a) => a.po === po._id)?.amount ?? 0, 2)}
                    </Td>
                  </tr>
                ))}
              </Table>
            </Card>
          )}
          {!!po.statusHistory?.length && (
            <p className="text-xs text-m3-on-surface-variant">
              History:{" "}
              {po.statusHistory
                .map((h) => `${h.status} ${dateTime(h.at)}${h.by?.name ? ` (${h.by.name})` : ""}`)
                .join(" → ")}
            </p>
          )}
        </div>
      )}
    </Modal>
  );
}

function ReceiveForm({ po, onDone }: { po: PurchaseOrder; onDone: () => void }) {
  const pending = po.items.filter((i) => i.quantity - i.receivedQty > 0);
  const [qty, setQty] = useState<Record<string, string>>(() =>
    Object.fromEntries(pending.map((i) => [i._id, String(i.quantity - i.receivedQty)]))
  );
  const [cost, setCost] = useState<Record<string, string>>(() =>
    Object.fromEntries(pending.map((i) => [i._id, String(i.unitCost)]))
  );
  const [bill, setBill] = useState("");
  const [note, setNote] = useState("");
  const [receive, state] = useReceivePurchaseMutation();

  const lines = pending
    .map((i) => ({ item: i._id, quantity: Math.floor(Number(qty[i._id]) || 0) }))
    .filter((l) => l.quantity > 0);

  const submit = async () => {
    const unitCosts = Object.fromEntries(
      pending
        .filter((i) => Number(cost[i._id]) !== i.unitCost && cost[i._id] !== "")
        .map((i) => [i._id, Number(cost[i._id])])
    );
    try {
      await receive({
        id: po._id,
        lines,
        supplierInvoiceNo: bill || undefined,
        note: note || undefined,
        unitCosts: Object.keys(unitCosts).length ? unitCosts : undefined,
      }).unwrap();
      toast.success("Goods received and added to stock");
      onDone();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <Card title="Receive goods">
      <p className="mb-3 text-xs text-m3-on-surface-variant">
        Enter what actually arrived. Stock goes up now and each product&apos;s average cost is updated. Change the unit cost if the supplier&apos;s bill differs from the PO.
      </p>
      <Table head={["Product", { label: "Pending", align: "right" }, "Received now", "Unit cost on bill"]}>
        {pending.map((i) => (
          <tr key={i._id} className="hover:bg-m3-surface-low">
            <Td>
              <p className="font-medium text-m3-on-surface">{i.name}</p>
              <p className="text-xs text-m3-on-surface-variant">{i.sku}</p>
            </Td>
            <Td align="right" className="tabular-nums">{i.quantity - i.receivedQty}</Td>
            <Td>
              <Input
                type="number"
                min={0}
                max={i.quantity - i.receivedQty}
                className="w-24"
                value={qty[i._id]}
                onChange={(e) => setQty({ ...qty, [i._id]: e.target.value })}
              />
            </Td>
            <Td>
              <Input
                type="number"
                min={0}
                step="0.01"
                className="w-28"
                value={cost[i._id]}
                onChange={(e) => setCost({ ...cost, [i._id]: e.target.value })}
              />
            </Td>
          </tr>
        ))}
      </Table>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Field label="Supplier bill / invoice no.">
          <Input value={bill} onChange={(e) => setBill(e.target.value)} />
        </Field>
        <Field label="Note">
          <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="2 cases damaged, returned to driver" />
        </Field>
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="secondary" onClick={onDone}>Back</Button>
        <Button variant="primary" loading={state.isLoading} disabled={!lines.length} onClick={submit}>
          Receive {lines.reduce((s, l) => s + l.quantity, 0)} units
        </Button>
      </div>
    </Card>
  );
}

function usePaySupplierForm(supplierId: string, po: PurchaseOrder | undefined, onDone: () => void) {
  const suppliers = useSuppliersQuery({}, { skip: Boolean(supplierId) });
  const [supplier, setSupplier] = useState(supplierId);
  const [amount, setAmount] = useState(
    po ? String(Math.max(0, Math.round((po.receivedValue - po.amountPaid) * 100) / 100)) : ""
  );
  const [modeName, setModeName] = useState("bank_transfer");
  const [reference, setReference] = useState("");
  const [paidAt, setPaidAt] = useState(new Date().toLocaleDateString("en-CA"));
  const [note, setNote] = useState("");
  const [pay, state] = usePaySupplierMutation();
  // one key per payment being entered: a double click or retry records it once
  const payKey = useRef(newIdempotencyKey());

  const submit = async () => {
    try {
      await pay({
        idempotencyKey: payKey.current,
        supplier,
        amount: Number(amount),
        mode: modeName,
        reference: reference || undefined,
        note: note || undefined,
        purchaseOrder: po?._id,
        paidAt,
      }).unwrap();
      toast.success("Payment recorded");
      payKey.current = newIdempotencyKey();
      onDone();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return {
    suppliers,
    supplier,
    setSupplier,
    amount,
    setAmount,
    modeName,
    setModeName,
    reference,
    setReference,
    paidAt,
    setPaidAt,
    note,
    setNote,
    state,
    submit,
  };
}

function PaySupplierFields({
  form,
  lockSupplier,
  hasPo,
}: {
  form: ReturnType<typeof usePaySupplierForm>;
  lockSupplier: boolean;
  hasPo: boolean;
}) {
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        {!lockSupplier && (
          <Field label="Supplier *" className="sm:col-span-2">
            <Select value={form.supplier} onChange={(e) => form.setSupplier(e.target.value)}>
              <option value="">Choose…</option>
              {form.suppliers.data?.items.map((s) => (
                <option key={s._id} value={s._id}>
                  {s.name}
                  {s.payable?.balance ? ` (owe ${inr(s.payable.balance)})` : ""}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <Field label="Amount (₹) *">
          <Input type="number" min={0} step="0.01" value={form.amount} onChange={(e) => form.setAmount(e.target.value)} />
        </Field>
        <Field label="Mode">
          <Select value={form.modeName} onChange={(e) => form.setModeName(e.target.value)}>
            <option value="bank_transfer">Bank transfer</option>
            <option value="upi">UPI</option>
            <option value="cheque">Cheque</option>
            <option value="cash">Cash</option>
            <option value="card">Card</option>
          </Select>
        </Field>
        <Field label="Paid on">
          <Input type="date" value={form.paidAt} onChange={(e) => form.setPaidAt(e.target.value)} />
        </Field>
        <Field label="Reference (UTR / cheque no.)">
          <Input value={form.reference} onChange={(e) => form.setReference(e.target.value)} />
        </Field>
        <Field label="Note" className="sm:col-span-2">
          <Input value={form.note} onChange={(e) => form.setNote(e.target.value)} />
        </Field>
      </div>
      <p className="text-xs text-m3-on-surface-variant">
        {hasPo
          ? "Applied to this PO first; any extra settles the supplier's other bills, oldest first."
          : "Settles the supplier's open bills oldest first. Anything extra is kept as an advance."}
      </p>
    </div>
  );
}

function InlinePoPayForm({ supplierId, po, onDone }: { supplierId: string; po: PurchaseOrder; onDone: () => void }) {
  const form = usePaySupplierForm(supplierId, po, onDone);
  return (
    <Card title={`Pay against ${po.poNumber}`}>
      <PaySupplierFields form={form} lockSupplier={Boolean(supplierId)} hasPo />
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="secondary" onClick={onDone}>Back</Button>
        <Button
          variant="primary"
          loading={form.state.isLoading}
          disabled={!form.supplier || !(Number(form.amount) > 0)}
          onClick={form.submit}
        >
          Save payment
        </Button>
      </div>
    </Card>
  );
}

function PaySupplierModal({ supplierId, onClose }: { supplierId: string; onClose: () => void }) {
  const form = usePaySupplierForm(supplierId, undefined, onClose);
  const suppliers = useSuppliersQuery({}, { skip: !supplierId });
  const supplierName = suppliers.data?.items.find((s) => s._id === supplierId)?.name;

  return (
    <Modal
      open
      onClose={onClose}
      title={supplierName ? `Record payment · ${supplierName}` : "Record supplier payment"}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            loading={form.state.isLoading}
            disabled={!form.supplier || !(Number(form.amount) > 0)}
            onClick={form.submit}
          >
            Save payment
          </Button>
        </>
      }
    >
      <PaySupplierFields form={form} lockSupplier={Boolean(supplierId)} hasPo={false} />
    </Modal>
  );
}

/* ---------------- reorder suggestions ---------------- */

function Reorder({ onDraft }: { onDraft: (d: Draft) => void }) {
  const [coverDays, setCoverDays] = useState(21);
  const { data, isFetching, error } = useReorderQuery({ coverDays });
  const [picked, setPicked] = useState<Record<string, number>>({});
  const rows = data?.items ?? [];
  const chosen = rows.filter((r) => picked[r.product._id] !== undefined);

  const createPo = () => {
    const suppliersUsed = [...new Set(chosen.map((r) => r.lastSupplier?._id).filter(Boolean))];
    onDraft({
      supplier: suppliersUsed.length === 1 ? suppliersUsed[0]! : "",
      expectedDate: "",
      notes: "From reorder suggestions",
      items: chosen.map((r) => ({
        product: r.product._id,
        name: r.product.name,
        sku: r.product.sku,
        quantity: Math.max(1, picked[r.product._id] ?? 1),
        unitCost: r.unitCost,
        gstRate: r.product.gstRate,
      })),
    });
    setPicked({});
  };

  return (
    <Card
      padded={false}
      title="Reorder suggestions"
      subtitle="Items at or below their low-stock alert"
      toolbar={
        <FilterBar
          left={
            <ToolbarField label="Stock cover">
              <Select
                value={coverDays}
                onChange={(e) => setCoverDays(Number(e.target.value))}
                className="w-44"
                aria-label="Stock cover"
              >
                {[7, 14, 21, 30, 45].map((d) => (
                  <option key={d} value={d}>
                    Cover {d} days of sales
                  </option>
                ))}
              </Select>
            </ToolbarField>
          }
          right={
            <Button variant="tonal" size="sm" disabled={!chosen.length} onClick={createPo}>
              Create PO from {chosen.length} selected
            </Button>
          }
        />
      }
    >
      {error ? (
        <ErrorBox message={errorMessage(error)} className="m-5" />
      ) : isFetching && !data ? (
        <Loading />
      ) : (
        <Table
          head={[
            "",
            "Product",
            { label: "Stock", align: "right" },
            { label: "Sold (30d)", align: "right" },
            { label: "Days left", align: "right" },
            { label: "On order", align: "right" },
            { label: "Order qty", align: "right" },
            "Last supplier",
            { label: "Last cost", align: "right" },
          ]}
          empty={!rows.length}
        >
          {rows.map((r) => {
            const on = picked[r.product._id] !== undefined;
            return (
              <tr key={r.product._id} className={on ? "bg-m3-primary-container/35" : "hover:bg-m3-surface-low"}>
                <Td>
                  <input
                    type="checkbox"
                    className="h-4 w-4 cursor-pointer accent-m3-primary"
                    aria-label={`Select ${r.product.name}`}
                    checked={on}
                    onChange={(e) => {
                      const next = { ...picked };
                      if (e.target.checked) next[r.product._id] = r.suggested || r.lowStockThreshold || 1;
                      else delete next[r.product._id];
                      setPicked(next);
                    }}
                  />
                </Td>
                <Td>
                  <p className="font-medium text-m3-on-surface">{r.product.name}</p>
                  <p className="text-xs text-m3-on-surface-variant">
                    {r.product.sku}
                    {r.product.packSize ? ` · ${r.product.packSize}` : ""}
                  </p>
                </Td>
                <Td align="right" className={`tabular-nums font-semibold ${r.stock <= 0 ? "text-m3-error" : "text-m3-warning"}`}>
                  {r.stock}
                </Td>
                <Td align="right" className="tabular-nums">
                  <span>{r.sold30d}</span>
                  <p className="text-xs text-m3-on-surface-variant">{r.perDay}/day</p>
                </Td>
                <Td align="right" className="tabular-nums text-m3-on-surface-variant">{r.daysLeft ?? "—"}</Td>
                <Td align="right" className="tabular-nums text-m3-on-surface-variant">{r.onOrder || "—"}</Td>
                <Td align="right" className="tabular-nums">
                  {on ? (
                    <IntInput
                      className="ml-auto w-20"
                      aria-label={`Quantity of ${r.product.name}`}
                      value={picked[r.product._id] ?? 1}
                      onValueChange={(n) => setPicked((prev) => ({ ...prev, [r.product._id]: n }))}
                    />
                  ) : (
                    <span className={r.suggested ? "font-semibold text-m3-on-surface" : "text-m3-on-surface-variant/75"}>
                      {r.suggested || "covered"}
                    </span>
                  )}
                </Td>
                <Td className="text-m3-on-surface-variant">{r.lastSupplier?.name ?? "—"}</Td>
                <Td align="right" className="tabular-nums">{r.unitCost ? inr(r.unitCost, 2) : "—"}</Td>
              </tr>
            );
          })}
        </Table>
      )}
      <p className="bg-m3-surface-low/45 px-5 py-3 text-xs text-m3-on-surface-variant">
        Suggested quantity = enough for the chosen days at the last 30 days&apos; sales rate (at least twice the alert level), minus current stock and what is already on open purchase orders.
      </p>
    </Card>
  );
}

/* ---------------- suppliers ---------------- */

function Suppliers({
  initialSearch,
  onEdit,
}: {
  initialSearch: string;
  onEdit: (s: Partial<Supplier>) => void;
}) {
  const [search, setSearch] = useState(initialSearch);
  const query = useDebounced(search.trim());
  const { data, isFetching, error } = useSuppliersQuery({ search: query || undefined });

  return (
    <Card
      padded={false}
      title="Suppliers"
      toolbar={
        <FilterBar
          left={
            <Input
              placeholder="Search suppliers"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-56"
            />
          }
          right={
            data ? (
              <span className="text-xs font-medium tabular-nums text-m3-on-surface-variant">
                {data.items.length} {data.items.length === 1 ? "supplier" : "suppliers"}
              </span>
            ) : null
          }
        />
      }
    >
      {error ? (
        <ErrorBox message={errorMessage(error)} className="m-5" />
      ) : isFetching && !data ? (
        <Loading />
      ) : (
        <Table
          head={[
            "Supplier",
            "Contact",
            "GSTIN",
            { label: "Terms", align: "right" },
            { label: "Lead time", align: "right" },
            { label: "You owe", align: "right" },
            "Status",
            { label: "Actions", align: "right" },
          ]}
          empty={!data?.items.length}
        >
          {data?.items.map((s) => (
            <tr key={s._id} className="hover:bg-m3-surface-low">
              <Td className="font-medium text-m3-on-surface">{s.name}</Td>
              <Td>
                <p>{s.contactName || "—"}</p>
                {s.phone && <p className="text-xs text-m3-on-surface-variant">{s.phone}</p>}
              </Td>
              <Td className="text-xs text-m3-on-surface-variant">{s.gstin || "—"}</Td>
              <Td align="right" className="tabular-nums text-m3-on-surface-variant">
                {s.paymentTermsDays ? `${s.paymentTermsDays} days` : "On delivery"}
              </Td>
              <Td align="right" className="tabular-nums text-m3-on-surface-variant">{s.leadTimeDays} days</Td>
              <Td
                align="right"
                className={`tabular-nums ${s.payable?.overdue ? "font-semibold text-m3-error" : ""}`}
              >
                {s.payable ? inr(s.payable.balance, 2) : "—"}
              </Td>
              <Td>{s.isActive ? <Badge tone="green">Active</Badge> : <Badge>Inactive</Badge>}</Td>
              <Td align="right">
                <RowActions>
                  <Button size="sm" variant="secondary" onClick={() => onEdit(s)}>
                    Edit
                  </Button>
                </RowActions>
              </Td>
            </tr>
          ))}
        </Table>
      )}
    </Card>
  );
}

function SupplierForm({ supplier, onClose }: { supplier: Partial<Supplier>; onClose: () => void }) {
  const [save, state] = useSaveSupplierMutation();
  const [f, setF] = useState({
    name: supplier.name ?? "",
    contactName: supplier.contactName ?? "",
    phone: supplier.phone ?? "",
    email: supplier.email ?? "",
    gstin: supplier.gstin ?? "",
    address: supplier.address ?? "",
    paymentTermsDays: String(supplier.paymentTermsDays ?? 0),
    leadTimeDays: String(supplier.leadTimeDays ?? 2),
    notes: supplier.notes ?? "",
    isActive: supplier.isActive ?? true,
  });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const submit = async () => {
    try {
      await save({
        _id: supplier._id,
        ...f,
        paymentTermsDays: Number(f.paymentTermsDays) || 0,
        leadTimeDays: Number(f.leadTimeDays) || 0,
      }).unwrap();
      toast.success("Supplier saved");
      onClose();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={supplier._id ? "Edit supplier" : "Add supplier"}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" loading={state.isLoading} onClick={submit}>
            Save
          </Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Business name *" className="sm:col-span-2">
          <Input value={f.name} onChange={set("name")} />
        </Field>
        <Field label="Contact person">
          <Input value={f.contactName} onChange={set("contactName")} />
        </Field>
        <Field label="Phone">
          <Input value={f.phone} onChange={set("phone")} />
        </Field>
        <Field label="Email">
          <Input value={f.email} onChange={set("email")} />
        </Field>
        <Field label="GSTIN">
          <Input
            value={f.gstin}
            onChange={(e) => setF({ ...f, gstin: e.target.value.toUpperCase() })}
            maxLength={15}
            className="uppercase"
          />
        </Field>
        <Field label="Payment terms (days)" hint="0 = pay on delivery">
          <Input type="number" min={0} value={f.paymentTermsDays} onChange={set("paymentTermsDays")} />
        </Field>
        <Field label="Lead time (days)" hint="Order to delivery">
          <Input type="number" min={0} value={f.leadTimeDays} onChange={set("leadTimeDays")} />
        </Field>
        <Field label="Address" className="sm:col-span-2">
          <Textarea rows={2} value={f.address} onChange={set("address")} />
        </Field>
        <Field label="Notes" className="sm:col-span-2">
          <Textarea rows={2} value={f.notes} onChange={set("notes")} />
        </Field>
        <Checkbox
          label="Active"
          hint="Allow creating purchase orders for this supplier"
          checked={f.isActive}
          onChange={(checked) => setF({ ...f, isActive: checked })}
          className="sm:col-span-2"
        />
      </div>
    </Modal>
  );
}

/* ---------------- payables ---------------- */

function Payables({ onPay }: { onPay: (supplierId: string) => void }) {
  const payables = usePayablesQuery();
  const [page, setPage] = useState(1);
  const payments = useSupplierPaymentsQuery({ page });
  const [voidPayment, voidState] = useVoidSupplierPaymentMutation();
  const [voiding, setVoiding] = useState<SupplierPaymentRow | null>(null);
  const totals = payables.data?.totals;
  const rows = useMemo(() => payables.data?.items ?? [], [payables.data]);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Stat label="You owe suppliers" value={inr(totals?.balance ?? 0)} />
        <Stat label="Overdue" value={inr(totals?.overdue ?? 0)} tone={totals?.overdue ? "red" : undefined} />
      </div>

      <Card title="Balance by supplier" padded={false}>
        {payables.error ? (
          <ErrorBox message={errorMessage(payables.error)} className="m-5" />
        ) : payables.isLoading ? (
          <Loading />
        ) : (
          <Table
            head={[
              "Supplier",
              { label: "Billed (received)", align: "right" },
              { label: "Paid", align: "right" },
              { label: "Advance", align: "right" },
              { label: "Balance", align: "right" },
              { label: "Overdue", align: "right" },
              { label: "Actions", align: "right" },
            ]}
            empty={!rows.length}
          >
            {rows.map((r) => (
              <tr key={r.supplier._id} className="hover:bg-m3-surface-low">
                <Td className="font-medium text-m3-on-surface">{r.supplier.name}</Td>
                <Td align="right" className="tabular-nums">{inr(r.billed, 2)}</Td>
                <Td align="right" className="tabular-nums">{inr(r.paid, 2)}</Td>
                <Td align="right" className="tabular-nums text-m3-on-surface-variant">
                  {r.advance ? inr(r.advance, 2) : "—"}
                </Td>
                <Td align="right" className="tabular-nums font-semibold">{inr(r.balance, 2)}</Td>
                <Td align="right" className={`tabular-nums ${r.overdue ? "font-semibold text-m3-error" : "text-m3-on-surface-variant"}`}>
                  {r.overdue ? inr(r.overdue, 2) : "—"}
                </Td>
                <Td align="right">
                  {r.balance > 0 && (
                    <RowActions>
                      <Button size="sm" variant="secondary" onClick={() => onPay(r.supplier._id)}>
                        Pay
                      </Button>
                    </RowActions>
                  )}
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>

      <Card title="Supplier payments" padded={false}>
        {payments.error ? (
          <ErrorBox message={errorMessage(payments.error)} className="m-5" />
        ) : payments.isLoading ? (
          <Loading />
        ) : (
          <Table
            head={[
              "Paid on",
              "Number",
              "Supplier",
              "Mode",
              { label: "Amount", align: "right" },
              "Settled",
              "By",
              { label: "Action", align: "right" },
            ]}
            empty={!payments.data?.items.length}
          >
            {payments.data?.items.map((p) => (
              <tr key={p._id} className={p.voided ? "opacity-60" : "hover:bg-m3-surface-low"}>
                <Td className="text-m3-on-surface-variant">{date(p.paidAt)}</Td>
                <Td className="font-medium">
                  {p.paymentNumber}
                  {p.voided && (
                    <p className="text-xs font-normal text-m3-error">
                      Voided{p.voidReason ? ` · ${p.voidReason}` : ""}
                    </p>
                  )}
                </Td>
                <Td>{typeof p.supplier === "object" ? p.supplier.name : ""}</Td>
                <Td className="capitalize text-m3-on-surface-variant">
                  {p.mode.replace("_", " ")}
                  {p.reference ? ` · ${p.reference}` : ""}
                </Td>
                <Td align="right" className="tabular-nums font-medium">{inr(p.amount, 2)}</Td>
                <Td className="text-xs text-m3-on-surface-variant">
                  {p.allocations.map((a) => `${a.poNumber}: ${inr(a.amount, 2)}`).join(", ") || "—"}
                  {p.unallocated > 0 ? ` · advance ${inr(p.unallocated, 2)}` : ""}
                </Td>
                <Td className="text-xs text-m3-on-surface-variant">{p.recordedBy?.name ?? "—"}</Td>
                <Td align="right">
                  {!p.voided && (
                    <Button size="sm" variant="ghost" onClick={() => setVoiding(p)}>
                      Void
                    </Button>
                  )}
                </Td>
              </tr>
            ))}
          </Table>
        )}
        {payments.data && <Pager page={payments.data.page} pages={payments.data.pages} onChange={setPage} />}
      </Card>
      {voiding && (
        <VoidDialog
          title={`Void ${voiding.paymentNumber}`}
          summary={`${inr(voiding.amount, 2)} to ${typeof voiding.supplier === "object" ? voiding.supplier.name : "this supplier"}. The bills it paid go back to unpaid by that amount. Use this only for a payment recorded by mistake.`}
          loading={voidState.isLoading}
          onClose={() => setVoiding(null)}
          onVoid={async (reason) => {
            try {
              await voidPayment({ id: voiding._id, reason }).unwrap();
              toast.success(`${voiding.paymentNumber} voided`);
              setVoiding(null);
            } catch (e) {
              toast.error(errorMessage(e));
            }
          }}
        />
      )}
    </div>
  );
}
