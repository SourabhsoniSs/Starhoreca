import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { dateTime, inr, label } from "../../lib/format";
import { errorMessage } from "../../store/api";
import { useAdminCustomerQuery, useAdminCustomersQuery, useAdminProductsQuery } from "../../store/adminApi";
import {
  useDeleteStandingOrderMutation,
  useRunStandingOrderMutation,
  useSaveStandingOrderMutation,
  useSkipStandingOrderMutation,
  useStandingOrdersQuery,
  type StandingOrder,
} from "../../store/opsApi";
import { useGetStoreSettingsQuery } from "../../store/shopApi";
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
  RowActions,
  Select,
  Table,
  Tabs,
  Td,
} from "../../ui/kit";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const scheduleText = (s: Pick<StandingOrder, "frequency" | "daysOfWeek" | "runTime">) =>
  `${s.frequency === "daily" ? "Every day" : [...s.daysOfWeek].sort().map((d) => DAYS[d]).join(", ")} at ${s.runTime}`;

const customerName = (c: StandingOrder["customer"]) => (typeof c === "object" ? c.business?.name || c.name : "");

export default function StandingOrders() {
  const [filter, setFilter] = useState<"" | "active" | "failing">("");
  const [search, setSearch] = useState("");
  const { data, isLoading, error } = useStandingOrdersQuery({
    active: filter === "active" || undefined,
    failing: filter === "failing" || undefined,
  });
  const [editing, setEditing] = useState<StandingOrder | "new" | null>(null);
  const [run, runState] = useRunStandingOrderMutation();
  const [skip] = useSkipStandingOrderMutation();
  const [save] = useSaveStandingOrderMutation();
  const [remove] = useDeleteStandingOrderMutation();

  const act = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn();
      toast.success(ok);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const q = search.trim().toLowerCase();
  const visible = useMemo(() => {
    const items = data?.items ?? [];
    if (!q) return items;
    return items.filter((s) => {
      if (s.code.toLowerCase().includes(q)) return true;
      if (s.name?.toLowerCase().includes(q)) return true;
      if (customerName(s.customer).toLowerCase().includes(q)) return true;
      return s.items.some(
        (i) =>
          typeof i.product === "object" &&
          (i.product.name.toLowerCase().includes(q) || i.product.sku.toLowerCase().includes(q))
      );
    });
  }, [data?.items, q]);

  return (
    <>
      <PageHeader
        title="Standing orders"
        sub="Repeat orders placed automatically for outlets that buy the same items every day or week"
        actions={
          <Button variant="primary" onClick={() => setEditing("new")}>
            <Plus className="h-4 w-4" /> New standing order
          </Button>
        }
      />
      <Tabs
        value={filter}
        onChange={setFilter}
        items={[
          { value: "", label: "All" },
          { value: "active", label: "Active" },
          { value: "failing", label: "Last run failed" },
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
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search customer, code or product"
                  className="w-64"
                  aria-label="Search standing orders"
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
                  {q ? `${visible.length} of ${data.items.length}` : visible.length}{" "}
                  {visible.length === 1 ? "standing order" : "standing orders"}
                </span>
              )
            }
          />
        }
      >
        {isLoading ? (
          <Loading />
        ) : (
          <Table
            head={[
              "Code",
              "Customer",
              "Items",
              "Schedule (IST)",
              "Next run",
              "Last run",
              "Status",
              { label: "Actions", align: "right" },
            ]}
            empty={!visible.length}
            emptyText={q ? "No standing orders match that search." : "Nothing here yet."}
          >
            {visible.map((s) => (
              <tr key={s._id}>
                <Td className="font-semibold text-m3-primary">
                  {s.code}
                  {s.name && <p className="text-xs font-normal text-m3-on-surface-variant">{s.name}</p>}
                </Td>
                <Td>
                  {customerName(s.customer)}
                  <p className="text-xs text-m3-on-surface-variant">{label(s.paymentMode)}</p>
                </Td>
                <Td className="text-xs text-m3-on-surface-variant">
                  {s.items.map((i) => (typeof i.product === "object" ? `${i.product.name} × ${i.quantity}` : "")).join(", ")}
                </Td>
                <Td className="whitespace-nowrap">
                  {scheduleText(s)}
                  {s.deliverySlot && <p className="text-xs text-m3-on-surface-variant">Slot {s.deliverySlot}</p>}
                </Td>
                <Td className="whitespace-nowrap">{s.isActive ? dateTime(s.nextRunAt) : "—"}</Td>
                <Td className="text-xs">
                  {s.lastRunAt ? dateTime(s.lastRunAt) : "Never"}
                  {s.lastError ? (
                    <p className="mt-0.5 font-medium text-m3-error">{s.lastError}</p>
                  ) : (
                    s.lastOrder && (
                      <p>
                        <Link className="font-medium text-m3-primary underline" to={`/admin/orders/${s.lastOrder}`}>
                          {s.lastOrderNumber}
                        </Link>
                      </p>
                    )
                  )}
                  <p className="text-m3-on-surface-variant">{s.runs} order(s) placed</p>
                </Td>
                <Td>{s.isActive ? <Badge tone="green">Active</Badge> : <Badge>Paused</Badge>}</Td>
                <Td align="right">
                  <RowActions>
                    <Button size="sm" variant="secondary" onClick={() => setEditing(s)}>
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      loading={runState.isLoading && runState.originalArgs === s._id}
                      onClick={() =>
                        act(async () => {
                          const r = await run(s._id).unwrap();
                          toast.message(`Order ${r.orderNumber} placed`);
                        }, "Order placed now")
                      }
                    >
                      Run
                    </Button>
                    {s.isActive && (
                      <Button size="sm" variant="ghost" onClick={() => act(() => skip(s._id).unwrap(), "Next run skipped")}>
                        Skip
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => act(() => save({ _id: s._id, isActive: !s.isActive }).unwrap(), s.isActive ? "Paused" : "Resumed")}
                    >
                      {s.isActive ? "Pause" : "Resume"}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="px-2 text-m3-error hover:bg-m3-error-container/60"
                      aria-label={`Delete ${s.code}`}
                      title={`Delete ${s.code}`}
                      onClick={() => window.confirm(`Delete ${s.code}?`) && act(() => remove(s._id).unwrap(), "Deleted")}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </RowActions>
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>

      <Card tonal className="mt-4">
        <p className="text-xs leading-relaxed text-m3-on-surface-variant">
          Each run places a normal order with the customer&apos;s current prices and the usual checks (verification, stock, credit limit). If a check
          fails, no order is placed and the reason shows under &ldquo;Last run&rdquo;. Runs more than 6 hours late (e.g. the server was offline) are
          skipped, not placed late.
        </p>
      </Card>

      {editing && <StandingForm so={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
    </>
  );
}

type Line = { product: string; name: string; sku: string; price: number; quantity: number };

function StandingForm({ so, onClose }: { so: StandingOrder | null; onClose: () => void }) {
  const [customerSearch, setCustomerSearch] = useState("");
  const [customer, setCustomer] = useState(so ? (typeof so.customer === "object" ? so.customer._id : so.customer) : "");
  const customers = useAdminCustomersQuery({ search: customerSearch || undefined, status: "verified", limit: 30 }, { skip: Boolean(so) });
  const detail = useAdminCustomerQuery(customer, { skip: !customer });
  const settings = useGetStoreSettingsQuery();
  const [productSearch, setProductSearch] = useState("");
  const products = useAdminProductsQuery({ search: productSearch || undefined, limit: 12, active: "true" }, { skip: productSearch.trim().length < 2 });
  const [save, state] = useSaveStandingOrderMutation();

  const [f, setF] = useState({
    name: so?.name ?? "",
    addressId: so?.addressId ?? "",
    frequency: so?.frequency ?? ("daily" as "daily" | "weekly"),
    daysOfWeek: so?.daysOfWeek ?? [1, 2, 3, 4, 5, 6],
    runTime: so?.runTime ?? "05:00",
    deliverySlot: so?.deliverySlot ?? "",
    paymentMode: so?.paymentMode ?? ("cod" as "cod" | "credit" | "prepaid"),
    notes: so?.notes ?? "",
  });
  const [items, setItems] = useState<Line[]>(
    () =>
      so?.items.flatMap((i) =>
        typeof i.product === "object" ? [{ product: i.product._id, name: i.product.name, sku: i.product.sku, price: i.product.price, quantity: i.quantity }] : []
      ) ?? []
  );
  const addresses = detail.data?.customer.addresses ?? [];
  const credit = detail.data?.customer.credit?.limit ?? 0;

  const submit = async () => {
    if (!customer) return toast.error("Choose a customer");
    if (!items.length) return toast.error("Add at least one product");
    try {
      await save({
        _id: so?._id,
        ...(so ? {} : { customer }),
        ...f,
        addressId: f.addressId || undefined,
        deliverySlot: f.deliverySlot || undefined,
        daysOfWeek: f.frequency === "weekly" ? f.daysOfWeek : [],
        items: items.map((i) => ({ product: i.product, quantity: i.quantity })),
      }).unwrap();
      toast.success("Standing order saved");
      onClose();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={so ? `Edit ${so.code}` : "New standing order"}
      footer={
        <>
          <Button variant="secondary" disabled={state.isLoading} onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" loading={state.isLoading} onClick={submit}>
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          {so ? (
            <Field label="Customer">
              <Input value={customerName(so.customer)} disabled />
            </Field>
          ) : (
            <>
              <Field label="Find verified customer">
                <Input placeholder="Search business, phone" value={customerSearch} onChange={(e) => setCustomerSearch(e.target.value)} />
              </Field>
              <Field label="Customer *">
                <Select
                  value={customer}
                  onChange={(e) => {
                    setCustomer(e.target.value);
                    setF({ ...f, addressId: "" });
                  }}
                >
                  <option value="">Choose…</option>
                  {customers.data?.items.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.business?.name || c.name} · {c.phone}
                    </option>
                  ))}
                </Select>
              </Field>
            </>
          )}
          <Field label="Label (optional)">
            <Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Morning dairy" />
          </Field>
          <Field label="Delivery address">
            <Select value={f.addressId} onChange={(e) => setF({ ...f, addressId: e.target.value })} disabled={!customer}>
              <option value="">Customer&apos;s default address</option>
              {addresses.map((a) => (
                <option key={a._id} value={a._id}>
                  {a.label} · {a.line1}, {a.city}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Payment">
            <Select value={f.paymentMode} onChange={(e) => setF({ ...f, paymentMode: e.target.value as typeof f.paymentMode })}>
              <option value="cod">Cash on delivery</option>
              <option value="credit" disabled={!credit}>
                Credit{credit ? ` (limit ${inr(credit)})` : " (no credit limit set)"}
              </option>
              <option value="prepaid">Prepaid</option>
            </Select>
          </Field>
          <Field label="Repeat">
            <Select value={f.frequency} onChange={(e) => setF({ ...f, frequency: e.target.value as "daily" | "weekly" })}>
              <option value="daily">Every day</option>
              <option value="weekly">On chosen days</option>
            </Select>
          </Field>
          <Field label="Place order at (India time)" hint="Usually a few hours before the delivery slot">
            <Input type="time" value={f.runTime} onChange={(e) => setF({ ...f, runTime: e.target.value })} />
          </Field>
          {f.frequency === "weekly" && (
            <div className="sm:col-span-2">
              <span className="mb-1.5 block text-xs font-semibold tracking-wide text-m3-on-surface-variant">Days</span>
              <div className="flex flex-wrap gap-1.5">
                {DAYS.map((d, i) => {
                  const on = f.daysOfWeek.includes(i);
                  return (
                    <button
                      key={d}
                      type="button"
                      aria-pressed={on}
                      onClick={() => setF({ ...f, daysOfWeek: on ? f.daysOfWeek.filter((x) => x !== i) : [...f.daysOfWeek, i] })}
                      className={`m3-state-layer cursor-pointer rounded-full px-3.5 py-1.5 text-sm font-semibold transition ${
                        on
                          ? "bg-m3-secondary-container text-m3-on-secondary-container shadow-2xs"
                          : "bg-m3-surface-lowest text-m3-on-surface-variant shadow-xs hover:bg-m3-surface-low"
                      }`}
                    >
                      {d}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          <Field label="Delivery slot">
            <Select value={f.deliverySlot} onChange={(e) => setF({ ...f, deliverySlot: e.target.value })}>
              <option value="">Any</option>
              {settings.data?.deliverySlots?.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Note on each order">
            <Input value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} />
          </Field>
        </div>

        <div>
          <Field label="Add product">
            <Input placeholder="Type 2+ letters of name or SKU" value={productSearch} onChange={(e) => setProductSearch(e.target.value)} />
          </Field>
          {productSearch.trim().length >= 2 && (
            <div className="mt-1.5 max-h-44 overflow-y-auto rounded-2xl bg-m3-surface-lowest m3-elevation-2">
              {products.data?.items.map((p) => (
                <button
                  key={p._id}
                  type="button"
                  className="flex w-full cursor-pointer items-center justify-between px-3.5 py-2 text-left text-sm hover:bg-m3-surface-low"
                  onClick={() => {
                    if (items.some((i) => i.product === p._id)) return toast.info("Already added");
                    setItems([...items, { product: p._id, name: p.name, sku: p.sku, price: p.price, quantity: p.minOrderQty || 1 }]);
                    setProductSearch("");
                  }}
                >
                  <span>
                    {p.name} <span className="text-xs text-m3-on-surface-variant">{p.sku} · {p.packSize}</span>
                  </span>
                  <span className="text-xs tabular-nums text-m3-on-surface-variant">{inr(p.price)}</span>
                </button>
              ))}
            </div>
          )}
        </div>
        <Table
          head={["Product", "Qty each run", { label: "Base price", align: "right" }, { label: "", align: "right" }]}
          empty={!items.length}
        >
          {items.map((i, idx) => (
            <tr key={i.product}>
              <Td>
                {i.name}
                <p className="text-xs text-m3-on-surface-variant">{i.sku}</p>
              </Td>
              <Td>
                <Input
                  type="number"
                  min={1}
                  className="w-24"
                  value={i.quantity}
                  onChange={(e) =>
                    setItems(items.map((x, j) => (j === idx ? { ...x, quantity: Math.max(1, Math.floor(Number(e.target.value) || 1)) } : x)))
                  }
                />
              </Td>
              <Td align="right" className="tabular-nums">
                {inr(i.price)}
              </Td>
              <Td align="right">
                <button
                  type="button"
                  aria-label="Remove"
                  className="cursor-pointer text-m3-on-surface-variant hover:text-m3-error"
                  onClick={() => setItems(items.filter((_, j) => j !== idx))}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </Td>
            </tr>
          ))}
        </Table>
        <p className="text-xs text-m3-on-surface-variant">
          Final prices are worked out at each run (customer price, slabs, discount), same as a normal checkout.
        </p>
      </div>
    </Modal>
  );
}
