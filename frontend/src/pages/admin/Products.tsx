import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Download, FileUp, Plus, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { useDebounced } from "../../hooks/useDebounced";
import { downloadCsv, inr } from "../../lib/format";
import { useAdminUpload } from "../../lib/upload";
import { errorMessage } from "../../store/api";
import {
  useAdminCategoriesQuery,
  useAdminProductsQuery,
  useSaveProductMutation,
  type AdminCategory,
  type AdminProduct,
} from "../../store/adminApi";
import { useExportProductsMutation, useImportProductsMutation } from "../../store/opsApi";
import { useGetStoreSettingsQuery } from "../../store/shopApi";
import { ImportCsvModal } from "../../ui/ImportCsvModal";
import { Badge, Button, Card, Checkbox, ErrorBox, Field, FilterBar, Input, Loading, Modal, PageHeader, Pager, RowActions, Select, Table, Td, Textarea } from "../../ui/kit";

const GST_RATES = [0, 5, 12, 18, 28];

const TEMPLATE = [
  {
    sku: "RICE-BAS-25",
    name: "Basmati Rice 25 kg",
    category: "rice-grains",
    brand: "India Gate",
    packSize: "25 kg bag",
    unitLabel: "bag",
    mrp: 2400,
    price: 2150,
    costPrice: 1880,
    gstRate: 5,
    hsn: "1006",
    minOrderQty: 1,
    maxOrderQty: 0,
    lowStockThreshold: 10,
    binLocation: "R1-S2",
    trackInventory: "yes",
    isActive: "yes",
    slabs: "5:2100|20:2050",
    tags: "rice|basmati",
    image: "",
    description: "",
    openingStock: 40,
  },
];

