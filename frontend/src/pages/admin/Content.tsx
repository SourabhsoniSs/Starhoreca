import { useEffect, useMemo, useState } from "react";
import { Image as ImageIcon, Play, Plus, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { FAQ_CATEGORIES } from "../../data/catalog";
import { partnerInitials } from "../../lib/format";
import { useAdminUpload } from "../../lib/upload";
import { errorMessage } from "../../store/api";
import {
  useAdminBannersQuery,
  useAdminFaqsQuery,
  useAdminTestimonialsQuery,
  useDeleteBannerMutation,
  useDeleteFaqMutation,
  useDeleteTestimonialMutation,
  useSaveBannerMutation,
  useSaveFaqMutation,
  useSaveTestimonialMutation,
} from "../../store/adminApi";
import type { FaqItem, HeroBanner, PartnerTestimonial } from "../../types/store";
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
  RowActions,
  Select,
  Table,
  Tabs,
  Td,
  Textarea,
  ToolbarField,
} from "../../ui/kit";

type TabKey = "banners" | "testimonials" | "faqs";

const THEME_SWATCHES = ["#0B1F3A", "#4E6137", "#6E3F6D", "#1D2C59", "#B84034", "#483E63"];

function ImageUploadField({
  value,
  onChange,
  placeholder,
  previewClassName,
  emptyState,
  onUploadingChange,
}: {
  value: string;
  onChange: (url: string) => void;
  placeholder: string;
  previewClassName?: string;
  emptyState?: React.ReactNode;
  onUploadingChange?: (busy: boolean) => void;
}) {
  const upload = useAdminUpload();
  const [busy, setBusy] = useState(false);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    onUploadingChange?.(true);
    try {
      const url = await upload(file);
      onChange(url);
      toast.success("Image uploaded");
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
      onUploadingChange?.(false);
    }
  };

  return (
    <div className="space-y-2.5">
      {previewClassName ? (
        <div className="overflow-hidden rounded-2xl bg-m3-surface-low shadow-2xs">
          {value ? (
            <img src={value} alt="Preview" className={previewClassName} />
          ) : (
            emptyState
          )}
        </div>
      ) : (
        value && (
          <img
            src={value}
            alt="Preview"
            className="h-14 w-14 rounded-2xl object-cover object-top shadow-xs"
          />
        )
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="flex-1"
        />
        <label className="m3-state-layer inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-m3-surface-lowest px-4 text-sm font-semibold text-m3-primary shadow-xs transition hover:shadow-sm">
          <Upload className="h-4 w-4" />
          {busy ? "Uploading..." : "Upload image"}
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            disabled={busy}
            onChange={handleFile}
          />
        </label>
      </div>
    </div>
  );
}

function ContentRowActions({
  isActive,
  onEdit,
  onToggle,
  onDelete,
}: {
  isActive?: boolean;
  onEdit: () => void;
  onToggle: () => void;
  onDelete: () => void;
}) {
  return (
    <Td align="right">
      <RowActions>
        <Button size="sm" variant="secondary" onClick={onEdit}>
          Edit
        </Button>
        <Button size="sm" variant="ghost" onClick={onToggle}>
          {isActive ? "Hide" : "Show"}
        </Button>
        <Button size="sm" variant="ghost" onClick={onDelete} aria-label="Delete">
          <Trash2 className="h-4 w-4 text-m3-error" />
        </Button>
      </RowActions>
    </Td>
  );
}

export function HeroBannersPage() {
  const [createRequested, setCreateRequested] = useState(false);
  return (
    <>
      <PageHeader
        title="Hero banners"
        sub="Upload multiple full-bleed sliding banners displayed in the homepage hero section"
        actions={
          <Button variant="primary" onClick={() => setCreateRequested(true)}>
            <Plus className="h-4 w-4" /> Add banner
          </Button>
        }
      />
      <HeroBannersTab createRequested={createRequested} onCreateHandled={() => setCreateRequested(false)} />
    </>
  );
}

export function PartnerTestimonialsPage() {
  const [createRequested, setCreateRequested] = useState(false);
  return (
    <>
      <PageHeader
        title="What our partners say about us"
        sub="Add partner details, customize card colors, and add new testimonial cards on the storefront"
        actions={
          <Button variant="primary" onClick={() => setCreateRequested(true)}>
            <Plus className="h-4 w-4" /> Add testimonial
          </Button>
        }
      />
      <TestimonialsTab createRequested={createRequested} onCreateHandled={() => setCreateRequested(false)} />
    </>
  );
}

export function FaqsPage() {
  const [createRequested, setCreateRequested] = useState(false);
  return (
    <>
      <PageHeader
        title="FAQs"
        sub="Create, edit, categorize, and manage frequently asked questions shown on the storefront"
        actions={
          <Button variant="primary" onClick={() => setCreateRequested(true)}>
            <Plus className="h-4 w-4" /> Add FAQ
          </Button>
        }
      />
      <FaqsTab createRequested={createRequested} onCreateHandled={() => setCreateRequested(false)} />
    </>
  );
}

const TAB_CTA_LABEL: Record<TabKey, string> = {
  banners: "Add banner",
  testimonials: "Add testimonial",
  faqs: "Add FAQ",
};

export default function Content() {
  const [tab, setTab] = useState<TabKey>("banners");
  const [createTab, setCreateTab] = useState<TabKey | null>(null);

  return (
    <>
      <PageHeader
        title="Storefront content"
        sub="Manage hero sliding banners, partner testimonials, and FAQs displayed on the homepage"
        actions={
          <Button variant="primary" onClick={() => setCreateTab(tab)}>
            <Plus className="h-4 w-4" /> {TAB_CTA_LABEL[tab]}
          </Button>
        }
      />
      <Tabs
        value={tab}
        onChange={(next) => {
          setCreateTab(null);
          setTab(next);
        }}
        items={[
          { value: "banners", label: "Hero banners" },
          { value: "testimonials", label: "Partner testimonials" },
          { value: "faqs", label: "FAQs" },
        ]}
      />
      {tab === "banners" && (
        <HeroBannersTab
          createRequested={createTab === "banners"}
          onCreateHandled={() => setCreateTab(null)}
        />
      )}
      {tab === "testimonials" && (
        <TestimonialsTab
          createRequested={createTab === "testimonials"}
          onCreateHandled={() => setCreateTab(null)}
        />
      )}
      {tab === "faqs" && (
        <FaqsTab
          createRequested={createTab === "faqs"}
          onCreateHandled={() => setCreateTab(null)}
        />
      )}
    </>
  );
}

/* ---------------- hero banners ---------------- */

function HeroBannersTab({
  createRequested,
  onCreateHandled,
}: {
  createRequested: boolean;
  onCreateHandled: () => void;
}) {
  const { data, isLoading, error } = useAdminBannersQuery();
  const [save, saveState] = useSaveBannerMutation();
  const [remove] = useDeleteBannerMutation();
  const [editing, setEditing] = useState<Partial<HeroBanner> | null>(null);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (!createRequested) return;
    setEditing({
      image: "",
      alt: "",
      badge: "",
      title: "",
      highlightText: "",
      subtitle: "",
      ctaLabel: "",
      ctaLink: "/catalogue",
      sortOrder: data?.items.length ?? 0,
      isActive: true,
    });
    onCreateHandled();
  }, [createRequested, data?.items.length, onCreateHandled]);

  const submit = async () => {
    if (!editing) return;
    if (!editing.image?.trim()) {
      toast.error("Please upload or enter a banner image");
      return;
    }
    try {
      await save(editing).unwrap();
      toast.success("Hero banner saved");
      setEditing(null);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const count = data?.items.length ?? 0;

  return (
    <Card
      padded={false}
      title="Hero banners"
      actions={
        data ? (
          <span className="text-xs font-medium tabular-nums text-m3-on-surface-variant">
            {count} {count === 1 ? "banner" : "banners"}
          </span>
        ) : null
      }
    >
      {error ? (
        <ErrorBox message={errorMessage(error)} className="m-5" />
      ) : isLoading ? (
        <Loading />
      ) : (
        <Table
          head={[
            "Banner preview",
            "Overlay headline",
            "Link",
            { label: "Sort", align: "right" },
            "Status",
            { label: "Actions", align: "right" },
          ]}
          empty={!data?.items.length}
        >
          {data?.items.map((b) => (
            <tr key={b._id} className="hover:bg-m3-surface-low">
              <Td>
                <div className="flex items-center gap-3">
                  <div className="h-14 w-28 shrink-0 overflow-hidden rounded-xl bg-m3-surface-container shadow-xs">
                    <img src={b.image} alt={b.alt || b.title || "Banner"} className="h-full w-full object-cover" />
                  </div>
                  <span className="max-w-[180px] truncate text-xs text-m3-on-surface-variant">{b.alt || "Full-bleed banner"}</span>
                </div>
              </Td>
              <Td>
                {b.title || b.highlightText ? (
                  <p className="text-sm font-medium text-m3-primary">
                    {b.title} <span className="text-m3-tertiary">{b.highlightText}</span>
                  </p>
                ) : (
                  <span className="text-xs text-m3-on-surface-variant/75">Image only (no overlay text)</span>
                )}
              </Td>
              <Td className="text-xs text-m3-on-surface-variant">{b.ctaLink || "—"}</Td>
              <Td align="right" className="tabular-nums text-m3-on-surface-variant">{b.sortOrder ?? 0}</Td>
              <Td>{b.isActive ? <Badge tone="green">Active</Badge> : <Badge>Hidden</Badge>}</Td>
              <ContentRowActions
                isActive={b.isActive}
                onEdit={() => setEditing(b)}
                onToggle={() =>
                  save({ _id: b._id, isActive: !b.isActive })
                    .unwrap()
                    .catch((e) => toast.error(errorMessage(e)))
                }
                onDelete={async () => {
                  if (!window.confirm("Delete this hero banner?")) return;
                  try {
                    await remove(b._id).unwrap();
                    toast.success("Banner deleted");
                  } catch (e) {
                    toast.error(errorMessage(e));
                  }
                }}
              />
            </tr>
          ))}
        </Table>
      )}

      {editing && (
        <Modal
          open
          wide
          onClose={() => setEditing(null)}
          title={editing._id ? "Edit hero banner" : "Upload hero banner"}
          footer={
            <>
              <Button variant="secondary" onClick={() => setEditing(null)}>
                Cancel
              </Button>
              <Button variant="primary" loading={saveState.isLoading || uploading} onClick={submit}>
                Save banner
              </Button>
            </>
          }
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <span className="mb-1.5 block text-xs font-semibold tracking-wide text-m3-on-surface-variant">
                Banner image * (covers full hero section)
              </span>
              <ImageUploadField
                value={editing.image ?? ""}
                onChange={(url) => setEditing((prev) => (prev ? { ...prev, image: url } : prev))}
                placeholder="/uploads/... or paste image URL"
                previewClassName="h-44 w-full object-cover"
                onUploadingChange={setUploading}
                emptyState={
                  <div className="flex h-44 flex-col items-center justify-center gap-2 text-xs text-m3-on-surface-variant">
                    <ImageIcon className="h-8 w-8" />
                    <span>Recommended wide banner image (16:9 / 1920×650 px)</span>
                  </div>
                }
              />
            </div>

            <Field label="Alt text">
              <Input
                value={editing.alt ?? ""}
                onChange={(e) => setEditing({ ...editing, alt: e.target.value })}
                placeholder="Describe the banner for accessibility"
              />
            </Field>
            <Field label="Sort order" hint="Lower numbers appear first">
              <Input
                type="number"
                value={editing.sortOrder ?? 0}
                onChange={(e) => setEditing({ ...editing, sortOrder: Number(e.target.value) })}
              />
            </Field>

            <div className="sm:col-span-2 rounded-2xl bg-m3-surface-low p-3.5 shadow-2xs">
              <p className="mb-3 text-xs font-semibold text-m3-on-surface-variant">
                Optional overlay text &amp; button (leave blank if your uploaded banner image already contains text)
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Top badge">
                  <Input
                    value={editing.badge ?? ""}
                    onChange={(e) => setEditing({ ...editing, badge: e.target.value })}
                    placeholder="e.g. FRESH ARRIVALS"
                  />
                </Field>
                <Field label="Headline">
                  <Input
                    value={editing.title ?? ""}
                    onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                    placeholder="e.g. Kitchen supplies at"
                  />
                </Field>
                <Field label="Highlighted gold text">
                  <Input
                    value={editing.highlightText ?? ""}
                    onChange={(e) => setEditing({ ...editing, highlightText: e.target.value })}
                    placeholder="e.g. transparent rates"
                  />
                </Field>
                <Field label="Button label">
                  <Input
                    value={editing.ctaLabel ?? ""}
                    onChange={(e) => setEditing({ ...editing, ctaLabel: e.target.value })}
                    placeholder="e.g. Browse Catalogue"
                  />
                </Field>
                <Field label="Click destination link" className="sm:col-span-2">
                  <Input
                    value={editing.ctaLink ?? ""}
                    onChange={(e) => setEditing({ ...editing, ctaLink: e.target.value })}
                    placeholder="/catalogue"
                  />
                </Field>
                <Field label="Subtitle" className="sm:col-span-2">
                  <Textarea
                    value={editing.subtitle ?? ""}
                    onChange={(e) => setEditing({ ...editing, subtitle: e.target.value })}
                    placeholder="Short supporting line"
                  />
                </Field>
              </div>
            </div>

            <Checkbox
              label="Visible on storefront"
              hint="Include this banner in the homepage hero carousel"
              checked={editing.isActive ?? true}
              onChange={(checked) => setEditing({ ...editing, isActive: checked })}
              className="sm:col-span-2"
            />
          </div>
        </Modal>
      )}
    </Card>
  );
}

/* ---------------- partner testimonials ---------------- */

function TestimonialsTab({
  createRequested,
  onCreateHandled,
}: {
  createRequested: boolean;
  onCreateHandled: () => void;
}) {
  const { data, isLoading, error } = useAdminTestimonialsQuery();
  const [save, saveState] = useSaveTestimonialMutation();
  const [remove] = useDeleteTestimonialMutation();
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<Partial<PartnerTestimonial> | null>(null);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (!createRequested) return;
    setEditing({
      partnerName: "",
      role: "",
      brandName: "",
      outletType: "",
      city: "",
      quote: "",
      fullStory: "",
      savingsMetric: "",
      savingsLabel: "",
      partnerSince: "",
      portraitImage: "",
      themeBg: "#0B1F3A",
      avatarInitials: "",
      sortOrder: data?.items.length ?? 0,
      isActive: true,
    });
    onCreateHandled();
  }, [createRequested, data?.items.length, onCreateHandled]);

  const visibleItems = useMemo(() => {
    const list = data?.items ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter((t) =>
      [t.partnerName, t.brandName, t.city, t.role, t.quote].some((v) => v?.toLowerCase().includes(q))
    );
  }, [data?.items, search]);

  const submit = async () => {
    if (!editing) return;
    if (!editing.partnerName?.trim() || !editing.brandName?.trim() || !editing.quote?.trim()) {
      toast.error("Partner name, brand name, and quote are required");
      return;
    }
    try {
      await save(editing).unwrap();
      toast.success("Partner testimonial saved");
      setEditing(null);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <Card
      padded={false}
      title="Partner testimonials"
      toolbar={
        <FilterBar
          left={
            <Input
              placeholder="Search partner, brand, city"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-56"
            />
          }
          right={
            data ? (
              <span className="text-xs font-medium tabular-nums text-m3-on-surface-variant">
                {visibleItems.length} {visibleItems.length === 1 ? "card" : "cards"}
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
            "Partner",
            "Brand",
            "Quote",
            { label: "Sort", align: "right" },
            "Status",
            { label: "Actions", align: "right" },
          ]}
          empty={!visibleItems.length}
        >
          {visibleItems.map((t) => (
            <tr key={t._id} className="hover:bg-m3-surface-low">
              <Td>
                <div className="flex items-center gap-2.5">
                  <span
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full text-xs font-bold text-white"
                    style={{ backgroundColor: t.themeBg || "#0B1F3A" }}
                  >
                    {t.portraitImage ? (
                      <img src={t.portraitImage} alt={t.partnerName} className="h-full w-full object-cover" />
                    ) : (
                      t.avatarInitials || "SH"
                    )}
                  </span>
                  <div>
                    <p className="font-medium text-m3-primary">{t.partnerName}</p>
                    <p className="text-xs text-m3-on-surface-variant">{[t.role, t.city].filter(Boolean).join(" · ")}</p>
                  </div>
                </div>
              </Td>
              <Td>
                <p className="font-medium text-m3-on-surface">{t.brandName}</p>
                {t.savingsMetric && <p className="text-xs text-m3-success">{t.savingsMetric}</p>}
              </Td>
              <Td className="max-w-xs">
                <p className="line-clamp-2 text-xs text-m3-on-surface-variant">&ldquo;{t.quote}&rdquo;</p>
              </Td>
              <Td align="right" className="tabular-nums text-m3-on-surface-variant">{t.sortOrder ?? 0}</Td>
              <Td>{t.isActive ? <Badge tone="green">Active</Badge> : <Badge>Hidden</Badge>}</Td>
              <ContentRowActions
                isActive={t.isActive}
                onEdit={() => setEditing(t)}
                onToggle={() =>
                  save({ _id: t._id, isActive: !t.isActive })
                    .unwrap()
                    .catch((e) => toast.error(errorMessage(e)))
                }
                onDelete={async () => {
                  if (!window.confirm(`Delete testimonial from ${t.partnerName}?`)) return;
                  try {
                    await remove(t._id).unwrap();
                    toast.success("Testimonial deleted");
                  } catch (e) {
                    toast.error(errorMessage(e));
                  }
                }}
              />
            </tr>
          ))}
        </Table>
      )}

      {editing && (
        <Modal
          open
          wide
          onClose={() => setEditing(null)}
          title={editing._id ? `Edit partner card: ${editing.partnerName}` : "Add new partner card"}
          footer={
            <>
              <Button variant="secondary" onClick={() => setEditing(null)}>
                Cancel
              </Button>
              <Button variant="primary" loading={saveState.isLoading || uploading} onClick={submit}>
                Save testimonial
              </Button>
            </>
          }
        >
          <div className="grid gap-5 lg:grid-cols-[1fr_240px]">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Partner name *">
                <Input
                  value={editing.partnerName ?? ""}
                  onChange={(e) => setEditing({ ...editing, partnerName: e.target.value })}
                  placeholder="e.g. Chef Kabir Malhotra"
                />
              </Field>
              <Field label="Brand / Business name *">
                <Input
                  value={editing.brandName ?? ""}
                  onChange={(e) => setEditing({ ...editing, brandName: e.target.value })}
                  placeholder="e.g. Saffron & Ember Kitchens"
                />
              </Field>
              <Field label="Role / Designation">
                <Input
                  value={editing.role ?? ""}
                  onChange={(e) => setEditing({ ...editing, role: e.target.value })}
                  placeholder="e.g. Founder / Culinary Director"
                />
              </Field>
              <Field label="City">
                <Input
                  value={editing.city ?? ""}
                  onChange={(e) => setEditing({ ...editing, city: e.target.value })}
                  placeholder="e.g. Mumbai"
                />
              </Field>
              <Field label="Outlet type">
                <Input
                  value={editing.outletType ?? ""}
                  onChange={(e) => setEditing({ ...editing, outletType: e.target.value })}
                  placeholder="e.g. Multi-Outlet Restaurant"
                />
              </Field>
              <Field label="Partner since">
                <Input
                  value={editing.partnerSince ?? ""}
                  onChange={(e) => setEditing({ ...editing, partnerSince: e.target.value })}
                  placeholder="e.g. Partner since 2023"
                />
              </Field>

              <Field label="Portrait photo" className="sm:col-span-2">
                <ImageUploadField
                  value={editing.portraitImage ?? ""}
                  onChange={(url) => setEditing((prev) => (prev ? { ...prev, portraitImage: url } : prev))}
                  placeholder="/uploads/... or paste image URL"
                  onUploadingChange={setUploading}
                />
              </Field>

              <Field label="Short quote (shown on card) *" className="sm:col-span-2">
                <Textarea
                  value={editing.quote ?? ""}
                  onChange={(e) => setEditing({ ...editing, quote: e.target.value })}
                  placeholder="Highlight quote from the partner..."
                />
              </Field>
              <Field label="Full story (shown when card is clicked)" className="sm:col-span-2">
                <Textarea
                  value={editing.fullStory ?? ""}
                  onChange={(e) => setEditing({ ...editing, fullStory: e.target.value })}
                  placeholder="Optional detailed story shown inside the modal..."
                />
              </Field>

              <Field label="Result metric">
                <Input
                  value={editing.savingsMetric ?? ""}
                  onChange={(e) => setEditing({ ...editing, savingsMetric: e.target.value })}
                  placeholder="e.g. 12% Saved"
                />
              </Field>
              <Field label="Result description">
                <Input
                  value={editing.savingsLabel ?? ""}
                  onChange={(e) => setEditing({ ...editing, savingsLabel: e.target.value })}
                  placeholder="e.g. Monthly procurement savings"
                />
              </Field>

              <div>
                <span className="mb-1.5 block text-xs font-semibold tracking-wide text-m3-on-surface-variant">
                  Card background color
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {THEME_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      aria-label={`Select color ${hex}`}
                      onClick={() => setEditing({ ...editing, themeBg: hex })}
                      className={`h-7 w-7 cursor-pointer rounded-full transition ${
                        editing.themeBg === hex
                          ? "scale-110 ring-2 ring-m3-tertiary ring-offset-2"
                          : "shadow-xs hover:scale-105"
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                  <input
                    type="color"
                    value={editing.themeBg || "#0B1F3A"}
                    onChange={(e) => setEditing({ ...editing, themeBg: e.target.value })}
                    aria-label="Custom card color"
                    className="h-7 w-9 cursor-pointer rounded-lg bg-m3-surface-lowest p-0.5 shadow-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <Field label="Badge initials" hint="Auto if empty">
                  <Input
                    maxLength={4}
                    value={editing.avatarInitials ?? ""}
                    onChange={(e) => setEditing({ ...editing, avatarInitials: e.target.value.toUpperCase() })}
                    placeholder="KM"
                  />
                </Field>
                <Field label="Sort order">
                  <Input
                    type="number"
                    value={editing.sortOrder ?? 0}
                    onChange={(e) => setEditing({ ...editing, sortOrder: Number(e.target.value) })}
                  />
                </Field>
              </div>

              <Checkbox
                label="Visible on storefront"
                hint="Show this testimonial card on the homepage"
                checked={editing.isActive ?? true}
                onChange={(checked) => setEditing({ ...editing, isActive: checked })}
                className="sm:col-span-2"
              />
            </div>

            {/* Live Card Preview */}
            {(() => {
              const previewInitials = partnerInitials(
                editing.partnerName,
                editing.brandName,
                editing.avatarInitials
              );
              return (
                <div className="flex flex-col items-center">
                  <span className="mb-2 text-xs font-semibold text-m3-on-surface-variant">Storefront card preview</span>
                  <div
                    style={{ backgroundColor: editing.themeBg || "#0B1F3A" }}
                    className="flex h-[320px] w-[235px] flex-col justify-between overflow-hidden rounded-2xl p-4 text-left text-white m3-elevation-2"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-[10px] font-extrabold text-[#1C1C1C]">
                          {previewInitials}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-white">
                            {editing.brandName || "Brand Name"}
                          </p>
                          <p className="truncate text-[10px] text-white/80">
                            {[editing.role, editing.city].filter(Boolean).join(" • ") || "Role • City"}
                          </p>
                        </div>
                      </div>
                      <p className="mt-4 line-clamp-3 text-sm font-medium leading-snug text-white">
                        &ldquo;{editing.quote || "Partner quote appears here..."}&rdquo;
                      </p>
                    </div>

                    <div className="mt-auto flex items-end justify-between pt-3">
                      <div className="pb-1 pr-2">
                        {(editing.partnerName || "Partner Name")
                          .replace(/^Chef\s+/i, "")
                          .split(" ")
                          .slice(0, 2)
                          .map((part, i) => (
                            <span key={i} className="block text-lg font-bold leading-tight text-white/35">
                              {part}
                            </span>
                          ))}
                      </div>
                      <div className="relative flex h-28 w-24 shrink-0 items-center justify-center overflow-hidden rounded-t-2xl bg-white/15 shadow-sm">
                        {editing.portraitImage ? (
                          <img
                            src={editing.portraitImage}
                            alt=""
                            className="h-full w-full object-cover object-top"
                          />
                        ) : (
                          <span className="text-lg font-extrabold text-white/80">
                            {previewInitials}
                          </span>
                        )}
                        <span className="absolute bottom-1.5 right-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/75 text-white">
                          <Play className="ml-0.5 h-2.5 w-2.5 fill-current" />
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        </Modal>
      )}
    </Card>
  );
}

/* ---------------- faqs ---------------- */

function FaqsTab({
  createRequested,
  onCreateHandled,
}: {
  createRequested: boolean;
  onCreateHandled: () => void;
}) {
  const { data, isLoading, error } = useAdminFaqsQuery();
  const [save, saveState] = useSaveFaqMutation();
  const [remove] = useDeleteFaqMutation();
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [editing, setEditing] = useState<Partial<FaqItem> | null>(null);

  const existingCategories = useMemo(
    () => Array.from(new Set([...FAQ_CATEGORIES, ...(data?.items.map((f) => f.category) ?? [])])),
    [data?.items]
  );

  useEffect(() => {
    if (!createRequested) return;
    setEditing({
      category: categoryFilter || FAQ_CATEGORIES[0],
      question: "",
      answer: "",
      sortOrder: data?.items.length ?? 0,
      isActive: true,
    });
    onCreateHandled();
  }, [createRequested, categoryFilter, data?.items.length, onCreateHandled]);

  const visibleItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data?.items ?? []).filter((f) => {
      if (categoryFilter && f.category !== categoryFilter) return false;
      if (q && !f.question.toLowerCase().includes(q) && !f.answer.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [data?.items, categoryFilter, search]);

  const submit = async () => {
    if (!editing) return;
    if (!editing.category?.trim() || !editing.question?.trim() || !editing.answer?.trim()) {
      toast.error("Category, question, and answer are required");
      return;
    }
    try {
      await save(editing).unwrap();
      toast.success("FAQ saved");
      setEditing(null);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <Card
      padded={false}
      title="FAQs"
      toolbar={
        <FilterBar
          left={
            <>
              <Input
                placeholder="Search questions or answers"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-56"
              />
              <ToolbarField label="Category">
                <Select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="w-48"
                  aria-label="Filter FAQs by category"
                >
                  <option value="">All categories</option>
                  {existingCategories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </Select>
              </ToolbarField>
            </>
          }
          right={
            data ? (
              <span className="text-xs font-medium tabular-nums text-m3-on-surface-variant">
                {visibleItems.length} {visibleItems.length === 1 ? "FAQ" : "FAQs"}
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
            "Question & Answer",
            { label: "Sort", align: "right" },
            "Status",
            { label: "Actions", align: "right" },
          ]}
          empty={!visibleItems.length}
        >
          {visibleItems.map((f) => (
            <tr key={f._id} className="hover:bg-m3-surface-low">
              <Td>
                <Badge tone="blue">{f.category}</Badge>
              </Td>
              <Td className="max-w-lg">
                <p className="font-medium text-m3-primary">{f.question}</p>
                <p className="mt-0.5 line-clamp-2 text-xs text-m3-on-surface-variant">{f.answer}</p>
              </Td>
              <Td align="right" className="tabular-nums text-m3-on-surface-variant">{f.sortOrder ?? 0}</Td>
              <Td>{f.isActive ? <Badge tone="green">Active</Badge> : <Badge>Hidden</Badge>}</Td>
              <ContentRowActions
                isActive={f.isActive}
                onEdit={() => setEditing(f)}
                onToggle={() =>
                  save({ _id: f._id, isActive: !f.isActive })
                    .unwrap()
                    .catch((e) => toast.error(errorMessage(e)))
                }
                onDelete={async () => {
                  if (!window.confirm("Delete this FAQ?")) return;
                  try {
                    await remove(f._id).unwrap();
                    toast.success("FAQ deleted");
                  } catch (e) {
                    toast.error(errorMessage(e));
                  }
                }}
              />
            </tr>
          ))}
        </Table>
      )}

      {editing && (
        <Modal
          open
          wide
          onClose={() => setEditing(null)}
          title={editing._id ? "Edit FAQ" : "Add FAQ"}
          footer={
            <>
              <Button variant="secondary" onClick={() => setEditing(null)}>
                Cancel
              </Button>
              <Button variant="primary" loading={saveState.isLoading} onClick={submit}>
                Save FAQ
              </Button>
            </>
          }
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Category *" hint="Select a preset or type a new category">
              <Input
                list="faq-category-options"
                value={editing.category ?? ""}
                onChange={(e) => setEditing({ ...editing, category: e.target.value })}
                placeholder="e.g. About us"
              />
              <datalist id="faq-category-options">
                {existingCategories.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </Field>
            <Field label="Sort order">
              <Input
                type="number"
                value={editing.sortOrder ?? 0}
                onChange={(e) => setEditing({ ...editing, sortOrder: Number(e.target.value) })}
              />
            </Field>
            <Field label="Question *" className="sm:col-span-2">
              <Input
                value={editing.question ?? ""}
                onChange={(e) => setEditing({ ...editing, question: e.target.value })}
                placeholder="Enter the frequently asked question..."
              />
            </Field>
            <Field label="Answer *" className="sm:col-span-2">
              <Textarea
                rows={4}
                value={editing.answer ?? ""}
                onChange={(e) => setEditing({ ...editing, answer: e.target.value })}
                placeholder="Enter the clear answer..."
              />
            </Field>
            <Checkbox
              label="Visible on storefront"
              hint="Show this FAQ item in the storefront help accordion"
              checked={editing.isActive ?? true}
              onChange={(checked) => setEditing({ ...editing, isActive: checked })}
              className="sm:col-span-2"
            />
          </div>
        </Modal>
      )}
    </Card>
  );
}
