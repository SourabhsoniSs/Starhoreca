import { useMemo, useRef, useState } from "react";
import { newIdempotencyKey } from "../../lib/idempotency";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { useDebounced } from "../../hooks/useDebounced";
import { date, downloadCsv, inr, label } from "../../lib/format";
import { errorMessage } from "../../store/api";
import {
  useAdminCustomersQuery,
  useAdminPaymentsQuery,
  useAgeingQuery,
  useConfirmPaymentMutation,
  useDuesQuery,
  useRecordPaymentMutation,
  useRejectPaymentMutation,
  useVoidPaymentMutation,
} from "../../store/adminApi";
import { VoidDialog } from "./VoidDialog";
import type { Payment } from "../../types/api";
import {
  Badge,
  Button,
  Card,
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
  Stat,
  StatusBadge,
  Table,
  Tabs,
  Td,
  Textarea,
  ToolbarField,
} from "../../ui/kit";

type FinanceTab = "dues" | "pending" | "payments";
const FINANCE_TABS: FinanceTab[] = ["dues", "pending", "payments"];

export default function Finance() {
  const [params, setParams] = useSearchParams();
  const raw = params.get("tab") as FinanceTab | null;
  const tab: FinanceTab = raw && FINANCE_TABS.includes(raw) ? raw : "dues";
  const setTab = (t: FinanceTab) => setParams(t === "dues" ? {} : { tab: t }, { replace: true });
  const pendingCount = useAdminPaymentsQuery({ status: "pending", limit: 1 }).data?.pending.count ?? 0;
  const [recording, setRecording] = useState<{ id: string; name: string } | "pick" | null>(null);
  return (
    <>
      <PageHeader
        title="Payments & dues"
        sub="Outstanding balances, credit limits and money received"
        actions={
          <Button variant="primary" onClick={() => setRecording("pick")}>
            Record payment
          </Button>
        }
      />
      <Tabs
        value={tab}
        onChange={setTab}
        items={[
          { value: "dues", label: "Outstanding dues" },
          { value: "pending", label: pendingCount ? `To reconcile (${pendingCount})` : "To reconcile" },
          { value: "payments", label: "Payments received" },
        ]}
      />
      {tab === "dues" ? (
        <Dues onRecord={(id, name) => setRecording({ id, name })} />
      ) : tab === "pending" ? (
        <PendingPayments />
      ) : (
        <Payments />
      )}
      {recording && <RecordModal preset={recording === "pick" ? null : recording} onClose={() => setRecording(null)} />}
    </>
  );
}

