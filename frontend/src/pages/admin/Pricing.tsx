import { useMemo, useState } from "react";
import { Download, FileUp, Plus } from "lucide-react";
import { toast } from "sonner";
import { date, downloadCsv, inr } from "../../lib/format";
import { errorMessage } from "../../store/api";
import {
  useAdminCategoriesQuery,
  useAdminCustomersQuery,
  useAdminProductsQuery,
  useCustomerPricesQuery,
  useDeleteCustomerPriceMutation,
  useSaveCustomerPriceMutation,
  type CustomerPriceRow,
} from "../../store/adminApi";
import { useExportPricesMutation, useImportPricesMutation } from "../../store/opsApi";
import { ImportCsvModal } from "../../ui/ImportCsvModal";
import { Button, Card, ErrorBox, Field, FilterBar, Input, Loading, Modal, PageHeader, RowActions, Select, Table, Td } from "../../ui/kit";

/**
 * Pricing order applied at checkout:
 * customer-specific price  >  cheapest of (base price, quantity slab, customer's group discount %).
 */
export default function Pricing() {
  const [customerFilter, setCustomerFilter] = useState("");
  const [search, setSearch] = useState("");
  const [modalRow, setModalRow] = useState<CustomerPriceRow | "new" | null>(null);

  const filterCustomers = useAdminCustomersQuery({ status: "verified", limit: 100 });
  const prices = useCustomerPricesQuery({ customer: customerFilter || undefined });
  const [remove] = useDeleteCustomerPriceMutation();

  const visibleRows = useMemo(() => {
    const list = prices.data?.items ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter((r) =>
      [r.customer?.business?.name, r.customer?.name, r.customer?.phone, r.product?.name, r.product?.sku].some((v) =>
        v?.toLowerCase().includes(q)
      )
    );
  }, [prices.data?.items, search]);

  const removeRule = async (id: string) => {
    try {
      await remove(id).unwrap();
      toast.success("Price removed");
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <>
      <PageHeader
        title="Customer pricing"
        sub="Override wholesale slabs with negotiated contract prices for individual customers"
        actions={
          <>
            <BulkPriceActions />
            <Button variant="primary" onClick={() => setModalRow("new")}>
              <Plus className="h-4 w-4" /> Set customer price
            </Button>
          </>
        }
      />

      <Card
        title="Negotiated prices"
        padded={false}
        toolbar={
          <FilterBar
            left={
              <>
                <Select
                  value={customerFilter}
                  onChange={(e) => setCustomerFilter(e.target.value)}
                  className="w-60"
                  aria-label="Filter by customer"
                >
                  <option value="">All customers</option>
                  {filterCustomers.data?.items.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.business?.name || c.name} · {c.phone}
                    </option>
                  ))}
                </Select>
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search customer, product, SKU"
                  className="w-56"
                />
              </>
            }
            right={
              prices.data ? (
                <span className="text-xs font-medium tabular-nums text-m3-on-surface-variant">
                  {visibleRows.length} {visibleRows.length === 1 ? "price rule" : "price rules"}
                </span>
              ) : null
            }
          />
        }
      >
        {prices.error ? (
          <ErrorBox message={errorMessage(prices.error)} className="m-5" />
        ) : prices.isLoading ? (
          <Loading />
        ) : (
          <Table
            head={[
              "Customer",
              "Product",
              { label: "Base price", align: "right" },
              { label: "Their price", align: "right" },
              "Valid till",
              { label: "Actions", align: "right" },
            ]}
            empty={!visibleRows.length}
          >
            {visibleRows.map((r) => (
              <tr key={r._id} className="hover:bg-m3-surface-low">
                <Td>
                  <p className="font-medium text-m3-on-surface">{r.customer?.business?.name || r.customer?.name}</p>
                  {r.customer?.phone && <p className="text-xs text-m3-on-surface-variant">{r.customer.phone}</p>}
                </Td>
                <Td>
                  <p className="font-medium text-m3-on-surface">{r.product?.name}</p>
                  <p className="text-xs text-m3-on-surface-variant">{r.product?.sku}</p>
                </Td>
                <Td align="right" className="tabular-nums text-m3-on-surface-variant">
                  {inr(r.product?.price)}
                </Td>
                <Td align="right" className="font-semibold tabular-nums text-m3-success">
                  {inr(r.price)}
                </Td>
                <Td className="text-m3-on-surface-variant">{r.validTill ? date(r.validTill) : "No expiry"}</Td>
                <Td align="right">
                  <RowActions>
                    <Button size="sm" variant="secondary" onClick={() => setModalRow(r)}>
                      Edit
                    </Button>
                    <Button size="sm" variant="ghost" className="text-m3-error" onClick={() => removeRule(r._id)}>
                      Remove
                    </Button>
                  </RowActions>
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>

      {modalRow && (
        <CustomerPriceModal
          initial={modalRow === "new" ? null : modalRow}
          defaultCustomer={customerFilter}
          onClose={() => setModalRow(null)}
        />
      )}
    </>
  );
}

function CustomerPriceModal({
  initial,
  defaultCustomer,
  onClose,
}: {
  initial: CustomerPriceRow | null;
  defaultCustomer: string;
  onClose: () => void;
}) {
  const isEdit = Boolean(initial);
  const [customerSearch, setCustomerSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [productSearch, setProductSearch] = useState("");
  const [customer, setCustomer] = useState(initial?.customer?._id ?? defaultCustomer);
  const [product, setProduct] = useState(initial?.product?._id ?? "");
  const [price, setPrice] = useState(initial ? String(initial.price) : "");
  const [validTill, setValidTill] = useState(initial?.validTill ? initial.validTill.slice(0, 10) : "");

  const customers = useAdminCustomersQuery(
    { search: customerSearch || undefined, status: "verified", limit: 50 },
    { skip: isEdit }
  );
  const categories = useAdminCategoriesQuery(undefined, { skip: isEdit });
  const products = useAdminProductsQuery(
    { search: productSearch || undefined, category: categoryFilter || undefined, limit: 50, active: "true" },
    { skip: isEdit }
  );
  const [save, saveState] = useSaveCustomerPriceMutation();

  const chosen = isEdit
    ? initial?.product
    : products.data?.items.find((p) => p._id === product);

  const submit = async () => {
    try {
      await save({ customer, product, price: Number(price), validTill: validTill || null }).unwrap();
      toast.success("Price saved");
      onClose();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <Modal
      open
      wide={false}
      onClose={onClose}
      title={isEdit ? "Edit customer price" : "Set customer price"}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={!customer || !product || !price}
            loading={saveState.isLoading}
            onClick={submit}
          >
            Save price
          </Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        {isEdit && initial ? (
          <>
            <Field label="Customer *" className="sm:col-span-2">
              <Input value={initial.customer?.business?.name || initial.customer?.name || ""} disabled />
            </Field>
            <Field
              label="Product *"
              className="sm:col-span-2"
              hint={chosen ? `Base ${inr(chosen.price)} · MRP ${inr(chosen.mrp)}` : undefined}
            >
              <Input value={`${initial.product?.name ?? ""} (${initial.product?.sku ?? ""})`} disabled />
            </Field>
          </>
        ) : (
          <>
            <Field label="Customer *" className="sm:col-span-2">
              <div className="space-y-2">
                <Input
                  value={customerSearch}
                  onChange={(e) => setCustomerSearch(e.target.value)}
                  placeholder="Search customer by name, phone, GSTIN"
                />
                <Select value={customer} onChange={(e) => setCustomer(e.target.value)}>
                  <option value="">Choose customer…</option>
                  {customers.data?.items.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.business?.name || c.name} · {c.phone}
                    </option>
                  ))}
                </Select>
              </div>
            </Field>

            <Field label="Category">
              <Select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
                <option value="">All categories</option>
                {categories.data?.items.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Find product">
              <Input
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                placeholder="Name or SKU"
              />
            </Field>

            <Field
              label="Product *"
              className="sm:col-span-2"
              hint={chosen ? `Base ${inr(chosen.price)} · MRP ${inr(chosen.mrp)}` : undefined}
            >
              <Select value={product} onChange={(e) => setProduct(e.target.value)}>
                <option value="">Choose product…</option>
                {products.data?.items.map((p) => (
                  <option key={p._id} value={p._id}>
                    {p.name} ({p.sku})
                  </option>
                ))}
              </Select>
            </Field>
          </>
        )}

        <Field label="Price ₹ *">
          <Input type="number" min={0} value={price} onChange={(e) => setPrice(e.target.value)} />
        </Field>
        <Field label="Valid till" hint="Optional expiry date">
          <Input type="date" value={validTill} onChange={(e) => setValidTill(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

/** Export all negotiated prices, or import a price list from CSV (customer + SKU + price). */
function BulkPriceActions() {
  const [importing, setImporting] = useState(false);
  const [exportPrices, exportState] = useExportPricesMutation();
  const [importPrices] = useImportPricesMutation();
  const doExport = async () => {
    try {
      const res = await exportPrices().unwrap();
      if (!res.rows.length) return toast.info("No customer prices yet");
      downloadCsv(`customer-prices-${new Date().toLocaleDateString("en-CA")}.csv`, res.rows);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  return (
    <>
      <Button variant="secondary" loading={exportState.isLoading} onClick={doExport}>
        <Download className="h-4 w-4" /> Export CSV
      </Button>
      <Button variant="secondary" onClick={() => setImporting(true)}>
        <FileUp className="h-4 w-4" /> Import CSV
      </Button>
      {importing && (
        <ImportCsvModal
          title="Import customer prices from CSV"
          templateName="customer-prices-template.csv"
          template={[{ customer: "9876543210", sku: "RICE-BAS-25", price: 2050, validTill: "2027-03-31", note: "Annual contract" }]}
          run={importPrices}
          onClose={() => setImporting(false)}
          help={
            <ul className="list-disc space-y-1 pl-4">
              <li>Columns: <b>customer</b> (mobile, email or GSTIN), <b>sku</b>, <b>price</b>, and optionally <b>validTill</b> (YYYY-MM-DD) and <b>note</b>.</li>
              <li>An existing price for the same customer and product is replaced; other prices are left alone.</li>
              <li>Extra columns (like business or product name from an export) are ignored, so an exported file can be edited and imported back.</li>
            </ul>
          }
        />
      )}
    </>
  );
}
