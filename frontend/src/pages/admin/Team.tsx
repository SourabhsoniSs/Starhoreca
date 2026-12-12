import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Check, Plus } from "lucide-react";
import { toast } from "sonner";
import { date, dateTime } from "../../lib/format";
import { useAppSelector } from "../../store";
import { errorMessage } from "../../store/api";
import {
  ADMIN_AREAS,
  useAccessQuery,
  useAuditQuery,
  useSaveTeamMemberMutation,
  useTeamQuery,
  type AdminRole,
  type Area,
  type AuditEntry,
  type TeamMember,
} from "../../store/opsApi";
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
  Table,
  Td,
  ToolbarField,
} from "../../ui/kit";

export const ROLE_INFO: Record<AdminRole, { label: string; can: string }> = {
  owner: { label: "Owner", can: "Everything, including settings, team and audit log" },
  manager: { label: "Manager", can: "Everything except store settings, team and audit log" },
  accountant: { label: "Accountant", can: "Dashboard, orders, customers, payments & dues, purchases & reports" },
  warehouse: { label: "Warehouse", can: "Dashboard, orders, inventory, purchases (receiving goods), delivery team" },
  custom: { label: "Custom sections", can: "Only the specific sections picked for this staff member" },
};

const SECTION_META: { area: Area; label: string; desc: string }[] = [
  { area: "dashboard", label: "Dashboard", desc: "KPIs, alerts & revenue overview" },
  { area: "orders", label: "Orders & invoices", desc: "Orders, standing orders & GST invoices" },
  { area: "support", label: "Support & returns", desc: "Customer tickets & return requests" },
  { area: "catalog", label: "Products & catalog", desc: "Products, categories, pricing & product sections" },
  { area: "inventory", label: "Inventory", desc: "Stock counts & adjustments" },
  { area: "purchases", label: "Purchases & suppliers", desc: "Suppliers, POs & receiving goods" },
  { area: "customers", label: "Customers", desc: "B2B buyers, verification & credit limits" },
  { area: "delivery", label: "Delivery team", desc: "Drivers & delivery dispatch" },
  { area: "finance", label: "Payments & dues", desc: "Payments received, dues & ageing" },
  { area: "reports", label: "Reports", desc: "Sales, GST & margin reports" },
  { area: "content", label: "Website banners & FAQs", desc: "Hero banners, partner testimonials & FAQs" },
  { area: "settings", label: "Store settings", desc: "Business info, GST, social links & checkout rules" },
  { area: "team", label: "Team & access", desc: "Staff logins, section access & audit log" },
];

const SECTION_LABEL: Record<Area, string> = Object.fromEntries(
  SECTION_META.map((s) => [s.area, s.label])
) as Record<Area, string>;

const ROLE_PRESET_AREAS: Record<Exclude<AdminRole, "custom">, Area[]> = {
  owner: [...ADMIN_AREAS],
  manager: ADMIN_AREAS.filter((a) => a !== "settings" && a !== "team"),
  accountant: ["dashboard", "orders", "customers", "finance", "purchases", "reports"],
  warehouse: ["dashboard", "orders", "inventory", "purchases", "delivery"],
};

function sameAreaSet(a: readonly Area[], b: readonly Area[]) {
  if (a.length !== b.length) return false;
  const set = new Set(b);
  return a.every((x) => set.has(x));
}

/* ---------------- team & roles ---------------- */

