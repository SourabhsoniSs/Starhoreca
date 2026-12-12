import { useState, type FormEvent } from "react";
import { INDIAN_STATES, stateCode } from "../../lib/states";
import type { Address } from "../../types/api";
import { Button, Field, Input, Select } from "../../ui/kit";

export type AddressInput = Omit<Address, "_id">;

export function AddressForm({
  initial,
  onSubmit,
  onCancel,
  saving,
}: {
  initial?: Partial<Address>;
  onSubmit: (a: AddressInput) => void;
  onCancel?: () => void;
  saving?: boolean;
}) {
  const [a, setA] = useState({
    label: initial?.label ?? "Outlet",
    line1: initial?.line1 ?? "",
    line2: initial?.line2 ?? "",
    landmark: initial?.landmark ?? "",
    city: initial?.city ?? "",
    state: initial?.state ?? "Delhi",
    pincode: initial?.pincode ?? "",
    contactName: initial?.contactName ?? "",
    contactPhone: initial?.contactPhone ?? "",
    isDefault: initial?.isDefault ?? false,
  });
  const set = (k: keyof typeof a) => (e: { target: { value: string } }) => setA((x) => ({ ...x, [k]: e.target.value }));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSubmit({
      ...a,
      line2: a.line2 || undefined,
      landmark: a.landmark || undefined,
      contactName: a.contactName || undefined,
      contactPhone: a.contactPhone || undefined,
      stateCode: stateCode(a.state),
    });
  };

  return (
    <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
      <Field label="Label">
        <Input value={a.label} onChange={set("label")} placeholder="Main outlet, Kitchen 2…" />
      </Field>
      <Field label="Pincode *">
        <Input value={a.pincode} onChange={set("pincode")} inputMode="numeric" maxLength={6} required />
      </Field>
      <Field label="Address line 1 *" className="sm:col-span-2">
        <Input value={a.line1} onChange={set("line1")} required />
      </Field>
      <Field label="Address line 2">
        <Input value={a.line2} onChange={set("line2")} />
      </Field>
      <Field label="Landmark">
        <Input value={a.landmark} onChange={set("landmark")} />
      </Field>
      <Field label="City *">
        <Input value={a.city} onChange={set("city")} required />
      </Field>
      <Field label="State *">
        <Select value={a.state} onChange={set("state")}>
          {INDIAN_STATES.map((s) => (
            <option key={s.code}>{s.name}</option>
          ))}
        </Select>
      </Field>
      <Field label="Receiver name">
        <Input value={a.contactName} onChange={set("contactName")} />
      </Field>
      <Field label="Receiver phone">
        <Input value={a.contactPhone} onChange={set("contactPhone")} inputMode="tel" />
      </Field>
      <label className="flex cursor-pointer items-center gap-2 text-sm text-m3-on-surface sm:col-span-2">
        <input type="checkbox" className="h-4 w-4 accent-m3-primary" checked={a.isDefault} onChange={(e) => setA((x) => ({ ...x, isDefault: e.target.checked }))} />
        Make this my default address
      </label>
      <div className="flex gap-2 sm:col-span-2">
        <Button type="submit" loading={saving}>
          Save address
        </Button>
        {onCancel && (
          <Button variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
