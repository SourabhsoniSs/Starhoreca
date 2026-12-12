import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { useDebounced } from "../../hooks/useDebounced";
import { date, inr, label } from "../../lib/format";
import { errorMessage } from "../../store/api";
import { useAdminCustomerQuery, useAdminCustomersQuery, useUpdateCustomerMutation } from "../../store/adminApi";
import {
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
} from "../../ui/kit";

export default function Customers() {
  const [params] = useSearchParams();
  const [status, setStatus] = useState(params.get("status") ?? "");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<string | null>(params.get("open"));
  // opening a customer from global search while already on this page
  useEffect(() => {
    const id = params.get("open");
    if (id) setOpen(id);
  }, [params]);
  const query = useDebounced(search.trim());
  const { data, isFetching, error } = useAdminCustomersQuery({
    page,
    status: status || undefined,
    search: query || undefined,
  });

  return (
    <>
      <PageHeader title="Customers" sub="Approve new business registrations, set credit limits and discounts" />
      <Tabs
        value={status}
        onChange={(v) => {
          setStatus(v);
          setPage(1);
        }}
        items={[
          { value: "", label: "All" },
          { value: "pending", label: "Awaiting verification" },
          { value: "verified", label: "Verified" },
          { value: "rejected", label: "Rejected" },
          { value: "suspended", label: "Suspended" },
        ]}
      />
      {error && <ErrorBox message={errorMessage(error)} className="mb-4" />}
      <Card
        padded={false}
        toolbar={
          <FilterBar
            left={
              <>
                <Input
                  placeholder="Search name, phone, GSTIN"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  className="w-72 max-w-full"
                  aria-label="Search customers"
                />
                {search && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setSearch("");
                      setPage(1);
                    }}
                  >
                    Clear
                  </Button>
                )}
              </>
            }
            right={
              <span className="text-xs font-medium text-m3-on-surface-variant tabular-nums">
                {data ? `${data.total} customer${data.total === 1 ? "" : "s"}` : "—"}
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
              "Business",
              "Contact",
              "GSTIN",
              "Joined",
              { label: "Credit limit", align: "right" },
              { label: "Outstanding", align: "right" },
              "Status",
              { label: "Action", align: "right" },
            ]}
            empty={!data?.items.length}
            emptyText={error ? "Unable to load customers." : undefined}
          >
            {data?.items.map((c) => (
              <tr key={c._id}>
                <Td className="font-medium text-m3-on-surface">
                  {c.business?.name || "—"}
                  {c.business?.type && <p className="text-xs text-m3-on-surface-variant">{c.business.type}</p>}
                </Td>
                <Td>
                  {c.name}
                  <p className="text-xs text-m3-on-surface-variant">{c.phone}</p>
                </Td>
                <Td className="text-xs text-m3-on-surface-variant">{c.business?.gstin || "—"}</Td>
                <Td className="whitespace-nowrap text-m3-on-surface-variant">{date(c.createdAt)}</Td>
                <Td align="right" className="tabular-nums">
                  {c.credit?.limit ? inr(c.credit.limit) : "—"}
                </Td>
                <Td align="right" className={`tabular-nums ${c.dues?.overdue ? "font-semibold text-m3-error" : ""}`}>
                  {c.dues ? inr(c.dues.net) : "—"}
                </Td>
                <Td>
                  <StatusBadge status={c.verification?.status} />
                </Td>
                <Td align="right">
                  <RowActions>
                    <Button size="sm" variant="secondary" onClick={() => setOpen(c._id)}>
                      Open
                    </Button>
                  </RowActions>
                </Td>
              </tr>
            ))}
          </Table>
        )}
        {data && <Pager page={data.page} pages={data.pages} onChange={setPage} />}
      </Card>
      {open && <CustomerModal id={open} onClose={() => setOpen(null)} />}
    </>
  );
}