export default function Team() {
  const { data, isLoading, error } = useTeamQuery();
  const me = useAppSelector((s) => s.auth.admin?.user._id);
  // only owners may add admins or change roles, sections and passwords (the server enforces this too)
  const isOwner = useAccessQuery(me ?? "", { skip: !me }).data?.adminRole === "owner";
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<Partial<TeamMember> | null>(null);

  const items = data?.items ?? [];
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        (u.email ?? "").toLowerCase().includes(q) ||
        (u.phone ?? "").toLowerCase().includes(q)
    );
  }, [items, search]);

  return (
    <>
      <PageHeader
        title="Team & access"
        sub="Manage staff logins, roles, and section-level access permissions."
        actions={
          isOwner ? (
            <Button onClick={() => setEditing({ adminRole: "custom", adminAreas: ["dashboard", "orders"], isActive: true })}>
              <Plus className="h-4 w-4" /> Add team member
            </Button>
          ) : (
            <span className="text-xs text-m3-on-surface-variant">Only an owner can add or change team members</span>
          )
        }
      />
      {error && <ErrorBox message={errorMessage(error)} className="mb-4" />}
      <Card
        padded={false}
        title="Staff members"
        toolbar={
          <FilterBar
            left={
              <>
                <Input
                  placeholder="Search name, email, or mobile"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-72 max-w-full"
                  aria-label="Search team members"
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
                {data
                  ? filtered.length === items.length
                    ? `${items.length} member${items.length === 1 ? "" : "s"}`
                    : `${filtered.length} of ${items.length} members`
                  : "—"}
              </span>
            }
          />
        }
      >
        {isLoading ? (
          <Loading />
        ) : (
          <Table
            head={[
              "Name",
              "Sign-in",
              "Role",
              "Sections allowed",
              "Last login",
              "Status",
              { label: "Actions", align: "right" },
            ]}
            empty={!filtered.length}
            emptyText={error ? "Unable to load staff members." : search ? "No matching team members found." : undefined}
          >
            {filtered.map((u) => {
              const areas = u.adminAreas?.length ? u.adminAreas : ROLE_PRESET_AREAS[u.adminRole === "custom" ? "warehouse" : u.adminRole];
              const isAll = u.adminRole === "owner" || areas.length >= ADMIN_AREAS.length;
              return (
                <tr key={u._id}>
                  <Td className="font-medium text-m3-on-surface">
                    {u.name}
                    {u._id === me && <span className="ml-1 text-xs text-m3-on-surface-variant">(you)</span>}
                  </Td>
                  <Td className="text-xs text-m3-on-surface-variant">
                    {u.email}
                    {u.phone && <p>{u.phone}</p>}
                  </Td>
                  <Td>
                    <Badge tone={u.adminRole === "owner" ? "violet" : u.adminRole === "custom" ? "amber" : "blue"}>
                      {ROLE_INFO[u.adminRole]?.label ?? u.adminRole}
                    </Badge>
                  </Td>
                  <Td className="max-w-xs">
                    {isAll ? (
                      <Badge tone="violet">All {ADMIN_AREAS.length} sections</Badge>
                    ) : (
                      <div className="flex flex-wrap gap-1" title={areas.map((a) => SECTION_LABEL[a] ?? a).join(", ")}>
                        {areas.slice(0, 3).map((a) => (
                          <Badge key={a} tone="gray">
                            {SECTION_LABEL[a] ?? a}
                          </Badge>
                        ))}
                        {areas.length > 3 && <Badge tone="blue">+{areas.length - 3} more</Badge>}
                      </div>
                    )}
                  </Td>
                  <Td className="text-xs text-m3-on-surface-variant">{u.lastLoginAt ? dateTime(u.lastLoginAt) : "Never"}</Td>
                  <Td>{u.isActive ? <Badge tone="green">Active</Badge> : <Badge tone="red">Disabled</Badge>}</Td>
                  <Td align="right">
                    <RowActions>
                      {isOwner && (
                        <Button size="sm" variant="secondary" onClick={() => setEditing(u)}>
                          Edit
                        </Button>
                      )}
                      <Link
                        to={`/admin/audit?by=${u._id}`}
                        className="m3-state-layer m3-ease inline-flex h-8 shrink-0 items-center justify-center whitespace-nowrap rounded-full bg-m3-secondary-container px-3 text-xs font-semibold text-m3-on-secondary-container transition-all duration-150 hover:shadow-xs"
                      >
                        Activity
                      </Link>
                    </RowActions>
                  </Td>
                </tr>
              );
            })}
          </Table>
        )}
      </Card>
      <Card title="Role presets & section access" className="mt-5">
        <ul className="space-y-1.5 text-sm">
          {(Object.keys(ROLE_INFO) as AdminRole[]).map((r) => (
            <li key={r}>
              <b>{ROLE_INFO[r].label}:</b> <span className="text-m3-on-surface-variant">{ROLE_INFO[r].can}</span>
            </li>
          ))}
        </ul>
        <p className="mt-2.5 text-xs text-m3-on-surface-variant">
          Pick a preset role to start, or toggle individual sections to grant custom section access. Lookup lists (products, customers, delivery staff) remain readable when needed for forms.
        </p>
      </Card>
      {editing && <MemberForm member={editing} self={editing._id === me} onClose={() => setEditing(null)} />}
    </>
  );
}

