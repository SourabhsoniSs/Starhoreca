import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { useDebounced } from "../../hooks/useDebounced";
import { dateTime, inr } from "../../lib/format";
import { errorMessage } from "../../store/api";
import {
  useAdjustStockMutation,
  useAdminProductsQuery,
  useStockMovementsQuery,
  type AdminProduct,
} from "../../store/adminApi";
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
  Table,
  Tabs,
  Td,
  ToolbarField,
} from "../../ui/kit";

export default function Inventory() {
  const [params] = useSearchParams();
  const [tab, setTab] = useState<"stock" | "movements">("stock");
  return (
    <>
      <PageHeader title="Inventory" sub="Stock levels, receiving goods and adjustments. Every change is logged." />
      <Tabs
        value={tab}
        onChange={setTab}
        items={[
          { value: "stock", label: "Stock levels" },
          { value: "movements", label: "Stock history" },
        ]}
      />
      {tab === "stock" ? <StockLevels initialFilter={params.get("stock") ?? ""} /> : <Movements />}
    </>
  );
}

function StockLevels({ initialFilter }: { initialFilter: string }) {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [stock, setStock] = useState(initialFilter);
  const [adjusting, setAdjusting] = useState<AdminProduct | null>(null);
  const query = useDebounced(search.trim());
  const { data, isFetching, error } = useAdminProductsQuery({
    page,
    search: query || undefined,
    stock: stock || undefined,
    active: "true",
  });

  return (
    <Card
      padded={false}
      title="Stock levels"
      toolbar={
        <FilterBar
          left={
            <>
              <Input
                placeholder="Search product or SKU"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="w-56"
              />
              <Select
                value={stock}
                onChange={(e) => {
                  setStock(e.target.value);
                  setPage(1);
                }}
                className="w-44"
                aria-label="Stock filter"
              >
                <option value="">All items</option>
                <option value="low">Low stock</option>
                <option value="out">Out of stock</option>
              </Select>
            </>
          }
          right={
            data ? (
              <span className="text-xs font-medium tabular-nums text-m3-on-surface-variant">
                {data.total} {data.total === 1 ? "item" : "items"}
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
            "Product",
            "Bin",
            { label: "On hand", align: "right" },
            { label: "Reorder level", align: "right" },
            { label: "Stock value", align: "right" },
            { label: "Actions", align: "right" },
          ]}
          empty={!data?.items.length}
        >
          {data?.items.map((p) => (
            <tr key={p._id} className="hover:bg-m3-surface-low">
              <Td>
                <p className="font-medium text-m3-on-surface">{p.name}</p>
                <p className="text-xs text-m3-on-surface-variant">{p.sku}</p>
              </Td>
              <Td className="text-m3-on-surface-variant">{p.binLocation || "—"}</Td>
              <Td align="right" className="tabular-nums">
                {!p.trackInventory ? (
                  <Badge>Not tracked</Badge>
                ) : p.stock <= 0 ? (
                  <Badge tone="red">Out ({p.stock})</Badge>
                ) : p.stock <= p.lowStockThreshold ? (
                  <Badge tone="amber">{p.stock} low</Badge>
                ) : (
                  <span className="font-semibold text-m3-on-surface">{p.stock}</span>
                )}
              </Td>
              <Td align="right" className="tabular-nums text-m3-on-surface-variant">{p.lowStockThreshold}</Td>
              <Td align="right" className="tabular-nums">{inr(Math.max(0, p.stock) * p.price)}</Td>
              <Td align="right">
                <RowActions>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setAdjusting(p)}
                    disabled={!p.trackInventory}
                  >
                    Adjust
                  </Button>
                </RowActions>
              </Td>
            </tr>
          ))}
        </Table>
      )}
      {data && <Pager page={data.page} pages={data.pages} onChange={setPage} />}
      {adjusting && <AdjustModal product={adjusting} onClose={() => setAdjusting(null)} />}
    </Card>
  );
}

