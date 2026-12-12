import { useEffect, useState } from "react";
import { toast } from "sonner";
import { INDIAN_STATES } from "../../lib/states";
import { errorMessage } from "../../store/api";
import { useAdminSettingsQuery, useSaveSettingsMutation } from "../../store/adminApi";
import {
  Button,
  Card,
  Checkbox,
  ErrorBox,
  Field,
  FilterBar,
  Input,
  Loading,
  PageHeader,
  Select,
  Textarea,
} from "../../ui/kit";

type S = Record<string, unknown> & {
  bank?: Record<string, string>;
  socialLinks?: Record<string, string>;
  deliverySlots?: string[];
};

const SOCIAL_FIELDS = [
  { key: "linkedin", label: "LinkedIn URL", placeholder: "https://www.linkedin.com/company/..." },
  { key: "instagram", label: "Instagram URL", placeholder: "https://www.instagram.com/..." },
  { key: "youtube", label: "YouTube URL", placeholder: "https://www.youtube.com/@..." },
  { key: "facebook", label: "Facebook URL", placeholder: "https://www.facebook.com/..." },
  { key: "x", label: "X (Twitter) URL", placeholder: "https://x.com/..." },
] as const;

const SECTIONS = [
  { id: "settings-business", label: "Business & GST" },
  { id: "settings-bank", label: "Bank details" },
  { id: "settings-social", label: "Social links" },
  { id: "settings-checkout", label: "Checkout & delivery" },
] as const;