function MemberForm({ member, self, onClose }: { member: Partial<TeamMember>; self: boolean; onClose: () => void }) {
  const [save, state] = useSaveTeamMemberMutation();
  const isNew = !member._id;
  const initialRole: AdminRole = member.adminRole ?? "custom";
  const initialAreas: Area[] =
    initialRole === "owner"
      ? [...ADMIN_AREAS]
      : member.adminAreas?.length
        ? [...member.adminAreas]
        : initialRole === "custom"
          ? ["dashboard", "orders"]
          : [...ROLE_PRESET_AREAS[initialRole]];

  const [f, setF] = useState({
    name: member.name ?? "",
    email: member.email ?? "",
    phone: member.phone ?? "",
    password: "",
    adminRole: initialRole,
    adminAreas: initialAreas,
    isActive: member.isActive ?? true,
  });

  const isOwner = f.adminRole === "owner";

  const handleRoleChange = (nextRole: AdminRole) => {
    if (nextRole === "owner") {
      setF((prev) => ({ ...prev, adminRole: "owner", adminAreas: [...ADMIN_AREAS] }));
      return;
    }
    if (nextRole === "custom") {
      setF((prev) => ({
        ...prev,
        adminRole: "custom",
        adminAreas: prev.adminAreas.length ? prev.adminAreas : ["dashboard"],
      }));
      return;
    }
    setF((prev) => ({
      ...prev,
      adminRole: nextRole,
      adminAreas: [...ROLE_PRESET_AREAS[nextRole]],
    }));
  };

  const toggleArea = (area: Area) => {
    if (self || isOwner) return;
    setF((prev) => {
      const exists = prev.adminAreas.includes(area);
      const nextAreas = exists ? prev.adminAreas.filter((a) => a !== area) : [...prev.adminAreas, area];
      const matchedPreset = (["manager", "accountant", "warehouse"] as const).find((preset) =>
        sameAreaSet(nextAreas, ROLE_PRESET_AREAS[preset])
      );
      return {
        ...prev,
        adminAreas: nextAreas,
        adminRole: matchedPreset ?? "custom",
      };
    });
  };

  const submit = async () => {
    if (!isOwner && f.adminAreas.length === 0) {
      toast.error("Select at least one admin section");
      return;
    }
    try {
      await save(
        isNew
          ? {
              name: f.name,
              email: f.email,
              phone: f.phone,
              password: f.password,
              adminRole: f.adminRole,
              ...(isOwner ? {} : { adminAreas: f.adminAreas }),
            }
          : {
              _id: member._id,
              name: f.name,
              ...(self
                ? {}
                : {
                    adminRole: f.adminRole,
                    isActive: f.isActive,
                    ...(isOwner ? {} : { adminAreas: f.adminAreas }),
                  }),
              ...(f.password ? { password: f.password } : {}),
            }
      ).unwrap();
      toast.success("Saved");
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
      title={isNew ? "Add team member" : `Edit ${member.name}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={state.isLoading} onClick={submit}>
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Name *" className="sm:col-span-2">
            <Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          </Field>
          {isNew ? (
            <>
              <Field label="Email">
                <Input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
              </Field>
              <Field label="Mobile">
                <Input value={f.phone} maxLength={10} inputMode="numeric" onChange={(e) => setF({ ...f, phone: e.target.value })} />
              </Field>
            </>
          ) : (
            <p className="text-xs text-m3-on-surface-variant sm:col-span-2">
              Signs in with {[member.email, member.phone].filter(Boolean).join(" or ")}
            </p>
          )}
          <Field
            label={isNew ? "Password *" : "New password"}
            hint={isNew ? "At least 8 characters. Share it with them privately." : "Leave blank to keep the current one"}
          >
            <Input type="password" autoComplete="new-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
          </Field>
          <Field label="Role preset" hint={self ? "You cannot change your own role" : ROLE_INFO[f.adminRole].can}>
            <Select value={f.adminRole} disabled={self} onChange={(e) => handleRoleChange(e.target.value as AdminRole)}>
              {(Object.keys(ROLE_INFO) as AdminRole[]).map((r) => (
                <option key={r} value={r}>
                  {ROLE_INFO[r].label}
                </option>
              ))}
            </Select>
          </Field>
          {!isNew && !self && (
            <Checkbox
              label="Can sign in"
              hint="Untick to disable access immediately"
              checked={f.isActive}
              onChange={(checked) => setF({ ...f, isActive: checked })}
              className="sm:col-span-2"
            />
          )}
        </div>

        {/* Granular Section Access Picker */}
        <div className="rounded-2xl bg-m3-surface-low p-4 shadow-2xs">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-m3-primary">
                Accessible sections ({isOwner ? ADMIN_AREAS.length : f.adminAreas.length} of {ADMIN_AREAS.length})
              </h4>
              <p className="mt-0.5 text-[11px] text-m3-on-surface-variant">
                {self
                  ? "Ask another Owner to edit your own section access."
                  : isOwner
                    ? "Owners always have full access to all sections."
                    : "Choose individual sections this team member can view and manage."}
              </p>
            </div>
            {!self && !isOwner && (
              <div className="flex gap-1.5">
                <Button
                  size="sm"
                  variant="tonal"
                  onClick={() => setF((prev) => ({ ...prev, adminRole: "custom", adminAreas: [...ADMIN_AREAS] }))}
                >
                  Select all
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setF((prev) => ({ ...prev, adminRole: "custom", adminAreas: [] }))}
                >
                  Clear
                </Button>
              </div>
            )}
          </div>

          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {SECTION_META.map((sec) => {
              const checked = isOwner || f.adminAreas.includes(sec.area);
              const disabled = self || isOwner;
              return (
                <button
                  key={sec.area}
                  type="button"
                  disabled={disabled}
                  onClick={() => toggleArea(sec.area)}
                  aria-pressed={checked}
                  className={`m3-state-layer flex items-start gap-2.5 rounded-2xl p-3 text-left transition ${
                    checked
                      ? "bg-m3-secondary-container/75 shadow-sm"
                      : "bg-m3-surface-lowest shadow-xs hover:shadow-sm"
                  } ${disabled ? "cursor-not-allowed opacity-75" : "cursor-pointer"}`}
                >
                  <span
                    className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md ${
                      checked
                        ? "bg-m3-primary text-m3-on-primary shadow-2xs"
                        : "bg-m3-surface-container"
                    }`}
                  >
                    {checked && <Check className="h-3.5 w-3.5" />}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-xs font-bold text-m3-on-surface">{sec.label}</span>
                    <span className="mt-0.5 block text-[11px] leading-snug text-m3-on-surface-variant">{sec.desc}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </Modal>
  );
}

/* ---------------- audit log ---------------- */

const ENTITY_LINK: Record<string, (id: string) => string> = {
  orders: (id) => `/admin/orders/${id}`,
  customers: (id) => `/admin/customers?open=${id}`,
  purchases: (id) => `/admin/purchases?open=${id}`,
};

export function AuditLog() {
  const [params] = useSearchParams();
  const [page, setPage] = useState(1);
  const [by, setBy] = useState(params.get("by") ?? "");
  const [entity, setEntity] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [open, setOpen] = useState<AuditEntry | null>(null);
  const team = useTeamQuery();
  const { data, isFetching, error } = useAuditQuery({
    page,
    by: by || undefined,
    entity: entity || undefined,
    from: from || undefined,
    to: to || undefined,
  });

  const hasFilters = Boolean(by || entity || from || to);
  const clearFilters = () => {
    setBy("");
    setEntity("");
    setFrom("");
    setTo("");
    setPage(1);
  };

  return (
    <>
      <PageHeader
        title="Audit log"
        sub="Who changed what, and when. Every change made in the admin panel is recorded and kept for two years."
      />
      {error && <ErrorBox message={errorMessage(error)} className="mb-4" />}
      <Card
        padded={false}
        toolbar={
          <FilterBar
            left={
              <>
                <ToolbarField label="Person">
                  <Select
                    value={by}
                    onChange={(e) => {
                      setBy(e.target.value);
                      setPage(1);
                    }}
                    className="w-40"
                  >
                    <option value="">Everyone</option>
                    {team.data?.items.map((u) => (
                      <option key={u._id} value={u._id}>
                        {u.name}
                      </option>
                    ))}
                  </Select>
                </ToolbarField>
                <ToolbarField label="Area">
                  <Select
                    value={entity}
                    onChange={(e) => {
                      setEntity(e.target.value);
                      setPage(1);
                    }}
                    className="w-40"
                  >
                    <option value="">All areas</option>
                    {data?.entities.map((x) => (
                      <option key={x} value={x}>
                        {x.replace(/-/g, " ")}
                      </option>
                    ))}
                  </Select>
                </ToolbarField>
                <ToolbarField label="From">
                  <Input
                    type="date"
                    value={from}
                    onChange={(e) => {
                      setFrom(e.target.value);
                      setPage(1);
                    }}
                    className="w-38"
                  />
                </ToolbarField>
                <ToolbarField label="To">
                  <Input
                    type="date"
                    value={to}
                    onChange={(e) => {
                      setTo(e.target.value);
                      setPage(1);
                    }}
                    className="w-38"
                  />
                </ToolbarField>
                {hasFilters && (
                  <Button size="sm" variant="ghost" onClick={clearFilters}>
                    Clear
                  </Button>
                )}
              </>
            }
            right={
              <span className="text-xs font-medium text-m3-on-surface-variant tabular-nums">
                {data ? `${data.total} event${data.total === 1 ? "" : "s"}` : "—"}
              </span>
            }
          />
        }
      >
        {isFetching && !data ? (
          <Loading />
        ) : (
          <Table
            head={["When", "Who", "Action", "Record", { label: "Action", align: "right" }]}
            empty={!data?.items.length}
            emptyText={error ? "Unable to load audit log." : undefined}
          >
            {data?.items.map((a) => (
              <tr key={a._id}>
                <Td className="whitespace-nowrap text-m3-on-surface-variant">{dateTime(a.createdAt)}</Td>
                <Td className="font-medium text-m3-on-surface">{a.byName}</Td>
                <Td>{a.action}</Td>
                <Td className="text-xs text-m3-on-surface-variant">
                  {a.entityId && ENTITY_LINK[a.entity] ? (
                    <Link className="font-medium text-m3-primary hover:underline" to={ENTITY_LINK[a.entity]!(a.entityId)}>
                      {a.entity} {a.entityId.slice(-6)}
                    </Link>
                  ) : a.entityId ? (
                    `${a.entity} ${a.entityId.slice(-6)}`
                  ) : (
                    a.entity
                  )}
                </Td>
                <Td align="right">
                  <RowActions>
                    {a.details !== undefined && (
                      <Button size="sm" variant="ghost" onClick={() => setOpen(a)}>
                        Details
                      </Button>
                    )}
                  </RowActions>
                </Td>
              </tr>
            ))}
          </Table>
        )}
        {data && <Pager page={data.page} pages={data.pages} onChange={setPage} />}
      </Card>
      {open && (
        <Modal
          open
          onClose={() => setOpen(null)}
          title={`${open.action} · ${date(open.createdAt)}`}
          footer={
            <Button variant="secondary" onClick={() => setOpen(null)}>
              Close
            </Button>
          }
        >
          <p className="mb-2 text-xs text-m3-on-surface-variant">
            {open.byName} · {open.method} {open.path}
            {open.ip ? ` · IP ${open.ip}` : ""}
          </p>
          <pre className="max-h-96 overflow-auto rounded-2xl bg-m3-surface-low p-4 text-xs text-m3-on-surface">
            {JSON.stringify(open.details, null, 2)}
          </pre>
        </Modal>
      )}
    </>
  );
}