export default function Products() {
  const [importing, setImporting] = useState(false);
  const [editing, setEditing] = useState<AdminProduct | "new" | null>(null);
  const [exportProducts, exportState] = useExportProductsMutation();
  const [importProducts] = useImportProductsMutation();
  const cats = useAdminCategoriesQuery();
  const categories = cats.data?.items ?? [];

  const doExport = async () => {
    try {
      const res = await exportProducts().unwrap();
      if (!res.rows.length) return toast.info("No products to export");
      downloadCsv(`products-${new Date().toLocaleDateString("en-CA")}.csv`, res.rows);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <>
      <PageHeader
        title="Products"
        sub="Manage catalog items, pricing slabs, and storefront visibility"
        actions={
          <>
            <Button variant="secondary" loading={exportState.isLoading} onClick={doExport}>
              <Download className="h-4 w-4" /> Export CSV
            </Button>
            <Button variant="secondary" onClick={() => setImporting(true)}>
              <FileUp className="h-4 w-4" /> Import CSV
            </Button>
            <Button variant="primary" onClick={() => setEditing("new")}>
              <Plus className="h-4 w-4" /> Add product
            </Button>
          </>
        }
      />
      <ProductList categories={categories} onEdit={setEditing} />
      {editing && (
        <ProductForm
          product={editing === "new" ? null : editing}
          categories={categories}
          onClose={() => setEditing(null)}
        />
      )}
      {importing && (
        <ImportCsvModal
          title="Import products from CSV"
          templateName="products-template.csv"
          template={TEMPLATE}
          run={importProducts}
          onClose={() => setImporting(false)}
          help={
            <ul className="list-disc space-y-1 pl-4">
              <li>Rows are matched by <b>sku</b>: an existing SKU is updated, a new one is created. Blank cells leave that field unchanged.</li>
              <li>New products need <b>name, category, mrp, price</b>. Category is the category slug or exact name.</li>
              <li>Lists use <b>|</b>: tags <code>rice|basmati</code>, slabs <code>5:2100|20:2050</code> (min qty:price). Yes/no columns accept yes, no, true, false.</li>
              <li><b>openingStock</b> applies to new products only; the <b>stock</b> column is ignored (use Inventory so changes are logged).</li>
              <li>Tip: export first, edit in Excel or Sheets, then import the same file. You will see a preview before anything is saved.</li>
            </ul>
          }
        />
      )}
    </>
  );
}

/* ---------------- products ---------------- */

function ProductList({
  categories,
  onEdit,
}: {
  categories: AdminCategory[];
  onEdit: (p: AdminProduct) => void;
}) {
  const [params] = useSearchParams();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState(params.get("search") ?? "");
  // following a global-search result while already on this page
  useEffect(() => {
    const q = params.get("search");
    if (q !== null) {
      setSearch(q);
      setPage(1);
    }
  }, [params]);
  const [category, setCategory] = useState("");
  const [active, setActive] = useState("");
  const query = useDebounced(search.trim());
  const { data, isFetching, error } = useAdminProductsQuery({
    page,
    search: query || undefined,
    category: category || undefined,
    active: active || undefined,
  });
  const [save] = useSaveProductMutation();

  return (
    <Card
      padded={false}
      title="Product catalog"
      toolbar={
        <FilterBar
          left={
            <>
              <Input
                aria-label="Search products"
                placeholder="Search name, SKU, brand"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="w-56"
              />
              <Select
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value);
                  setPage(1);
                }}
                className="w-44"
                aria-label="Filter by category"
              >
                <option value="">All categories</option>
                {categories.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name}
                  </option>
                ))}
              </Select>
              <Select
                value={active}
                onChange={(e) => {
                  setActive(e.target.value);
                  setPage(1);
                }}
                className="w-36"
                aria-label="Filter by status"
              >
                <option value="">Any status</option>
                <option value="true">Active</option>
                <option value="false">Hidden</option>
              </Select>
            </>
          }
          right={
            data ? (
              <span className="text-xs font-medium tabular-nums text-m3-on-surface-variant">
                {data.total} {data.total === 1 ? "product" : "products"}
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
            "Category",
            { label: "Price / MRP", align: "right" },
            { label: "GST", align: "right" },
            { label: "Stock", align: "right" },
            "Status",
            { label: "Actions", align: "right" },
          ]}
          empty={!data?.items.length}
        >
          {data?.items.map((p) => (
            <tr key={p._id} className="hover:bg-m3-surface-low">
              <Td>
                <div className="flex items-center gap-2.5">
                  {p.image ? (
                    <img src={p.image} alt="" className="h-9 w-9 shrink-0 rounded-lg object-cover" loading="lazy" />
                  ) : (
                    <div className="h-9 w-9 shrink-0 rounded-lg bg-m3-surface-container" />
                  )}
                  <div className="min-w-0">
                    <p className="font-medium text-m3-on-surface">{p.name}</p>
                    <p className="text-xs text-m3-on-surface-variant">
                      {p.sku}
                      {p.packSize ? ` · ${p.packSize}` : ""}
                    </p>
                  </div>
                </div>
              </Td>
              <Td className="text-m3-on-surface-variant">{typeof p.category === "object" ? p.category.name : ""}</Td>
              <Td align="right" className="tabular-nums">
                <span className="font-medium text-m3-on-surface">{inr(p.price)}</span>{" "}
                <span className="text-xs text-m3-on-surface-variant/75 line-through">{inr(p.mrp)}</span>
                {p.slabs.length > 0 && <p className="text-xs text-m3-success">{p.slabs.length} qty slab(s)</p>}
              </Td>
              <Td align="right" className="tabular-nums">{p.gstRate}%</Td>
              <Td
                align="right"
                className={`tabular-nums ${
                  p.trackInventory && p.stock <= p.lowStockThreshold ? "font-semibold text-m3-error" : ""
                }`}
              >
                {p.trackInventory ? p.stock : "∞"}
              </Td>
              <Td>{p.isActive ? <Badge tone="green">Active</Badge> : <Badge>Hidden</Badge>}</Td>
              <Td align="right">
                <RowActions>
                  <Button size="sm" variant="secondary" onClick={() => onEdit(p)}>
                    Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      save({ _id: p._id, isActive: !p.isActive })
                        .unwrap()
                        .catch((e) => toast.error(errorMessage(e)))
                    }
                  >
                    {p.isActive ? "Hide" : "Show"}
                  </Button>
                </RowActions>
              </Td>
            </tr>
          ))}
        </Table>
      )}
      {data && <Pager page={data.page} pages={data.pages} onChange={setPage} />}
    </Card>
  );
}