function Dues({ onRecord }: { onRecord: (id: string, name: string) => void }) {
  const { data, isLoading, error } = useDuesQuery();
  const ageing = useAgeingQuery();
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => {
    const items = data?.items ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (r) =>
        (r.customer.business?.name ?? "").toLowerCase().includes(q) ||
        r.customer.name.toLowerCase().includes(q) ||
        (r.customer.phone ?? "").toLowerCase().includes(q)
    );
  }, [data?.items, search]);

  if (isLoading) return <Loading />;
  if (error || !data) return <ErrorBox message={errorMessage(error)} />;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Total receivable" value={inr(data.totals.due - data.totals.advance)} />
        <Stat label="Overdue" value={inr(data.totals.overdue)} tone={data.totals.overdue ? "red" : undefined} />
        <Stat label="Advances held" value={inr(data.totals.advance)} tone="green" />
        <Stat label="Customers with dues" value={data.items.filter((r) => r.net > 0).length} />
      </div>
      {ageing.error ? (
        <ErrorBox message={errorMessage(ageing.error)} />
      ) : (
        ageing.data && (
          <Card title="Ageing (days since invoice)">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {Object.entries(ageing.data.buckets).map(([k, v]) => (
                <div key={k} className="rounded-2xl bg-m3-surface-low p-3.5 text-center">
                  <p className="text-xs font-medium text-m3-on-surface-variant">{k} days</p>
                  <b className="mt-1 block font-display text-lg tabular-nums text-m3-primary">{inr(v)}</b>
                </div>
              ))}
            </div>
          </Card>
        )
      )}
      <Card
        padded={false}
        title="By customer"
        actions={
          <Button
            size="sm"
            variant="secondary"
            disabled={!filtered.length}
            onClick={() =>
              downloadCsv(
                "dues.csv",
                filtered.map((r) => ({
                  customer: r.customer.business?.name || r.customer.name,
                  phone: r.customer.phone,
                  due: r.due,
                  overdue: r.overdue,
                  advance: r.advance,
                  net: r.net,
                  creditLimit: r.creditLimit,
                }))
              )
            }
          >
            Export CSV
          </Button>
        }
        toolbar={
          <FilterBar
            left={
              <>
                <Input
                  placeholder="Search customer or phone"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-72 max-w-full"
                  aria-label="Search customers with dues"
                />
                {search && (
                  <Button size="sm" variant="ghost" onClick={() => setSearch("")}>
                    Clear
                  </Button>
                )}
              </>
            }
            right={
              <span className="text-xs font-medium text-m3-on-surface-variant tabular-nums">
                {filtered.length === data.items.length
                  ? `${data.items.length} customer${data.items.length === 1 ? "" : "s"}`
                  : `${filtered.length} of ${data.items.length} customers`}
              </span>
            }
          />
        }
      >
        <Table
          head={[
            "Customer",
            { label: "Open orders", align: "right" },
            { label: "Due", align: "right" },
            { label: "Overdue", align: "right" },
            { label: "Advance", align: "right" },
            { label: "Net", align: "right" },
            { label: "Credit limit", align: "right" },
            { label: "Action", align: "right" },
          ]}
          empty={!filtered.length}
          emptyText={search ? "No matching customers with dues." : undefined}
        >
          {filtered.map((r) => (
            <tr key={r.customer._id}>
              <Td className="font-medium text-m3-on-surface">
                {r.customer.business?.name || r.customer.name}
                <p className="text-xs text-m3-on-surface-variant">{r.customer.phone}</p>
              </Td>
              <Td align="right" className="tabular-nums">
                {r.openOrders}
              </Td>
              <Td align="right" className="tabular-nums">
                {inr(r.due)}
              </Td>
              <Td align="right" className={`tabular-nums ${r.overdue ? "font-semibold text-m3-error" : ""}`}>
                {inr(r.overdue)}
              </Td>
              <Td align="right" className="tabular-nums">
                {inr(r.advance)}
              </Td>
              <Td align="right" className="font-semibold tabular-nums">
                {inr(r.net)}
              </Td>
              <Td align="right" className="tabular-nums">
                <div className="inline-flex items-center justify-end gap-1.5">
                  <span>{r.creditLimit ? inr(r.creditLimit) : "—"}</span>
                  {r.overLimit && <Badge tone="red">Over limit</Badge>}
                </div>
              </Td>
              <Td align="right">
                <RowActions>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => onRecord(r.customer._id, r.customer.business?.name || r.customer.name)}
                  >
                    Receive
                  </Button>
                </RowActions>
              </Td>
            </tr>
          ))}
        </Table>
      </Card>
    </div>
  );
}