export default function Settings() {
  const { data, isLoading, error } = useAdminSettingsQuery();
  const [save, state] = useSaveSettingsMutation();
  const [s, setS] = useState<S | null>(null);

  useEffect(() => {
    if (data && !s) setS(data.settings as S);
  }, [data, s]);

  const str = (k: string) => String(s?.[k] ?? "");
  const text = (k: string) => (e: { target: { value: string } }) => s && setS({ ...s, [k]: e.target.value });
  const numeric = (k: string) => (e: { target: { value: string } }) => s && setS({ ...s, [k]: Number(e.target.value) });
  const bool = (k: string) => (checked: boolean) => s && setS({ ...s, [k]: checked });
  const bank = (k: string) => (e: { target: { value: string } }) =>
    s && setS({ ...s, bank: { ...(s.bank ?? {}), [k]: e.target.value } });
  const social = (k: string) => (e: { target: { value: string } }) =>
    s && setS({ ...s, socialLinks: { ...(s.socialLinks ?? {}), [k]: e.target.value } });

  const submit = async () => {
    if (!s) return;
    const { _id, createdAt, updatedAt, __v, ...body } = s;
    void _id;
    void createdAt;
    void updatedAt;
    void __v;
    try {
      await save(body).unwrap();
      toast.success("Settings saved");
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const jumpTo = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <>
      <PageHeader
        title="Settings"
        sub="Business identity for GST invoices, and checkout rules"
        actions={
          <Button loading={state.isLoading} disabled={isLoading || !s} onClick={submit}>
            Save settings
          </Button>
        }
      />

      {error ? (
        <ErrorBox message={errorMessage(error)} />
      ) : isLoading || !s ? (
        <Loading />
      ) : (
        <div className="space-y-5">
          <Card tonal padded={false}>
            <div className="px-5 py-3">
              <FilterBar
                left={
                  <>
                    {SECTIONS.map((sec) => (
                      <Button key={sec.id} size="sm" variant="secondary" onClick={() => jumpTo(sec.id)}>
                        {sec.label}
                      </Button>
                    ))}
                  </>
                }
                right={<span className="text-xs font-medium text-m3-on-surface-variant">Quick section jump</span>}
              />
            </div>
          </Card>

          <div id="settings-business" className="scroll-mt-24">
            <Card title="Business & GST" subtitle="Legal identity, tax registrations, and invoice header details.">
              <div className="grid gap-3 md:grid-cols-3">
                <Field label="Store name">
                  <Input value={str("businessName")} onChange={text("businessName")} />
                </Field>
                <Field label="Legal name">
                  <Input value={str("legalName")} onChange={text("legalName")} />
                </Field>
                <Field label="GSTIN">
                  <Input value={str("gstin")} onChange={text("gstin")} className="uppercase" maxLength={15} />
                </Field>
                <Field label="PAN">
                  <Input value={str("pan")} onChange={text("pan")} className="uppercase" maxLength={10} />
                </Field>
                <Field label="FSSAI licence">
                  <Input value={str("fssai")} onChange={text("fssai")} />
                </Field>
                <Field label="State (for CGST/SGST vs IGST)">
                  <Select
                    value={str("stateName")}
                    onChange={(e) => {
                      const st = INDIAN_STATES.find((x) => x.name === e.target.value);
                      setS({ ...s, stateName: e.target.value, stateCode: st?.code ?? s.stateCode });
                    }}
                  >
                    {INDIAN_STATES.map((x) => (
                      <option key={x.code}>{x.name}</option>
                    ))}
                  </Select>
                </Field>
                <Field label="Address" className="md:col-span-2">
                  <Input value={str("address")} onChange={text("address")} />
                </Field>
                <Field label="Phone">
                  <Input value={str("phone")} onChange={text("phone")} />
                </Field>
                <Field label="Email">
                  <Input value={str("email")} onChange={text("email")} />
                </Field>
                <Field label="Invoice prefix" hint="e.g. INV → INV/2026-27/00001">
                  <Input value={str("invoicePrefix")} onChange={text("invoicePrefix")} />
                </Field>
                <Field label="Invoice terms" className="md:col-span-3">
                  <Textarea value={str("invoiceTerms")} onChange={text("invoiceTerms")} />
                </Field>
              </div>
            </Card>
          </div>

          <div id="settings-bank" className="scroll-mt-24">
            <Card title="Bank details" subtitle="Settlement account and UPI details printed on invoices.">
              <div className="grid gap-3 md:grid-cols-3">
                <Field label="Account name">
                  <Input value={s.bank?.accountName ?? ""} onChange={bank("accountName")} />
                </Field>
                <Field label="Account number">
                  <Input value={s.bank?.accountNumber ?? ""} onChange={bank("accountNumber")} />
                </Field>
                <Field label="IFSC">
                  <Input value={s.bank?.ifsc ?? ""} onChange={bank("ifsc")} className="uppercase" />
                </Field>
                <Field label="Bank name">
                  <Input value={s.bank?.bankName ?? ""} onChange={bank("bankName")} />
                </Field>
                <Field label="UPI ID">
                  <Input value={s.bank?.upiId ?? ""} onChange={bank("upiId")} />
                </Field>
              </div>
            </Card>
          </div>

          <div id="settings-social" className="scroll-mt-24">
            <Card title="Social media links" subtitle="Storefront footer links — leave a field blank to hide its icon.">
              <div className="grid gap-3 md:grid-cols-2">
                {SOCIAL_FIELDS.map((f) => (
                  <Field key={f.key} label={f.label} hint="Leave blank to hide icon in footer">
                    <Input value={s.socialLinks?.[f.key] ?? ""} onChange={social(f.key)} placeholder={f.placeholder} />
                  </Field>
                ))}
              </div>
            </Card>
          </div>

          <div id="settings-checkout" className="scroll-mt-24">
            <Card title="Checkout & delivery" subtitle="Order minimums, shipping fees, delivery slots, and payment rules.">
              <div className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <Field label="Minimum order value ₹">
                    <Input type="number" min={0} value={str("minOrderValue")} onChange={numeric("minOrderValue")} />
                  </Field>
                  <Field label="Delivery fee ₹">
                    <Input type="number" min={0} value={str("deliveryFee")} onChange={numeric("deliveryFee")} />
                  </Field>
                  <Field label="Free delivery above ₹">
                    <Input
                      type="number"
                      min={0}
                      value={str("freeDeliveryThreshold")}
                      onChange={numeric("freeDeliveryThreshold")}
                    />
                  </Field>
                  <Field label="Return window (days after delivery)">
                    <Input type="number" min={0} value={str("returnWindowDays")} onChange={numeric("returnWindowDays")} />
                  </Field>
                </div>

                <Field label="Delivery slots" hint="One per line">
                  <Textarea
                    value={(s.deliverySlots ?? []).join("\n")}
                    onChange={(e) =>
                      setS({
                        ...s,
                        deliverySlots: e.target.value
                          .split("\n")
                          .map((x) => x.trim())
                          .filter(Boolean),
                      })
                    }
                  />
                </Field>

                <div className="grid gap-2.5 sm:grid-cols-2">
                  <Checkbox
                    label="Product prices include GST"
                    checked={Boolean(s.pricesIncludeGst)}
                    onChange={bool("pricesIncludeGst")}
                  />
                  <Checkbox
                    label="Allow cash on delivery"
                    checked={Boolean(s.codEnabled)}
                    onChange={bool("codEnabled")}
                  />
                  <Checkbox
                    label="Allow credit orders (within customer limit)"
                    checked={Boolean(s.creditEnabled)}
                    onChange={bool("creditEnabled")}
                  />
                  <Checkbox
                    label="Customers must be verified before ordering"
                    checked={Boolean(s.requireVerificationToOrder)}
                    onChange={bool("requireVerificationToOrder")}
                  />
                </div>
              </div>
            </Card>
          </div>

          <div className="flex justify-end pt-2">
            <Button loading={state.isLoading} onClick={submit}>
              Save settings
            </Button>
          </div>
        </div>
      )}
    </>
  );
}