function CustomerModal({ id, onClose }: { id: string; onClose: () => void }) {
  const { data, isLoading, error } = useAdminCustomerQuery(id);
  const [update, state] = useUpdateCustomerMutation();
  const [note, setNote] = useState("");
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  const [terms, setTerms] = useState<{ creditLimit: string; creditTermsDays: string; discountPercent: string } | null>(null);

  const c = data?.customer;
  const t = terms ?? {
    creditLimit: String(c?.credit?.limit ?? 0),
    creditTermsDays: String(c?.credit?.termsDays ?? 0),
    discountPercent: String(c?.discountPercent ?? 0),
  };

  const act = async (body: Record<string, unknown>, msg: string, actionKey: string) => {
    setPendingAction(actionKey);
    try {
      await update({ id, ...body }).unwrap();
      toast.success(msg);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setPendingAction(null);
    }
  };

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={c ? c.business?.name || c.name : "Customer"}
      footer={
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      }
    >
      {error ? (
        <ErrorBox message={errorMessage(error)} />
      ) : isLoading || !data || !c ? (
        <Loading />
      ) : (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 text-sm text-m3-on-surface">
              <p>
                <span className="font-semibold">Contact:</span> {c.name} · {c.phone} {c.email && `· ${c.email}`}
              </p>
              <p>
                <span className="font-semibold">Type:</span> {c.business?.type || "—"}
              </p>
              <p>
                <span className="font-semibold">GSTIN:</span> {c.business?.gstin || "Not provided"}
              </p>
              <p>
                <span className="font-semibold">FSSAI:</span> {c.business?.fssai || "Not provided"}
              </p>
              <p className="font-semibold">Addresses:</p>
              {c.addresses.length ? (
                c.addresses.map((a) => (
                  <p key={a._id} className="text-m3-on-surface-variant">
                    • {a.line1}, {a.city}, {a.state} {a.pincode}
                  </p>
                ))
              ) : (
                <p className="text-m3-on-surface-variant">No saved addresses</p>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <Stat label="Lifetime orders" value={data.lifetime.orders} sub={inr(data.lifetime.total)} />
              <Stat
                label="Outstanding"
                value={inr(data.dues.net)}
                tone={data.dues.overdue ? "red" : undefined}
                sub={data.dues.overdue ? `${inr(data.dues.overdue)} overdue` : undefined}
              />
              <Stat
                label="Custom prices"
                value={data.customPriceCount}
                sub={
                  <Link to="/admin/pricing" className="font-medium text-m3-primary underline">
                    Manage
                  </Link>
                }
              />
              <Stat
                label="Status"
                value={<StatusBadge status={c.verification?.status} />}
                sub={c.isActive ? "Can sign in" : "Login disabled"}
              />
            </div>
          </div>

          <Card title="Verification">
            <Field label="Note to customer (shown in their account)">
              <Textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={c.verification?.note || "e.g. GSTIN does not match business name"}
              />
            </Field>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                loading={state.isLoading && pendingAction === "verified"}
                disabled={state.isLoading}
                onClick={() =>
                  act({ verificationStatus: "verified", verificationNote: note || undefined }, "Customer verified", "verified")
                }
              >
                Verify
              </Button>
              <Button
                variant="secondary"
                loading={state.isLoading && pendingAction === "rejected"}
                disabled={state.isLoading}
                onClick={() =>
                  act({ verificationStatus: "rejected", verificationNote: note || undefined }, "Marked rejected", "rejected")
                }
              >
                Reject
              </Button>
              <Button
                variant="danger"
                loading={state.isLoading && pendingAction === "suspended"}
                disabled={state.isLoading}
                onClick={() =>
                  act({ verificationStatus: "suspended", verificationNote: note || undefined }, "Account suspended", "suspended")
                }
              >
                Suspend
              </Button>
            </div>
          </Card>

          <Card title="Credit & pricing">
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Credit limit (₹)" hint="0 = cash / prepaid only">
                <Input
                  type="number"
                  min={0}
                  value={t.creditLimit}
                  onChange={(e) => setTerms({ ...t, creditLimit: e.target.value })}
                />
              </Field>
              <Field label="Payment terms (days)">
                <Input
                  type="number"
                  min={0}
                  value={t.creditTermsDays}
                  onChange={(e) => setTerms({ ...t, creditTermsDays: e.target.value })}
                />
              </Field>
              <Field label="Discount on all products (%)">
                <Input
                  type="number"
                  min={0}
                  max={90}
                  value={t.discountPercent}
                  onChange={(e) => setTerms({ ...t, discountPercent: e.target.value })}
                />
              </Field>
            </div>
            <Button
              className="mt-3"
              loading={state.isLoading && pendingAction === "terms"}
              disabled={state.isLoading}
              onClick={() =>
                act(
                  {
                    creditLimit: Number(t.creditLimit),
                    creditTermsDays: Number(t.creditTermsDays),
                    discountPercent: Number(t.discountPercent),
                  },
                  "Terms saved",
                  "terms"
                )
              }
            >
              Save terms
            </Button>
          </Card>

          <Card title="Recent orders" padded={false}>
            <Table
              head={["Order", "Date", { label: "Total", align: "right" }, "Status", "Payment"]}
              empty={!data.orders.length}
            >
              {data.orders.map((o) => (
                <tr key={o._id}>
                  <Td>
                    <Link to={`/admin/orders/${o._id}`} className="font-semibold text-m3-primary hover:underline">
                      {o.orderNumber}
                    </Link>
                  </Td>
                  <Td className="whitespace-nowrap text-m3-on-surface-variant">{date(o.createdAt)}</Td>
                  <Td align="right" className="font-medium tabular-nums">
                    {inr(o.grandTotal)}
                  </Td>
                  <Td>
                    <StatusBadge status={o.status} />
                  </Td>
                  <Td className="text-xs text-m3-on-surface-variant">
                    {label(o.paymentMode)} · <StatusBadge status={o.paymentStatus} />
                  </Td>
                </tr>
              ))}
            </Table>
          </Card>

          <Card title="Account access" subtitle="Manage portal sign-in access for this customer.">
            <Field
              label="Portal login access"
              hint={c.isActive ? "Customer can sign in and place orders." : "Customer sign-in is currently disabled."}
            >
              <Select
                value={c.isActive ? "1" : "0"}
                disabled={state.isLoading}
                onChange={(e) => act({ isActive: e.target.value === "1" }, "Saved", "access")}
                className="w-60 max-w-full"
                aria-label="Portal login access"
              >
                <option value="1">Login enabled</option>
                <option value="0">Login disabled</option>
              </Select>
            </Field>
          </Card>
        </div>
      )}
    </Modal>
  );
}
