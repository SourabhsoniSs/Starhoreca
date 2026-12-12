import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { dateTime, inr } from "../../lib/format";
import { errorMessage } from "../../store/api";
import {
  useAdminReturnsQuery,
  useAdminTicketQuery,
  useAdminTicketsQuery,
  useReplyAdminTicketMutation,
  useReturnActionMutation,
} from "../../store/adminApi";
import type { ReturnRequest } from "../../types/api";
import {
  Badge,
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

export default function Support() {
  const [params, setParams] = useSearchParams();
  const tab: "tickets" | "returns" = params.get("tab") === "returns" ? "returns" : "tickets";

  const onTabChange = (next: "tickets" | "returns") => {
    setParams(next === "returns" ? { tab: "returns" } : {});
  };

  return (
    <>
      <PageHeader title="Support & returns" sub="Customer questions and return requests" />
      <Tabs
        value={tab}
        onChange={onTabChange}
        items={[
          { value: "tickets", label: "Tickets" },
          { value: "returns", label: "Returns" },
        ]}
      />
      {tab === "tickets" ? <Tickets /> : <Returns />}
    </>
  );
}

const customerName = (c: unknown) =>
  typeof c === "object" && c ? (c as { business?: { name?: string }; name?: string }).business?.name || (c as { name?: string }).name : "";

function Tickets() {
  const [status, setStatus] = useState("open,in_progress");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<string | null>(null);
  const { data, isFetching, error } = useAdminTicketsQuery({ page, status: status || undefined });

  const q = search.trim().toLowerCase();
  const visible = useMemo(() => {
    const items = data?.items ?? [];
    if (!q) return items;
    return items.filter(
      (t) =>
        t.ticketNumber.toLowerCase().includes(q) ||
        t.subject.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        (customerName(t.customer) ?? "").toLowerCase().includes(q)
    );
  }, [data?.items, q]);

  return (
    <>
      {error && <ErrorBox message={errorMessage(error)} className="mb-4" />}

      <Card
        padded={false}
        toolbar={
          <FilterBar
            left={
              <>
                <ToolbarField label="Status">
                  <Select
                    value={status}
                    onChange={(e) => {
                      setStatus(e.target.value);
                      setPage(1);
                    }}
                    className="w-44"
                  >
                    <option value="open,in_progress">Open</option>
                    <option value="resolved,closed">Resolved / closed</option>
                    <option value="">All statuses</option>
                  </Select>
                </ToolbarField>
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter ticket, customer, subject"
                  className="w-60"
                  aria-label="Filter tickets"
                />
                {search && (
                  <Button size="sm" variant="ghost" onClick={() => setSearch("")}>
                    Clear
                  </Button>
                )}
              </>
            }
            right={
              data && (
                <span className="text-xs font-medium tabular-nums text-m3-on-surface-variant">
                  {q ? `${visible.length} shown · ${data.total} total` : `${data.total} ${data.total === 1 ? "ticket" : "tickets"}`}
                </span>
              )
            }
          />
        }
      >
        {isFetching && !data ? (
          <Loading />
        ) : (
          <Table
            head={[
              "Ticket",
              "Customer",
              "Subject",
              "Topic",
              "Priority",
              "Updated",
              "Status",
              { label: "Actions", align: "right" },
            ]}
            empty={!visible.length}
            emptyText={q ? "No tickets on this page match your filter." : "Nothing here yet."}
          >
            {visible.map((t) => (
              <tr key={t._id} className="cursor-pointer" onClick={() => setOpen(t._id)}>
                <Td className="font-semibold text-m3-primary">{t.ticketNumber}</Td>
                <Td>{customerName(t.customer)}</Td>
                <Td>{t.subject}</Td>
                <Td className="capitalize text-m3-on-surface-variant">{t.category}</Td>
                <Td>
                  <Badge tone={t.priority === "high" ? "red" : t.priority === "medium" ? "amber" : "gray"}>{t.priority}</Badge>
                </Td>
                <Td className="whitespace-nowrap">{dateTime(t.updatedAt)}</Td>
                <Td>
                  <StatusBadge status={t.status} />
                </Td>
                <Td align="right">
                  <RowActions>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={(e) => {
                        e.stopPropagation();
                        setOpen(t._id);
                      }}
                    >
                      View
                    </Button>
                  </RowActions>
                </Td>
              </tr>
            ))}
          </Table>
        )}
        {data && <Pager page={data.page} pages={data.pages} onChange={setPage} />}
        {open && <TicketModal id={open} onClose={() => setOpen(null)} />}
      </Card>
    </>
  );
}

function TicketModal({ id, onClose }: { id: string; onClose: () => void }) {
  const { data, error } = useAdminTicketQuery(id);
  const [reply, state] = useReplyAdminTicketMutation();
  const [text, setText] = useState("");
  const t = data?.ticket;
  const send = async (extra: { status?: string; priority?: string } = {}) => {
    try {
      await reply({ id, text: text.trim() || undefined, ...extra }).unwrap();
      setText("");
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={t ? `${t.ticketNumber} · ${t.subject}` : "Ticket"}
      footer={
        <div className="flex w-full flex-wrap items-center gap-2">
          <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="Reply to customer…" className="min-w-[200px] flex-1" />
          <Button loading={state.isLoading} disabled={!text.trim() || state.isLoading} onClick={() => send()}>
            Reply
          </Button>
          <Button variant="secondary" disabled={state.isLoading} onClick={() => send({ status: "resolved" })}>
            {text.trim() ? "Reply & resolve" : "Resolve"}
          </Button>
          <Button variant="ghost" onClick={onClose}>
            Close
          </Button>
        </div>
      }
    >
      {error ? (
        <ErrorBox message={errorMessage(error)} />
      ) : !t ? (
        <Loading />
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span>
              <b>{customerName(t.customer)}</b> {typeof t.customer === "object" && t.customer.phone}
            </span>
            {typeof t.order === "object" && t.order && (
              <Link to={`/admin/orders/${t.order._id}`} className="font-medium text-m3-primary underline">
                Order {t.order.orderNumber}
              </Link>
            )}
            <Select value={t.priority} onChange={(e) => send({ priority: e.target.value })} className="w-32" aria-label="Priority">
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </Select>
            <Select value={t.status} onChange={(e) => send({ status: e.target.value })} className="w-36" aria-label="Status">
              <option value="open">Open</option>
              <option value="in_progress">In progress</option>
              <option value="resolved">Resolved</option>
              <option value="closed">Closed</option>
            </Select>
          </div>
          <div className="space-y-3">
            {t.messages.map((m, i) => (
              <div
                key={i}
                className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm ${
                  m.role === "admin" ? "ml-auto bg-m3-primary text-m3-on-primary" : "bg-m3-surface-container text-m3-on-surface"
                }`}
              >
                <p className="whitespace-pre-wrap">{m.text}</p>
                <p className={`mt-1 text-[10px] ${m.role === "admin" ? "text-m3-on-primary/75" : "text-m3-on-surface-variant"}`}>
                  {typeof m.by === "object" && m.by ? m.by.name : m.role} · {dateTime(m.at)}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </Modal>
  );
}

function Returns() {
  const [status, setStatus] = useState("requested");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<ReturnRequest | null>(null);
  const { data, isFetching, error } = useAdminReturnsQuery({ page, status: status || undefined });

  const q = search.trim().toLowerCase();
  const visible = useMemo(() => {
    const items = data?.items ?? [];
    if (!q) return items;
    return items.filter(
      (r) =>
        r.returnNumber.toLowerCase().includes(q) ||
        r.orderNumber.toLowerCase().includes(q) ||
        (customerName(r.customer) ?? "").toLowerCase().includes(q) ||
        r.items.some((i) => i.name.toLowerCase().includes(q))
    );
  }, [data?.items, q]);

  return (
    <>
      {error && <ErrorBox message={errorMessage(error)} className="mb-4" />}

      <Card
        padded={false}
        toolbar={
          <FilterBar
            left={
              <>
                <ToolbarField label="Status">
                  <Select
                    value={status}
                    onChange={(e) => {
                      setStatus(e.target.value);
                      setPage(1);
                    }}
                    className="w-44"
                  >
                    <option value="requested">Requested</option>
                    <option value="approved">Approved</option>
                    <option value="completed">Completed</option>
                    <option value="rejected">Rejected</option>
                    <option value="">All statuses</option>
                  </Select>
                </ToolbarField>
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter return, order, customer"
                  className="w-60"
                  aria-label="Filter returns"
                />
                {search && (
                  <Button size="sm" variant="ghost" onClick={() => setSearch("")}>
                    Clear
                  </Button>
                )}
              </>
            }
            right={
              data && (
                <span className="text-xs font-medium tabular-nums text-m3-on-surface-variant">
                  {q ? `${visible.length} shown · ${data.total} total` : `${data.total} ${data.total === 1 ? "return" : "returns"}`}
                </span>
              )
            }
          />
        }
      >
        {isFetching && !data ? (
          <Loading />
        ) : (
          <Table
            head={[
              "Return",
              "Customer",
              "Order",
              "Items",
              { label: "Value", align: "right" },
              "Raised",
              "Status",
              { label: "Actions", align: "right" },
            ]}
            empty={!visible.length}
            emptyText={q ? "No returns on this page match your filter." : "Nothing here yet."}
          >
            {visible.map((r) => (
              <tr key={r._id}>
                <Td className="font-semibold text-m3-primary">{r.returnNumber}</Td>
                <Td>{customerName(r.customer)}</Td>
                <Td>
                  <Link to={`/admin/orders/${r.order}`} className="font-medium text-m3-primary underline">
                    {r.orderNumber}
                  </Link>
                </Td>
                <Td className="text-xs text-m3-on-surface-variant">{r.items.map((i) => `${i.name} × ${i.quantity}`).join(", ")}</Td>
                <Td align="right" className="font-medium tabular-nums">
                  {inr(r.amount, 2)}
                </Td>
                <Td className="whitespace-nowrap">{dateTime(r.createdAt)}</Td>
                <Td>
                  <StatusBadge status={r.status} />
                </Td>
                <Td align="right">
                  <RowActions>
                    <Button size="sm" variant="secondary" onClick={() => setOpen(r)}>
                      {["requested", "approved"].includes(r.status) ? "Process" : "View"}
                    </Button>
                  </RowActions>
                </Td>
              </tr>
            ))}
          </Table>
        )}
        {data && <Pager page={data.page} pages={data.pages} onChange={setPage} />}
        {open && <ReturnModal ret={open} onClose={() => setOpen(null)} />}
      </Card>
    </>
  );
}

function ReturnModal({ ret, onClose }: { ret: ReturnRequest; onClose: () => void }) {
  const [act, state] = useReturnActionMutation();
  const [note, setNote] = useState(ret.adminNote ?? "");
  const [amount, setAmount] = useState(String(ret.amount));
  const [restock, setRestock] = useState(ret.restock);
  const [pendingAction, setPendingAction] = useState<"approve" | "reject" | "complete" | null>(null);
  const canProcess = ["requested", "approved"].includes(ret.status);

  const run = async (action: "approve" | "reject" | "complete") => {
    setPendingAction(action);
    try {
      await act({ id: ret._id, action, note: note || undefined, restock, amount: Number(amount) }).unwrap();
      toast.success(action === "complete" ? "Return completed and credit note issued" : `Return ${action}d`);
      onClose();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setPendingAction(null);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={`Return ${ret.returnNumber}`}
      footer={
        <>
          <Button variant="secondary" disabled={state.isLoading} onClick={onClose}>
            {canProcess ? "Cancel" : "Close"}
          </Button>
          {ret.status === "requested" && (
            <Button
              variant="danger"
              loading={state.isLoading && pendingAction === "reject"}
              disabled={state.isLoading}
              onClick={() => run("reject")}
            >
              Reject
            </Button>
          )}
          {ret.status === "requested" && (
            <Button
              variant="secondary"
              loading={state.isLoading && pendingAction === "approve"}
              disabled={state.isLoading}
              onClick={() => run("approve")}
            >
              Approve (collect goods)
            </Button>
          )}
          {canProcess && (
            <Button
              variant="primary"
              loading={state.isLoading && pendingAction === "complete"}
              disabled={state.isLoading}
              onClick={() => run("complete")}
            >
              Complete & credit
            </Button>
          )}
        </>
      }
    >
      <div className="space-y-3 text-sm text-m3-on-surface">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p>
            <b>Reason:</b> {ret.reason}
          </p>
          <StatusBadge status={ret.status} />
        </div>
        <ul className="list-inside list-disc text-m3-on-surface-variant">
          {ret.items.map((i, n) => (
            <li key={n}>
              {i.name} × {i.quantity} @ {inr(i.unitPrice, 2)}
              {i.reason ? ` — ${i.reason}` : ""}
            </li>
          ))}
        </ul>
        {ret.photoUrl && (
          <img
            src={ret.photoUrl}
            alt="Return evidence"
            className="max-h-48 rounded-xl object-contain shadow-xs"
          />
        )}
        <Field label="Credit note amount ₹" hint="Reduces the customer's dues (or becomes an advance if already paid)">
          <Input type="number" min={0} value={amount} disabled={!canProcess} onChange={(e) => setAmount(e.target.value)} />
        </Field>
        <Checkbox label="Put returned goods back into stock" checked={restock} disabled={!canProcess} onChange={setRestock} />
        <Field label="Note">
          <Textarea value={note} disabled={!canProcess} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}