function Payments() {
  const [page, setPage] = useState(1);
  const [mode, setMode] = useState("");
  const { data, isFetching, error } = useAdminPaymentsQuery({ page, mode: mode || undefined });
  const [voidPayment, voidState] = useVoidPaymentMutation();
  const [voiding, setVoiding] = useState<Payment | null>(null);

  const onVoid = async (reason: string) => {
    if (!voiding) return;
    try {
      await voidPayment({ id: voiding._id, reason }).unwrap();
      toast.success(`${voiding.receiptNumber} voided; the orders it paid are open again`);
      setVoiding(null);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <>
      {voiding && (
        <VoidDialog
          title={`Void ${voiding.receiptNumber}`}
          summary={`${inr(voiding.amount, 2)} from ${customerName(voiding.customer)}. Every order it paid goes back to unpaid by that amount. Use this only for a payment recorded by mistake.`}
          loading={voidState.isLoading}
          onClose={() => setVoiding(null)}
          onVoid={onVoid}
        />
      )}
      {error && <ErrorBox message={errorMessage(error)} className="mb-4" />}
      <Card
        padded={false}
        toolbar={
          <FilterBar
            left={
              <ToolbarField label="Mode">
                <Select
                  value={mode}
                  onChange={(e) => {
                    setMode(e.target.value);
                    setPage(1);
                  }}
                  className="w-44"
                >
                  <option value="">All modes</option>
                  {["cash", "upi", "bank_transfer", "cheque", "card", "credit_note"].map((m) => (
                    <option key={m} value={m}>
                      {label(m)}
                    </option>
                  ))}
                </Select>
              </ToolbarField>
            }
            right={
              <span className="text-xs font-medium text-m3-on-surface-variant tabular-nums">
                {data ? `${data.total} payment${data.total === 1 ? "" : "s"}` : "—"}
              </span>
            }
          />
        }
      >
        {isFetching && !data ? (
          <Loading />
        ) : (
          <Table
            head={[
              "Receipt",
              "Date",
              "Customer",
              "Mode",
              { label: "Amount", align: "right" },
              "Applied to",
              "Status",
              { label: "Action", align: "right" },
            ]}
            empty={!data?.items.length}
            emptyText={error ? "Unable to load payments." : undefined}
          >
            {data?.items.map((p) => (
              <tr key={p._id}>
                <Td className="font-medium text-m3-on-surface">{p.receiptNumber}</Td>
                <Td className="whitespace-nowrap text-m3-on-surface-variant">{date(p.createdAt)}</Td>
                <Td>{typeof p.customer === "object" ? p.customer.business?.name || p.customer.name : ""}</Td>
                <Td>
                  {label(p.mode)}
                  {p.reference ? <p className="text-xs text-m3-on-surface-variant">{p.reference}</p> : null}
                </Td>
                <Td align="right" className="font-medium tabular-nums">
                  {inr(p.amount, 2)}
                </Td>
                <Td className="text-xs text-m3-on-surface-variant">
                  {p.allocations
                    .filter((a) => a.orderNumber)
                    .map((a) => `${a.orderNumber} (${inr(a.amount)})`)
                    .join(", ") || "—"}
                  {p.unallocated > 0 && <p className="font-medium text-m3-success">{inr(p.unallocated)} advance</p>}
                </Td>
                <Td>
                  <StatusBadge status={p.status} />
                  {p.status === "void" && p.voidReason ? <p className="text-xs text-m3-on-surface-variant">{p.voidReason}</p> : null}
                </Td>
                <Td align="right">
                  {p.status === "confirmed" && p.mode !== "credit_note" ? (
                    <Button size="sm" variant="ghost" onClick={() => setVoiding(p)}>
                      Void
                    </Button>
                  ) : null}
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

const personName = (p: Payment["collectedBy"]) => (p && typeof p === "object" ? p.name : "—");
const customerName = (c: Payment["customer"]) => (typeof c === "object" ? c.business?.name || c.name : "");

/** Money collected by delivery staff waiting for the office to confirm it arrived (or reject it). */
function PendingPayments() {
  const [page, setPage] = useState(1);
  const { data, isFetching, error } = useAdminPaymentsQuery({ page, status: "pending" });
  const [confirm, confirmState] = useConfirmPaymentMutation();
  const [rejecting, setRejecting] = useState<Payment | null>(null);

  const onConfirm = async (p: Payment) => {
    try {
      await confirm(p._id).unwrap();
      toast.success(`${p.receiptNumber} confirmed and applied to dues`);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <>
      {error && <ErrorBox message={errorMessage(error)} className="mb-4" />}
      <Card
        padded={false}
        toolbar={
          <FilterBar
            left={
              <span className="text-sm text-m3-on-surface-variant">
                Confirm only after the cash or UPI has actually reached the business.
              </span>
            }
            right={
              <span className="text-xs font-medium text-m3-on-surface-variant tabular-nums">
                {data ? `${data.pending.count} pending · ${inr(data.pending.total)}` : "—"}
              </span>
            }
          />
        }
      >
        {isFetching && !data ? (
          <Loading />
        ) : (
          <Table
            head={["Receipt", "Date", "Customer", "Collected by", "Mode", { label: "Amount", align: "right" }, { label: "Action", align: "right" }]}
            empty={!data?.items.length}
            emptyText={error ? "Unable to load payments." : "Nothing to reconcile."}
          >
            {data?.items.map((p) => (
              <tr key={p._id}>
                <Td className="font-medium text-m3-on-surface">{p.receiptNumber}</Td>
                <Td className="whitespace-nowrap text-m3-on-surface-variant">{date(p.createdAt)}</Td>
                <Td>{customerName(p.customer)}</Td>
                <Td>{personName(p.collectedBy)}</Td>
                <Td>
                  {label(p.mode)}
                  {p.reference ? <p className="text-xs text-m3-on-surface-variant">{p.reference}</p> : null}
                </Td>
                <Td align="right" className="font-medium tabular-nums">
                  {inr(p.amount, 2)}
                </Td>
                <Td align="right">
                  <RowActions>
                    <Button
                      size="sm"
                      loading={confirmState.isLoading && confirmState.originalArgs === p._id}
                      disabled={confirmState.isLoading}
                      onClick={() => onConfirm(p)}
                    >
                      Confirm
                    </Button>
                    <Button size="sm" variant="secondary" disabled={confirmState.isLoading} onClick={() => setRejecting(p)}>
                      Reject
                    </Button>
                  </RowActions>
                </Td>
              </tr>
            ))}
          </Table>
        )}
        {data && <Pager page={data.page} pages={data.pages} onChange={setPage} />}
      </Card>
      {rejecting && <RejectModal payment={rejecting} onClose={() => setRejecting(null)} />}
    </>
  );
}

function RejectModal({ payment, onClose }: { payment: Payment; onClose: () => void }) {
  const [note, setNote] = useState("");
  const [reject, state] = useRejectPaymentMutation();
  const submit = async () => {
    try {
      await reject({ id: payment._id, note: note.trim() }).unwrap();
      toast.success(`${payment.receiptNumber} rejected`);
      onClose();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={`Reject ${payment.receiptNumber}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="danger" loading={state.isLoading} disabled={note.trim().length < 2} onClick={submit}>
            Reject payment
          </Button>
        </>
      }
    >
      <p className="mb-3 text-sm text-m3-on-surface-variant">
        {inr(payment.amount, 2)} from {customerName(payment.customer)}, collected by {personName(payment.collectedBy)}. The
        customer's dues stay unchanged.
      </p>
      <Field label="Reason *">
        <Textarea rows={3} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Cash not handed over" />
      </Field>
    </Modal>
  );
}

function RecordModal({ preset, onClose }: { preset: { id: string; name: string } | null; onClose: () => void }) {
  const [search, setSearch] = useState("");
  const query = useDebounced(search.trim());
  const customers = useAdminCustomersQuery({ search: query || undefined, limit: 30 }, { skip: Boolean(preset) });
  const [customer, setCustomer] = useState(preset?.id ?? "");
  // remember who was chosen, so a new search cannot leave a different (hidden) customer selected
  const [chosenLabel, setChosenLabel] = useState("");
  const results = customers.data?.items ?? [];
  const chosenInResults = results.some((c) => c._id === customer);
  const [amount, setAmount] = useState("");
  const [mode, setMode] = useState("bank_transfer");
  const [reference, setReference] = useState("");
  const [record, state] = useRecordPaymentMutation();
  // one key per receipt being entered: a double click or retry records it once
  const paymentKey = useRef(newIdempotencyKey());
  const submit = async () => {
    try {
      await record({ customer, amount: Number(amount), mode, reference: reference || undefined, idempotencyKey: paymentKey.current }).unwrap();
      paymentKey.current = newIdempotencyKey();
      toast.success("Payment recorded and applied to oldest dues");
      onClose();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={preset ? `Receive payment · ${preset.name}` : "Record payment"}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={state.isLoading} disabled={!customer || !(Number(amount) > 0)} onClick={submit}>
            Save
          </Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        {!preset && (
          <>
            <Field label="Find customer">
              <Input value={search} onChange={(e) => setSearch(e.target.value)} />
            </Field>
            <Field label="Customer *">
              <Select
                value={customer}
                onChange={(e) => {
                  setCustomer(e.target.value);
                  setChosenLabel(e.target.selectedOptions[0]?.text ?? "");
                }}
              >
                <option value="">Choose…</option>
                {customer && !chosenInResults && <option value={customer}>{chosenLabel}</option>}
                {results.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.business?.name || c.name} · {c.phone}
                  </option>
                ))}
              </Select>
            </Field>
          </>
        )}
        <Field label="Amount ₹ *" hint="Applied to the oldest unpaid orders first; any extra is kept as advance.">
          <Input type="number" min={0} value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
        <Field label="Mode">
          <Select value={mode} onChange={(e) => setMode(e.target.value)}>
            <option value="bank_transfer">Bank transfer</option>
            <option value="upi">UPI</option>
            <option value="cash">Cash</option>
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
