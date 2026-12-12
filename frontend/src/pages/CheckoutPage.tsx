import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AlertTriangle, CheckCircle2, MapPin } from "lucide-react";
import { toast } from "sonner";
import { useStore } from "../context/StoreContext";
import { inr } from "../lib/format";
import { newIdempotencyKey } from "../lib/idempotency";
import { useAppDispatch } from "../store";
import { errorMessage } from "../store/api";
import { cartActions } from "../store/slices";
import {
  useAddAddressMutation,
  useGetAccountSummaryQuery,
  useGetStoreSettingsQuery,
  usePlaceOrderMutation,
  useQuoteCartMutation,
} from "../store/shopApi";
import type { Quote } from "../types/api";
import { Button, Card, ErrorBox, Field, Loading, Select, Textarea } from "../ui/kit";
import { AddressForm } from "./account/AddressForm";

export function CheckoutPage() {
  const { cartItems, user, account: authUser } = useStore();
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const summary = useGetAccountSummaryQuery(undefined, { skip: !user });
  const settingsQ = useGetStoreSettingsQuery();
  const [quoteCart, quoteState] = useQuoteCartMutation();
  const [placeOrder, placeState] = usePlaceOrderMutation();
  const [addAddress, addState] = useAddAddressMutation();

  const account = summary.data?.user;
  const settings = settingsQ.data;
  const [addressId, setAddressId] = useState<string>("");
  const [addingAddress, setAddingAddress] = useState(false);
  const [paymentMode, setPaymentMode] = useState<"cod" | "credit" | "prepaid">("cod");
  const [slot, setSlot] = useState("");
  const [notes, setNotes] = useState("");
  const [quote, setQuote] = useState<Quote | null>(null);

  const lines = useMemo(
    () => cartItems.map((i) => ({ product: i.product._id ?? i.product.id, quantity: i.quantity })),
    [cartItems]
  );
  const linesKey = useMemo(() => JSON.stringify(lines), [lines]);
  const userKey = authUser?._id ?? (user ? "customer" : "");
  const quoteKey = userKey && lines.length ? `${userKey}|${addressId}|${linesKey}` : "";

  // default address once the account loads
  useEffect(() => {
    if (account && !addressId) {
      const def = account.addresses.find((a) => a.isDefault) ?? account.addresses[0];
      if (def) setAddressId(def._id);
    }
  }, [account, addressId]);

  useEffect(() => {
    if (settings && !slot) setSlot(settings.deliverySlots[0] ?? "");
  }, [settings, slot]);

  // cash on delivery is the default only when the store offers it
  useEffect(() => {
    if (settings && !settings.codEnabled && paymentMode === "cod") setPaymentMode("prepaid");
  }, [settings, paymentMode]);

  // re-price on the server whenever cart or address changes; only the latest answer is shown
  const quoteSeq = useRef(0);
  const lastQuotedKeyRef = useRef("");
  const linesRef = useRef(lines);
  linesRef.current = lines;
  // one key per checkout attempt: a retry after a lost response returns the order already placed.
  // (declared with the other hooks, before any early return: hooks must run in the same order every render)
  const orderKey = useRef(newIdempotencyKey());

  const runQuote = useCallback(
    (force = false) => {
      if (!quoteKey) {
        lastQuotedKeyRef.current = "";
        setQuote(null);
        return;
      }
      if (!force && lastQuotedKeyRef.current === quoteKey) return;
      lastQuotedKeyRef.current = quoteKey;
      const seq = ++quoteSeq.current;
      quoteCart({ items: linesRef.current, addressId: addressId || undefined })
        .unwrap()
        .then((r) => {
          if (seq === quoteSeq.current) setQuote(r.quote);
        })
        .catch(() => {
          if (seq === quoteSeq.current) setQuote(null);
        });
    },
    [quoteKey, addressId, quoteCart]
  );

  useEffect(() => {
    if (!quoteKey) {
      lastQuotedKeyRef.current = "";
      setQuote(null);
      return;
    }
    const timer = window.setTimeout(() => runQuote(false), 80);
    return () => window.clearTimeout(timer);
  }, [quoteKey, runQuote]);

  if (!user) {
    return (
      <div className="bg-m3-surface px-4 py-16">
        <div className="mx-auto max-w-lg rounded-[28px] bg-m3-surface-lowest p-8 text-center m3-elevation-1">
          <h1 className="font-display text-xl font-bold text-m3-on-surface">Sign in to check out</h1>
          <p className="mt-2 text-sm text-m3-on-surface-variant">Orders are placed from a verified business account.</p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Link
              to="/login?redirect=/checkout"
              className="m3-state-layer inline-flex h-10 items-center justify-center rounded-full bg-m3-primary px-6 text-sm font-semibold text-m3-on-primary shadow-xs"
            >
              Sign in
            </Link>
            <Link
              to="/register?redirect=/checkout"
              className="m3-state-layer inline-flex h-10 items-center justify-center rounded-full bg-m3-secondary-container px-5 text-sm font-semibold text-m3-on-secondary-container"
            >
              Create business account
            </Link>
          </div>
        </div>
      </div>
    );
  }
  if (!cartItems.length) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <h1 className="font-display text-xl font-bold text-m3-on-surface">Your cart is empty</h1>
        <Link to="/catalogue" className="mt-4 inline-block font-semibold text-m3-primary underline">
          Browse the catalogue
        </Link>
      </div>
    );
  }
  if (summary.isLoading || !settings) return <Loading />;

  const needsVerification = settings.requireVerificationToOrder !== false;
  const verificationStatus = account?.verification?.status ?? "pending";
  const blockedByVerification = needsVerification && verificationStatus !== "verified";
  const credit = summary.data?.credit;
  const canCredit = settings.creditEnabled && (credit?.limit ?? 0) > 0;
  const creditShort = canCredit && quote ? quote.grandTotal > (credit?.available ?? 0) : false;

  const submit = async () => {
    try {
      const { order } = await placeOrder({
        idempotencyKey: orderKey.current,
        items: lines,
        addressId,
        paymentMode,
        deliverySlot: slot || undefined,
        notes: notes.trim() || undefined,
      }).unwrap();
      orderKey.current = newIdempotencyKey();
      dispatch(cartActions.clearCart());
      toast.success(`Order ${order.orderNumber} placed`);
      navigate(`/account/orders/${order._id}`);
    } catch (e) {
      toast.error(errorMessage(e, "Could not place the order"));
    }
  };

  return (
    <div className="bg-m3-surface py-8">
      <div className="mx-auto grid max-w-6xl gap-6 px-4 sm:px-6 lg:grid-cols-[1fr_380px] lg:px-8">
        <div className="space-y-5">
          <h1 className="font-display text-2xl font-bold text-m3-on-surface">Checkout</h1>

          {blockedByVerification && (
            <div
              className={`flex gap-3 rounded-2xl p-4 text-sm ${
                verificationStatus === "rejected" || verificationStatus === "suspended"
                  ? "bg-m3-error-container text-m3-on-error-container"
                  : "bg-m3-warning-container text-m3-on-warning-container"
              }`}
            >
              <AlertTriangle className="h-5 w-5 shrink-0" />
              <div>
                <p className="font-semibold">
                  {verificationStatus === "rejected"
                    ? "Your business verification was not approved"
                    : verificationStatus === "suspended"
                      ? "Your business account is suspended"
                      : "Your business account is awaiting verification"}
                </p>
                <p className="mt-0.5">
                  {verificationStatus === "rejected" ? (
                    <>
                      Please update your business details in{" "}
                      <Link to="/account/profile" className="font-semibold underline">
                        Business profile
                      </Link>{" "}
                      or{" "}
                      <Link to="/account/support" className="font-semibold underline">
                        contact support
                      </Link>{" "}
                      to unlock ordering
                      {account?.verification?.note ? ` (${account.verification.note})` : ""}.
                    </>
                  ) : verificationStatus === "suspended" ? (
                    <>
                      Ordering is paused for your account. Please{" "}
                      <Link to="/account/support" className="font-semibold underline">
                        contact support
                      </Link>{" "}
                      for assistance
                      {account?.verification?.note ? ` (${account.verification.note})` : ""}.
                    </>
                  ) : (
                    <>
                      You can review prices now. Ordering opens once our team verifies your details
                      {account?.verification?.note ? ` (${account.verification.note})` : ""}.
                    </>
                  )}
                </p>
              </div>
            </div>
          )}

          <Card title="Delivery address" actions={!addingAddress && <Button size="sm" variant="tonal" onClick={() => setAddingAddress(true)}>Add address</Button>}>
            {addingAddress ? (
              <AddressForm
                saving={addState.isLoading}
                onCancel={() => setAddingAddress(false)}
                onSubmit={async (a) => {
                  try {
                    const r = await addAddress(a).unwrap();
                    const last = r.addresses[r.addresses.length - 1];
                    if (last) setAddressId(last._id);
                    setAddingAddress(false);
                  } catch (e) {
                    toast.error(errorMessage(e));
                  }
                }}
              />
            ) : account?.addresses.length ? (
              <div className="grid gap-3 sm:grid-cols-2">
                {account.addresses.map((a) => (
                  <label
                    key={a._id}
                    className={`flex cursor-pointer gap-3 rounded-2xl border p-3.5 text-sm transition ${
                      addressId === a._id
                        ? "border-m3-primary bg-m3-secondary-container/50"
                        : "border-m3-outline-variant/65 hover:bg-m3-surface-low"
                    }`}
                  >
                    <input type="radio" name="address" checked={addressId === a._id} onChange={() => setAddressId(a._id)} className="mt-1 accent-m3-primary" />
                    <span>
                      <span className="flex items-center gap-1 font-semibold text-m3-on-surface">
                        <MapPin className="h-3.5 w-3.5 text-m3-primary" /> {a.label}
                      </span>
                      <span className="block text-m3-on-surface-variant">
                        {a.line1}
                        {a.line2 ? `, ${a.line2}` : ""}, {a.city}, {a.state} {a.pincode}
                      </span>
                    </span>
                  </label>
                ))}
              </div>
            ) : (
              <p className="text-sm text-m3-on-surface-variant">Add a delivery address to continue.</p>
            )}
          </Card>

          <Card title="Delivery & payment">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Delivery slot">
                <Select value={slot} onChange={(e) => setSlot(e.target.value)}>
                  {settings.deliverySlots.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </Select>
              </Field>
              <div>
                <span className="mb-1.5 block text-xs font-semibold tracking-wide text-m3-on-surface-variant">Payment</span>
                <div className="space-y-2 text-sm text-m3-on-surface">
                  {settings.codEnabled && (
                    <label className="flex cursor-pointer items-center gap-2">
                      <input type="radio" checked={paymentMode === "cod"} onChange={() => setPaymentMode("cod")} className="accent-m3-primary" />
                      Cash / UPI on delivery
                    </label>
                  )}
                  <label className={`flex items-center gap-2 ${canCredit ? "cursor-pointer" : "opacity-50"}`}>
                    <input type="radio" disabled={!canCredit} checked={paymentMode === "credit"} onChange={() => setPaymentMode("credit")} className="accent-m3-primary" />
                    Credit {canCredit ? `(available ${inr(credit?.available)} · ${credit?.termsDays} days)` : "(not enabled for your account)"}
                  </label>
                  <label className="flex cursor-pointer items-center gap-2">
                    <input type="radio" checked={paymentMode === "prepaid"} onChange={() => setPaymentMode("prepaid")} className="accent-m3-primary" />
                    Pay in advance (UPI / bank transfer)
                  </label>
                  {paymentMode === "prepaid" && settings.upiId && (
                    <p className="text-xs text-m3-on-surface-variant">Pay to UPI ID {settings.upiId} and share the reference with us.</p>
                  )}
                </div>
              </div>
              <Field label="Notes for our team" className="sm:col-span-2">
                <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} placeholder="Gate number, receiving hours, special handling…" />
              </Field>
            </div>
          </Card>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-28 lg:self-start">
          <Card title="Order summary">
            {quoteState.isLoading && !quote ? (
              <Loading text="Pricing your order…" />
            ) : quote ? (
              <div className="space-y-3 text-sm">
                <ul className="max-h-64 space-y-2 overflow-y-auto">
                  {quote.items.map((i) => (
                    <li key={i.sku} className="flex justify-between gap-3">
                      <span className="text-m3-on-surface">
                        {i.name} <span className="text-m3-on-surface-variant">× {i.quantity}</span>
                        {i.priceSource === "customer" && <span className="ml-1 text-[11px] font-semibold text-m3-success">your price</span>}
                      </span>
                      <span className="shrink-0 tabular-nums">{inr(i.lineTotal, 2)}</span>
                    </li>
                  ))}
                </ul>
                <div className="space-y-1 border-t border-m3-outline-variant/45 pt-3 text-m3-on-surface-variant">
                  <Row k="Items" v={inr(quote.subtotal, 2)} />
                  <Row k="Delivery" v={quote.deliveryFee ? inr(quote.deliveryFee) : "FREE"} />
                  <Row k="Taxable value" v={inr(quote.taxableTotal, 2)} />
                  {quote.interState ? (
                    <Row k="IGST" v={inr(quote.igstTotal, 2)} />
                  ) : (
                    <>
                      <Row k="CGST" v={inr(quote.cgstTotal, 2)} />
                      <Row k="SGST" v={inr(quote.sgstTotal, 2)} />
                    </>
                  )}
                  <Row k="Round off" v={inr(quote.roundOff, 2)} />
                </div>
                <div className="flex justify-between border-t border-m3-outline-variant/60 pt-3 text-base font-bold text-m3-primary">
                  <span>Total</span>
                  <span className="tabular-nums">{inr(quote.grandTotal)}</span>
                </div>
                <p className="text-[11px] text-m3-on-surface-variant">{settings.pricesIncludeGst ? "Prices include GST." : "GST added on top of prices."}</p>
                {quote.problems.length > 0 && <ErrorBox message={quote.problems.join(" · ")} />}
              </div>
            ) : (
              <div className="space-y-3">
                <ErrorBox message={errorMessage(quoteState.error, "Could not price your cart. Please retry.")} />
                <Button size="sm" variant="secondary" loading={quoteState.isLoading} onClick={() => runQuote(true)}>
                  Retry pricing
                </Button>
              </div>
            )}
          </Card>

          {creditShort && paymentMode === "credit" && <ErrorBox message="This order is above your available credit." />}

          <Button
            size="lg"
            className="w-full"
            loading={placeState.isLoading}
            // while a new total is being worked out (address or cart just changed) the old one may be wrong
                disabled={quoteState.isLoading || blockedByVerification || !addressId || !quote || quote.problems.length > 0 || (paymentMode === "credit" && creditShort)}
            onClick={submit}
          >
            <CheckCircle2 className="h-4 w-4" /> {quoteState.isLoading ? "Updating total…" : `Place order${quote ? ` · ${inr(quote.grandTotal)}` : ""}`}
          </Button>
          <Link to="/catalogue" className="block text-center text-sm font-semibold text-m3-primary hover:underline">
            Continue shopping
          </Link>
        </aside>
      </div>
    </div>
  );
}

const Row = ({ k, v }: { k: string; v: string }) => (
  <div className="flex justify-between">
    <span>{k}</span>
    <span className="tabular-nums">{v}</span>
  </div>
);
