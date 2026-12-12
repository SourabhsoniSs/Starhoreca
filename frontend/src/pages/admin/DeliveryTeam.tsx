import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { errorMessage } from "../../store/api";
import { useSaveStaffMutation, useStaffQuery, type StaffMember } from "../../store/adminApi";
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
  Table,
  Td,
} from "../../ui/kit";

/** Delivery people the admin assigns orders to (no separate delivery app yet). */
export default function DeliveryTeam() {
  const { data, isLoading, error } = useStaffQuery();
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<Partial<StaffMember> | null>(null);

  const items = data?.items ?? [];
  const activeCount = useMemo(() => items.filter((s) => s.isActive).length, [items]);
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        (s.phone ?? "").toLowerCase().includes(q) ||
        (s.delivery?.vehicleNumber ?? "").toLowerCase().includes(q) ||
        (s.delivery?.zone ?? "").toLowerCase().includes(q)
    );
  }, [items, search]);

  return (
    <>
      <PageHeader
        title="Delivery team"
        sub="Add the people who deliver your orders, then assign them from an order page."
        actions={
          <Button variant="primary" onClick={() => setEditing({ isActive: true })}>
            <Plus className="h-4 w-4" /> Add delivery person
          </Button>
        }
      />
      {error && <ErrorBox message={errorMessage(error)} className="mb-4" />}
      <Card
        padded={false}
        toolbar={
          <FilterBar
            left={
              <>
                <Input
                  placeholder="Search name, phone, vehicle, or zone"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-72 max-w-full"
                  aria-label="Search delivery team"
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
                    ? `${activeCount} active · ${items.length} total`
                    : `${activeCount} active · ${filtered.length} of ${items.length} shown`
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
              "Phone",
              "Vehicle",
              "Zone",
              { label: "Active orders", align: "right" },
              "Status",
              { label: "Action", align: "right" },
            ]}
            empty={!filtered.length}
            emptyText={error ? "Unable to load delivery team." : search ? "No matching delivery staff found." : undefined}
          >
            {filtered.map((s) => (
              <tr key={s._id}>
                <Td className="font-medium text-m3-on-surface">{s.name}</Td>
                <Td>
                  <a href={`tel:${s.phone}`} className="text-m3-primary underline hover:opacity-80">
                    {s.phone}
                  </a>
                </Td>
                <Td className="text-m3-on-surface-variant">{s.delivery?.vehicleNumber || "—"}</Td>
                <Td className="text-m3-on-surface-variant">{s.delivery?.zone || "—"}</Td>
                <Td align="right" className="tabular-nums">
                  <Link
                    to={`/admin/orders?deliveryPerson=${s._id}&status=packed,picked,dispatched,out_for_delivery`}
                    className="font-semibold text-m3-primary underline"
                  >
                    {s.activeOrders}
                  </Link>
                </Td>
                <Td>{s.isActive ? <Badge tone="green">Active</Badge> : <Badge>Inactive</Badge>}</Td>
                <Td align="right">
                  <RowActions>
                    <Button size="sm" variant="secondary" onClick={() => setEditing(s)}>
                      Edit
                    </Button>
                  </RowActions>
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
      {editing && <StaffForm staff={editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function StaffForm({ staff, onClose }: { staff: Partial<StaffMember>; onClose: () => void }) {
  const [save, state] = useSaveStaffMutation();
  const [f, setF] = useState({
    name: staff.name ?? "",
    phone: staff.phone ?? "",
    vehicleNumber: staff.delivery?.vehicleNumber ?? "",
    zone: staff.delivery?.zone ?? "",
    isActive: staff.isActive ?? true,
  });
  const submit = async () => {
    try {
      await save({ _id: staff._id, ...f }).unwrap();
      toast.success("Saved");
      onClose();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={staff._id ? "Edit delivery person" : "Add delivery person"}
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
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Name *">
          <Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </Field>
        <Field label="Mobile *">
          <Input value={f.phone} maxLength={10} inputMode="numeric" onChange={(e) => setF({ ...f, phone: e.target.value })} />
        </Field>
        <Field label="Vehicle number">
          <Input value={f.vehicleNumber} onChange={(e) => setF({ ...f, vehicleNumber: e.target.value.toUpperCase() })} />
        </Field>
        <Field label="Zone / area">
          <Input value={f.zone} onChange={(e) => setF({ ...f, zone: e.target.value })} />
        </Field>
        <Checkbox
          label="Active"
          hint="Available for order delivery assignments"
          checked={f.isActive}
          onChange={(checked) => setF({ ...f, isActive: checked })}
          className="sm:col-span-2"
        />
      </div>
    </Modal>
  );
}
