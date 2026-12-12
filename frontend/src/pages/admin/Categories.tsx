import { useMemo, useState } from "react";
import { Plus, Upload } from "lucide-react";
import { toast } from "sonner";
import { useAdminUpload } from "../../lib/upload";
import { errorMessage } from "../../store/api";
import {
  useAdminCategoriesQuery,
  useDeleteCategoryMutation,
  useSaveCategoryMutation,
  type AdminCategory,
} from "../../store/adminApi";
import { Badge, Button, Card, Checkbox, ErrorBox, Field, FilterBar, Input, Loading, Modal, PageHeader, RowActions, Table, Td, Textarea } from "../../ui/kit";

export default function Categories() {
  const { data, isLoading, error } = useAdminCategoriesQuery();
  const [save, state] = useSaveCategoryMutation();
  const [remove] = useDeleteCategoryMutation();
  const upload = useAdminUpload();
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<Partial<AdminCategory> | null>(null);

  const items = useMemo(() => {
    const list = data?.items ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter((c) => [c.name, c.shortName, c.slug].some((v) => v?.toLowerCase().includes(q)));
  }, [data?.items, search]);

  const submit = async () => {
    if (!editing) return;
    try {
      await save(editing).unwrap();
      toast.success("Category saved");
      setEditing(null);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <>
      <PageHeader
        title="Categories"
        sub="Organize storefront categories, badges, and display order"
        actions={
          <Button variant="primary" onClick={() => setEditing({ name: "", isActive: true, sortOrder: data?.items.length ?? 0 })}>
            <Plus className="h-4 w-4" /> Add category
          </Button>
        }
      />
      <Card
        padded={false}
        title="Categories"
        toolbar={
          <FilterBar
            left={
              <Input
                placeholder="Search categories"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-56"
              />
            }
            right={
              data ? (
                <span className="text-xs font-medium tabular-nums text-m3-on-surface-variant">
                  {items.length} {items.length === 1 ? "category" : "categories"}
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
              "Category",
              "Slug",
              { label: "Products", align: "right" },
              { label: "Sort", align: "right" },
              "Status",
              { label: "Actions", align: "right" },
            ]}
            empty={!items.length}
          >
            {items.map((c) => (
              <tr key={c._id} className="hover:bg-m3-surface-low">
                <Td>
                  <div className="flex items-center gap-2.5">
                    {c.image ? (
                      <img src={c.image} alt="" className="h-8 w-8 rounded-lg object-cover" loading="lazy" />
                    ) : (
                      <div className="h-8 w-8 rounded-lg bg-m3-surface-container" />
                    )}
                    <span className="font-medium text-m3-on-surface">
                      {c.name} {c.featured && <Badge tone="amber">Featured</Badge>}
                    </span>
                  </div>
                </Td>
                <Td className="text-xs text-m3-on-surface-variant">{c.slug}</Td>
                <Td align="right" className="tabular-nums">{c.productCount ?? 0}</Td>
                <Td align="right" className="tabular-nums text-m3-on-surface-variant">{c.sortOrder ?? 0}</Td>
                <Td>{c.isActive ? <Badge tone="green">Active</Badge> : <Badge>Hidden</Badge>}</Td>
                <Td align="right">
                  <RowActions>
                    <Button size="sm" variant="secondary" onClick={() => setEditing(c)}>
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        save({ _id: c._id, isActive: !c.isActive })
                          .unwrap()
                          .catch((e) => toast.error(errorMessage(e)))
                      }
                    >
                      {c.isActive ? "Hide" : "Show"}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-m3-error"
                      onClick={async () => {
                        if (!window.confirm(`Delete ${c.name}?`)) return;
                        try {
                          await remove(c._id).unwrap();
                          toast.success("Category deleted");
                        } catch (e) {
                          toast.error(errorMessage(e));
                        }
                      }}
                    >
                      Delete
                    </Button>
                  </RowActions>
                </Td>
              </tr>
            ))}
          </Table>
        )}

        {editing && (
          <Modal
            open
            onClose={() => setEditing(null)}
            title={editing._id ? "Edit category" : "Add category"}
            footer={
              <>
                <Button variant="secondary" onClick={() => setEditing(null)}>
                  Cancel
                </Button>
                <Button variant="primary" loading={state.isLoading} onClick={submit}>
                  Save
                </Button>
              </>
            }
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Name *">
                <Input value={editing.name ?? ""} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
              </Field>
              <Field label="Short name">
                <Input
                  value={editing.shortName ?? ""}
                  onChange={(e) => setEditing({ ...editing, shortName: e.target.value })}
                />
              </Field>
              <Field label="Image" className="sm:col-span-2">
                <div className="flex items-center gap-3">
                  {editing.image && (
                    <img
                      src={editing.image}
                      alt=""
                      className="h-12 w-12 rounded-xl object-cover shadow-xs"
                    />
                  )}
                  <Input
                    value={editing.image ?? ""}
                    onChange={(e) => setEditing({ ...editing, image: e.target.value })}
                    placeholder="/images/categories/... or upload"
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
                          setEditing((prev) => (prev ? { ...prev, image: url } : prev));
                        } catch (err) {
                          toast.error((err as Error).message);
                        }
                      }}
                    />
                  </label>
                </div>
              </Field>
              <Field label="Sort order">
                <Input
                  type="number"
                  value={editing.sortOrder ?? 0}
                  onChange={(e) => setEditing({ ...editing, sortOrder: Number(e.target.value) })}
                />
              </Field>
              <Field label="Badge">
                <Input value={editing.badge ?? ""} onChange={(e) => setEditing({ ...editing, badge: e.target.value })} />
              </Field>
              <Field label="Description" className="sm:col-span-2">
                <Textarea
                  value={editing.description ?? ""}
                  onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                />
              </Field>
              <div className="grid gap-2.5 sm:col-span-2 sm:grid-cols-2">
                <Checkbox
                  label="Featured"
                  hint="Highlight in storefront category strips"
                  checked={editing.featured ?? false}
                  onChange={(checked) => setEditing({ ...editing, featured: checked })}
                />
                <Checkbox
                  label="Visible"
                  hint="Show this category on the storefront"
                  checked={editing.isActive ?? true}
                  onChange={(checked) => setEditing({ ...editing, isActive: checked })}
                />
              </div>
            </div>
          </Modal>
        )}
      </Card>
    </>
  );
}