function AdjustModal({ product, onClose }: { product: AdminProduct; onClose: () => void }) {
  const [adjust, state] = useAdjustStockMutation();
  const [type, setType] = useState("purchase");
  const [qty, setQty] = useState("");
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const n = Number(qty) || 0;
  const delta = type === "damage" ? -Math.abs(n) : n;

  const submit = async () => {
    try {
      await adjust({
        id: product._id,
        quantity: n,
        type,
        reference: reference || undefined,
        note: note || undefined,
      }).unwrap();
      toast.success("Stock updated");
      onClose();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={`Adjust stock · ${product.name}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" loading={state.isLoading} disabled={!n} onClick={submit}>
            Save adjustment
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="rounded-xl bg-m3-surface-low px-3.5 py-2.5 text-sm text-m3-on-surface-variant shadow-2xs">
          Current stock:{" "}
          <span className="font-semibold tabular-nums text-m3-on-surface">{product.stock}</span>
          {" → "}
          after:{" "}
          <span className="font-semibold tabular-nums text-m3-primary">{product.stock + delta}</span>
        </div>
        <Field label="Type">
          <Select value={type} onChange={(e) => setType(e.target.value)}>
            <option value="purchase">Goods received (purchase)</option>
            <option value="adjustment">Stock count correction (+/−)</option>
            <option value="damage">Damaged / expired (removes stock)</option>
            <option value="return">Customer return (adds stock)</option>
          </Select>
        </Field>
        <Field label="Quantity" hint={type === "adjustment" ? "Use a negative number to reduce" : undefined}>
          <Input type="number" value={qty} onChange={(e) => setQty(e.target.value)} />
        </Field>
        <Field label="Reference">
          <Input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="Supplier bill no., PO no." />
        </Field>
        <Field label="Note">
          <Input value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

function Movements() {
  const [page, setPage] = useState(1);
  const [type, setType] = useState("");
  const { data, isFetching, error } = useStockMovementsQuery({ page, type: type || undefined });

  return (
    <Card
      padded={false}
      title="Stock history"
      toolbar={
        <FilterBar
          left={
            <ToolbarField label="Movement">
              <Select
                value={type}
                onChange={(e) => {
                  setType(e.target.value);
                  setPage(1);
                }}
                className="w-44"
              >
                <option value="">All types</option>
                {["purchase", "sale", "cancel", "return", "adjustment", "damage"].map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </Select>
            </ToolbarField>
          }
          right={
            data ? (
              <span className="text-xs font-medium tabular-nums text-m3-on-surface-variant">
                {data.total} {data.total === 1 ? "entry" : "entries"}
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
            "When",
            "Product",
            "Type",
            { label: "Delta", align: "right" },
            { label: "After", align: "right" },
            "Reference",
            "By",
          ]}
          empty={!data?.items.length}
        >
          {data?.items.map((m) => (
            <tr key={m._id} className="hover:bg-m3-surface-low">
              <Td className="whitespace-nowrap text-m3-on-surface-variant">{dateTime(m.createdAt)}</Td>
              <Td>
                <p className="font-medium text-m3-on-surface">{m.product?.name}</p>
                <p className="text-xs text-m3-on-surface-variant">{m.product?.sku}</p>
              </Td>
              <Td className="capitalize">{m.type}</Td>
              <Td
                align="right"
                className={`font-semibold tabular-nums ${
                  m.quantity < 0 ? "text-m3-error" : "text-m3-success"
                }`}
              >
                {m.quantity > 0 ? `+${m.quantity}` : m.quantity}
              </Td>
              <Td align="right" className="tabular-nums font-medium text-m3-on-surface">{m.balanceAfter}</Td>
              <Td className="text-xs text-m3-on-surface-variant">
                {m.reference || "—"}
                {m.note ? ` · ${m.note}` : ""}
              </Td>
              <Td className="text-xs text-m3-on-surface-variant">{m.by?.name ?? "—"}</Td>
            </tr>
          ))}
        </Table>
      )}
      {data && <Pager page={data.page} pages={data.pages} onChange={setPage} />}
    </Card>
  );
}