function ProductForm({ product, categories, onClose }: { product: AdminProduct | null; categories: AdminCategory[]; onClose: () => void }) {
  const [save, state] = useSaveProductMutation();
  const upload = useAdminUpload();
  const [f, setF] = useState({
    name: product?.name ?? "",
    sku: product?.sku ?? "",
    brand: product?.brand ?? "",
    category: (typeof product?.category === "object" ? product.category._id : product?.category) ?? categories[0]?._id ?? "",
    description: product?.description ?? "",
    packSize: product?.packSize ?? "",
    unitLabel: product?.unitLabel ?? "pack",
    mrp: String(product?.mrp ?? ""),
    price: String(product?.price ?? ""),
    costPrice: String(product?.costPrice ?? ""),
    hsn: product?.hsn ?? "",
    gstRate: String(product?.gstRate ?? 5),
    minOrderQty: String(product?.minOrderQty ?? 1),
    maxOrderQty: String(product?.maxOrderQty ?? 0),
    lowStockThreshold: String(product?.lowStockThreshold ?? 10),
    binLocation: product?.binLocation ?? "",
    trackInventory: product?.trackInventory ?? true,
    openingStock: "0",
    image: product?.image ?? "",
    dietaryType: product?.dietaryType ?? "veg",
    deliveryTag: product?.deliveryTag === "Cold Chain" ? "Cold Chain" : "Standard",
    badge: product?.badge ?? "",
    shelfLife: product?.shelfLife ?? "",
    origin: product?.origin ?? "",
    tags: (product?.tags ?? []).join(", "),
    isActive: product?.isActive ?? true,
  });
  const [slabs, setSlabs] = useState(product?.slabs ?? []);
  // what was loaded, to know whether closing would throw away changes
  const initial = useRef(JSON.stringify({ f, slabs }));
  const dirty = JSON.stringify({ f, slabs }) !== initial.current;
  // a product without a real price would go live at ₹0: block saving until the basics are valid
  const priceError = f.price.trim() === "" || !(Number(f.price) > 0) ? "Enter the wholesale price (more than ₹0)" : "";
  const mrpError = f.mrp.trim() === "" || !(Number(f.mrp) > 0) ? "Enter the MRP (more than ₹0)" : "";
  const slabError = slabs.some((s) => !(s.minQty >= 1) || !(s.price > 0)) ? "Every slab needs a quantity of 1 or more and a price above ₹0 (or remove it)" : "";
  const missing = !f.name.trim() || !f.sku.trim() || !f.category ? "Fill in the name, SKU and category" : "";
  const formError = missing || priceError || mrpError || slabError;  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));
  const settings = useGetStoreSettingsQuery();
  // compare like with like: selling price without GST vs cost without GST
  const net = settings.data?.pricesIncludeGst === false ? Number(f.price) : Number(f.price) / (1 + Number(f.gstRate) / 100);
  const cost = Number(f.costPrice);
  const marginHint =
    cost > 0 && net > 0
      ? `Margin ${inr(net - cost, 2)} per unit (${(((net - cost) / net) * 100).toFixed(1)}%). Updated automatically when goods are received.`
      : "Average purchase cost. Set automatically when goods are received.";

  const submit = async () => {
    try {
      await save({
        _id: product?._id,
        name: f.name,
        sku: f.sku,
        brand: f.brand,
        category: f.category,
        description: f.description,
        packSize: f.packSize,
        unitLabel: f.unitLabel,
        mrp: Number(f.mrp),
        price: Number(f.price),
        ...(f.costPrice !== "" ? { costPrice: Number(f.costPrice) } : {}),
        slabs,
        hsn: f.hsn,
        gstRate: Number(f.gstRate),
        minOrderQty: Number(f.minOrderQty) || 1,
        maxOrderQty: Number(f.maxOrderQty) || 0,
        lowStockThreshold: Number(f.lowStockThreshold) || 0,
        binLocation: f.binLocation,
        trackInventory: f.trackInventory,
        image: f.image,
        dietaryType: f.dietaryType,
        deliveryTag: f.deliveryTag,
        // sent even when empty, so clearing the box removes the badge
        badge: f.badge.trim(),
        shelfLife: f.shelfLife,
        origin: f.origin,
        tags: f.tags.split(",").map((t) => t.trim()).filter(Boolean),
        isActive: f.isActive,
        ...(product ? {} : { openingStock: Number(f.openingStock) || 0 }),
      }).unwrap();
      toast.success("Product saved");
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
      busy={state.isLoading}
      dirty={dirty}
      title={product ? `Edit ${product.name}` : "Add product"}
      footer={
        <>
          {formError && <span className="mr-auto self-center text-xs font-medium text-m3-error">{formError}</span>}
          <Button variant="secondary" disabled={state.isLoading} onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" loading={state.isLoading} disabled={Boolean(formError)} onClick={submit}>
            Save product
          </Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Name *" className="sm:col-span-2"><Input value={f.name} onChange={set("name")} /></Field>
        <Field label="SKU *"><Input value={f.sku} onChange={set("sku")} className="uppercase" /></Field>
        <Field label="Brand"><Input value={f.brand} onChange={set("brand")} /></Field>
        <Field label="Category *">
          <Select value={f.category} onChange={set("category")}>
            {categories.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
          </Select>
        </Field>
        <Field label="Pack size"><Input value={f.packSize} onChange={set("packSize")} placeholder="2.5 kg pack" /></Field>

        <Field label="MRP (₹) *" error={f.mrp !== "" ? mrpError : ""}><Input type="number" min={0} step="0.01" value={f.mrp} onChange={set("mrp")} /></Field>
        <Field label="Wholesale price (₹) *" error={f.price !== "" ? priceError : ""}><Input type="number" min={0} step="0.01" value={f.price} onChange={set("price")} /></Field>
        <Field label="Cost price (₹, excl. GST)" hint={marginHint}><Input type="number" min={0} step="0.01" value={f.costPrice} onChange={set("costPrice")} /></Field>
        <Field label="Unit label"><Input value={f.unitLabel} onChange={set("unitLabel")} placeholder="pack, kg, case" /></Field>
        <Field label="HSN code"><Input value={f.hsn} onChange={set("hsn")} /></Field>
        <Field label="GST rate">
          <Select value={f.gstRate} onChange={set("gstRate")}>
            {GST_RATES.map((r) => <option key={r} value={r}>{r}%</option>)}
          </Select>
        </Field>
        <Field label="Min order qty"><Input type="number" min={1} value={f.minOrderQty} onChange={set("minOrderQty")} /></Field>
        <Field label="Max order qty" hint="0 = no limit"><Input type="number" min={0} value={f.maxOrderQty} onChange={set("maxOrderQty")} /></Field>
        <Field label="Low-stock alert at"><Input type="number" min={0} value={f.lowStockThreshold} onChange={set("lowStockThreshold")} /></Field>

        <Field label="Bin / rack location" hint="Printed on picking lists"><Input value={f.binLocation} onChange={set("binLocation")} placeholder="R3-S2" /></Field>
        {!product && <Field label="Opening stock"><Input type="number" min={0} value={f.openingStock} onChange={set("openingStock")} /></Field>}

        <div className="sm:col-span-3 rounded-2xl bg-m3-surface-low/75 p-3.5 shadow-2xs">
          <span className="mb-2 block text-xs font-semibold tracking-wide text-m3-on-surface-variant">
            Quantity price slabs (wholesale breaks)
          </span>
          <div className="space-y-2">
            {slabs.map((s, i) => (
              <div key={i} className="flex flex-wrap items-center gap-2 text-sm text-m3-on-surface">
                <span className="text-m3-on-surface-variant">Buy</span>
                <Input
                  type="number"
                  min={1}
                  className="w-24"
                  value={s.minQty}
                  aria-label="Slab minimum quantity"
                  onChange={(e) => setSlabs(slabs.map((x, j) => (j === i ? { ...x, minQty: Math.floor(Number(e.target.value)) } : x)))}
                />
                <span className="text-m3-on-surface-variant">or more at ₹</span>
                <Input
                  type="number"
                  min={0}
                  className="w-28"
                  value={s.price}
                  aria-label="Slab price"
                  onChange={(e) => setSlabs(slabs.map((x, j) => (j === i ? { ...x, price: Number(e.target.value) } : x)))}
                />
                <button
                  type="button"
                  onClick={() => setSlabs(slabs.filter((_, j) => j !== i))}
                  aria-label="Remove slab"
                  className="cursor-pointer rounded-full p-1.5 text-m3-on-surface-variant transition-colors hover:bg-m3-error-container/50 hover:text-m3-error"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
            <Button size="sm" variant="secondary" onClick={() => setSlabs([...slabs, { minQty: 10, price: Number(f.price) || 0 }])}>
              <Plus className="h-3.5 w-3.5" /> Add slab
            </Button>
          </div>
        </div>

        <Field label="Image" className="sm:col-span-3">
          <div className="flex items-center gap-3">
            {f.image && (
              <img
                src={f.image}
                alt=""
                className="h-14 w-14 shrink-0 rounded-xl object-cover shadow-xs"
              />
            )}
            <Input
              value={f.image}
              onChange={set("image")}
              placeholder="/images/products/... or upload"
              className="flex-1"
            />
            <label className="m3-state-layer inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-m3-surface-lowest px-4 text-sm font-semibold text-m3-primary shadow-xs transition hover:shadow-sm">
              <Upload className="h-4 w-4" /> Upload
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  try {
                    const url = await upload(file);
                    setF((x) => ({ ...x, image: url }));
                  } catch (err) {
                    toast.error((err as Error).message);
                  }
                }}
              />
            </label>
          </div>
        </Field>
        <Field label="Food type">
          <Select value={f.dietaryType} onChange={set("dietaryType")}>
            <option value="veg">Veg</option>
            <option value="non-veg">Non-veg</option>
            <option value="egg">Egg</option>
            <option value="none">Not food</option>
          </Select>
        </Field>
        <Field label="Handling type">
          <Select value={f.deliveryTag} onChange={set("deliveryTag")}>
            <option value="Standard">Standard Delivery</option>
            <option value="Cold Chain">Cold Chain</option>
          </Select>
        </Field>
        <Field label="Badge"><Input value={f.badge} onChange={set("badge")} placeholder="Bestseller" /></Field>
        <Field label="Shelf life"><Input value={f.shelfLife} onChange={set("shelfLife")} /></Field>
        <Field label="Origin"><Input value={f.origin} onChange={set("origin")} /></Field>
        <Field label="Search tags" hint="Comma separated"><Input value={f.tags} onChange={set("tags")} /></Field>
        <Field label="Description" className="sm:col-span-3"><Textarea value={f.description} onChange={set("description")} /></Field>
        <div className="grid gap-2.5 sm:col-span-3 sm:grid-cols-2">
          <Checkbox
            label="Track stock"
            hint="Deduct inventory on orders and trigger low-stock alerts"
            checked={f.trackInventory}
            onChange={(checked) => setF({ ...f, trackInventory: checked })}
          />
          <Checkbox
            label="Visible on storefront"
            hint="Allow customers to view and order this product"
            checked={f.isActive}
            onChange={(checked) => setF({ ...f, isActive: checked })}
          />
        </div>
      </div>
    </Modal>
  );
}
