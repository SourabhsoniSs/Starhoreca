import { useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { useDebounced } from "../../hooks/useDebounced";
import { inr } from "../../lib/format";
import { errorMessage } from "../../store/api";
import {
  useAdminCategoriesQuery,
  useAdminProductsQuery,
  useAdminSectionsQuery,
  useDeleteSectionMutation,
  useSaveSectionMutation,
  type AdminProductSection,
} from "../../store/adminApi";
import { Badge, Button, Card, Checkbox, ErrorBox, Field, FilterBar, Input, Loading, Modal, PageHeader, RowActions, Select, Table, Td } from "../../ui/kit";

type SelectedProduct = AdminProductSection["products"][number];

interface SectionDraft {
  _id?: string;
  title: string;
  subtitle: string;
  categorySlug: string;
  products: SelectedProduct[];
  includeCategoryProducts: boolean;
  sortOrder: number;
  isActive: boolean;
}

export default function Sections() {
  const { data, isLoading, error } = useAdminSectionsQuery();
  const catsQ = useAdminCategoriesQuery();
  const [save, saveState] = useSaveSectionMutation();
  const [remove] = useDeleteSectionMutation();
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<SectionDraft | null>(null);

  const categories = catsQ.data?.items ?? [];
  const catNameBySlug = useMemo(() => new Map(categories.map((c) => [c.slug, c.name])), [categories]);

  const items = useMemo(() => {
    const list = data?.items ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter((s) =>
      [s.title, s.subtitle, s.categorySlug ? catNameBySlug.get(s.categorySlug) || s.categorySlug : ""].some((v) =>
        v?.toLowerCase().includes(q)
      )
    );
  }, [data?.items, search, catNameBySlug]);

  const openNew = () =>
    setEditing({
      title: "",
      subtitle: "",
      categorySlug: "",
      products: [],
      includeCategoryProducts: false,
      sortOrder: data?.items.length ?? 0,
      isActive: true,
    });

  const openEdit = (s: AdminProductSection) =>
    setEditing({
      _id: s._id,
      title: s.title,
      subtitle: s.subtitle ?? "",
      categorySlug: s.categorySlug ?? "",
      products: s.products ?? [],
      includeCategoryProducts: s.includeCategoryProducts ?? true,
      sortOrder: s.sortOrder ?? 0,
      isActive: s.isActive ?? true,
    });

  const submit = async () => {
    if (!editing) return;
    if (!editing.title.trim()) {
      toast.error("Section title is required");
      return;
    }
    if (!editing.products.length && (!editing.categorySlug || !editing.includeCategoryProducts)) {
      toast.error("Pick at least one product or enable auto-including from a linked category");
      return;
    }
    try {
      await save({
        _id: editing._id,
        title: editing.title.trim(),
        subtitle: editing.subtitle.trim(),
        categorySlug: editing.categorySlug,
        products: editing.products.map((p) => p._id),
        includeCategoryProducts: editing.categorySlug ? editing.includeCategoryProducts : false,
        sortOrder: editing.sortOrder,
        isActive: editing.isActive,
      }).unwrap();
      toast.success("Product section saved");
      setEditing(null);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <>
      <PageHeader
        title="Product sections"
        sub="Create and manage product shelves shown on the homepage"
        actions={
          <Button variant="primary" onClick={openNew}>
            <Plus className="h-4 w-4" /> Create section
          </Button>
        }
      />

      <Card
        padded={false}
        title="Homepage sections"
        toolbar={
          <FilterBar
            left={
              <Input
                placeholder="Search sections"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-56"
              />
            }
            right={
              data ? (
                <span className="text-xs font-medium tabular-nums text-m3-on-surface-variant">
                  {items.length} {items.length === 1 ? "section" : "sections"}
                </span>
              ) : null
            }
          />
        }
      >
        {error ? (
          <ErrorBox message={errorMessage(error)} className="m-5" />
        ) : isLoading ? (
          <Loading />
        ) : (
          <Table
            head={[
              "Section",
              "Linked category",
              { label: "Products", align: "right" },
              { label: "Sort", align: "right" },
              "Status",
              { label: "Actions", align: "right" },
            ]}
            empty={!items.length}
          >
            {items.map((s) => (
              <tr key={s._id} className="hover:bg-m3-surface-low">
                <Td className="max-w-xs">
                  <p className="font-medium text-m3-primary">{s.title}</p>
                  {s.subtitle && <p className="mt-0.5 line-clamp-1 text-xs text-m3-on-surface-variant">{s.subtitle}</p>}
                </Td>
                <Td>
                  {s.categorySlug ? (
                    <Badge tone="blue">{catNameBySlug.get(s.categorySlug) || s.categorySlug}</Badge>
                  ) : (
                    <span className="text-xs text-m3-on-surface-variant/75">Custom mix</span>
                  )}
                </Td>
                <Td align="right" className="text-xs tabular-nums text-m3-on-surface-variant">
                  <span className="font-semibold text-m3-primary">{s.products?.length ?? 0}</span> selected
                  {s.categorySlug && s.includeCategoryProducts && (
                    <span className="block text-[11px] opacity-80">+ category products</span>
                  )}
                </Td>
                <Td align="right" className="tabular-nums text-m3-on-surface-variant">
                  {s.sortOrder}
                </Td>
                <Td>{s.isActive ? <Badge tone="green">Active</Badge> : <Badge>Hidden</Badge>}</Td>
                <Td align="right">
                  <RowActions>
                    <Button size="sm" variant="secondary" onClick={() => openEdit(s)}>
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        save({ _id: s._id, title: s.title, isActive: !s.isActive })
                          .unwrap()
                          .catch((e) => toast.error(errorMessage(e)))
                      }
                    >
                      {s.isActive ? "Hide" : "Show"}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Delete ${s.title}`}
                      onClick={async () => {
                        if (!window.confirm(`Delete section "${s.title}"?`)) return;
                        try {
                          await remove(s._id).unwrap();
                          toast.success("Section deleted");
                        } catch (e) {
                          toast.error(errorMessage(e));
                        }
                      }}
                    >
                      <Trash2 className="h-4 w-4 text-m3-error" />
                    </Button>
                  </RowActions>
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>

      {editing && (
        <SectionModal
          draft={editing}
          setDraft={setEditing}
          categories={categories}
          saving={saveState.isLoading}
          onClose={() => setEditing(null)}
          onSubmit={submit}
        />
      )}
    </>
  );
}

function SectionModal({
  draft,
  setDraft,
  categories,
  saving,
  onClose,
  onSubmit,
}: {
  draft: SectionDraft;
  setDraft: React.Dispatch<React.SetStateAction<SectionDraft | null>>;
  categories: { _id: string; name: string; slug: string }[];
  saving: boolean;
  onClose: () => void;
  onSubmit: () => void;
}) {
  const [search, setSearch] = useState("");
  const [filterCat, setFilterCat] = useState("");
  const query = useDebounced(search.trim());
  const productsQ = useAdminProductsQuery({
    search: query || undefined,
    category: filterCat || undefined,
    active: "true",
    limit: 100,
  });

  const selectedIds = new Set(draft.products.map((p) => p._id));

  const toggleProduct = (p: SelectedProduct) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const exists = prev.products.some((x) => x._id === p._id);
      return {
        ...prev,
        products: exists ? prev.products.filter((x) => x._id !== p._id) : [...prev.products, p],
      };
    });
  };

  const moveProduct = (index: number, delta: -1 | 1) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const target = index + delta;
      if (target < 0 || target >= prev.products.length) return prev;
      const next = [...prev.products];
      [next[index], next[target]] = [next[target]!, next[index]!];
      return { ...prev, products: next };
    });
  };

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={draft._id ? `Edit section: ${draft.title}` : "Create product section"}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" loading={saving} onClick={onSubmit}>
            Save section
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Section title *">
            <Input
              value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              placeholder="e.g. Fresh Dairy or Chef Specials"
            />
          </Field>

          <Field label="Linked category (for icon & See more link)">
            <Select
              value={draft.categorySlug}
              onChange={(e) => {
                const slug = e.target.value;
                setDraft({
                  ...draft,
                  categorySlug: slug,
                  includeCategoryProducts: slug ? draft.includeCategoryProducts : false,
                });
              }}
            >
              <option value="">None (custom product mix)</option>
              {categories.map((c) => (
                <option key={c._id} value={c.slug}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Subtitle">
            <Input
              value={draft.subtitle}
              onChange={(e) => setDraft({ ...draft, subtitle: e.target.value })}
              placeholder="Optional short description shown on desktop"
            />
          </Field>

          <Field label="Sort order" hint="Lower numbers appear first on homepage">
            <Input
              type="number"
              value={draft.sortOrder}
              onChange={(e) => setDraft({ ...draft, sortOrder: Number(e.target.value) })}
            />
          </Field>

          <div className="grid gap-2.5 sm:col-span-2 sm:grid-cols-2">
            <Checkbox
              label="Visible on storefront"
              hint="Display this shelf on the homepage"
              checked={draft.isActive}
              onChange={(checked) => setDraft({ ...draft, isActive: checked })}
            />
            <Checkbox
              label="Auto-include category products"
              hint={
                draft.categorySlug
                  ? "Include all active products from the linked category"
                  : "Pick a linked category above to enable"
              }
              checked={draft.includeCategoryProducts}
              disabled={!draft.categorySlug}
              onChange={(checked) => setDraft({ ...draft, includeCategoryProducts: checked })}
            />
          </div>
        </div>

        {/* Selected Products Chips */}
        <div className="rounded-2xl bg-m3-surface-low p-3.5 shadow-2xs">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold text-m3-on-surface-variant">
              Selected products ({draft.products.length})
            </span>
            {draft.products.length > 0 && (
              <button
                type="button"
                onClick={() => setDraft({ ...draft, products: [] })}
                className="cursor-pointer text-xs font-semibold text-m3-error hover:underline"
              >
                Clear all
              </button>
            )}
          </div>
          {draft.products.length === 0 ? (
            <p className="text-xs text-m3-on-surface-variant/75">
              No specific products picked yet. Select products below
              {draft.categorySlug && draft.includeCategoryProducts
                ? " (or leave empty to show all products from the linked category)"
                : "."}
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {draft.products.map((p, idx) => (
                <span
                  key={p._id}
                  className="inline-flex items-center gap-1.5 rounded-full bg-m3-surface-lowest px-3 py-1 text-xs font-medium text-m3-primary shadow-xs"
                >
                  {idx > 0 && (
                    <button
                      type="button"
                      onClick={() => moveProduct(idx, -1)}
                      aria-label={`Move ${p.name} left`}
                      className="cursor-pointer text-m3-on-surface-variant hover:text-m3-primary"
                    >
                      <ArrowLeft className="h-3 w-3" />
                    </button>
                  )}
                  <span className="max-w-[180px] truncate">{p.name}</span>
                  {idx < draft.products.length - 1 && (
                    <button
                      type="button"
                      onClick={() => moveProduct(idx, 1)}
                      aria-label={`Move ${p.name} right`}
                      className="cursor-pointer text-m3-on-surface-variant hover:text-m3-primary"
                    >
                      <ArrowRight className="h-3 w-3" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => toggleProduct(p)}
                    aria-label={`Remove ${p.name}`}
                    className="ml-0.5 cursor-pointer rounded-full text-m3-on-surface-variant hover:text-m3-error"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Product Picker */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search products by name, SKU, or brand..."
              className="flex-1"
            />
            <Select value={filterCat} onChange={(e) => setFilterCat(e.target.value)} className="w-48">
              <option value="">All categories</option>
              {categories.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </div>

          <div className="max-h-60 divide-y divide-m3-outline-variant/20 overflow-y-auto rounded-2xl bg-m3-surface-lowest m3-elevation-1">
            {productsQ.isFetching && !productsQ.data ? (
              <Loading />
            ) : !productsQ.data?.items.length ? (
              <p className="py-8 text-center text-xs text-m3-on-surface-variant">No matching active products found.</p>
            ) : (
              productsQ.data.items.map((p) => {
                const picked = selectedIds.has(p._id);
                return (
                  <button
                    key={p._id}
                    type="button"
                    onClick={() =>
                      toggleProduct({
                        _id: p._id,
                        name: p.name,
                        sku: p.sku,
                        image: p.image,
                        price: p.price,
                        packSize: p.packSize,
                      })
                    }
                    className={`flex w-full cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5 text-left text-xs transition ${
                      picked ? "bg-m3-secondary-container/45" : "hover:bg-m3-surface-low"
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md ${
                          picked
                            ? "bg-m3-primary text-m3-on-primary shadow-2xs"
                            : "bg-m3-surface-container"
                        }`}
                      >
                        {picked && <Check className="h-3.5 w-3.5" />}
                      </span>
                      {p.image ? (
                        <img src={p.image} alt="" className="h-8 w-8 shrink-0 rounded-lg object-cover" loading="lazy" />
                      ) : (
                        <div className="h-8 w-8 shrink-0 rounded-lg bg-m3-surface-container" />
                      )}
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-m3-on-surface">{p.name}</p>
                        <p className="truncate text-[11px] text-m3-on-surface-variant">
                          {p.sku} {p.packSize ? `· ${p.packSize}` : ""}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 font-bold tabular-nums text-m3-primary">{inr(p.price)}</span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
