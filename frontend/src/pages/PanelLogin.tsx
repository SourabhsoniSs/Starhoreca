import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ChevronDown, History, LockKeyhole, ShieldCheck } from "lucide-react";
import { useAppDispatch, useAppSelector } from "../store";
import { errorMessage } from "../store/api";
import { authActions } from "../store/slices";
import { useGetStoreSettingsQuery, useLoginMutation } from "../store/shopApi";
import { Button, ErrorBox, Field, Input, PasswordInput } from "../ui/kit";

const TRUST_SIGNALS = [
  { icon: ShieldCheck, text: "Section-scoped role permissions (RBAC)" },
  { icon: History, text: "Audit-logged administrative changes" },
  { icon: LockKeyhole, text: "Protected bearer session tokens" },
] as const;

/** Executive M3 split-screen security gateway for admin and delivery panels. */
export function PanelLogin({ role, title }: { role: "admin" | "delivery"; title: string }) {
  const dispatch = useAppDispatch();
  const customerUser = useAppSelector((s) => s.auth.customer?.user);
  const [login, { isLoading }] = useLoginMutation();
  const { data: settings } = useGetStoreSettingsQuery();

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmedIdentifier = identifier.trim();
    if (!trimmedIdentifier && !password) {
      setError("Please enter your staff email or mobile number and password.");
      return;
    }
    if (!trimmedIdentifier) {
      setError("Please enter your staff email or 10-digit mobile number.");
      return;
    }
    if (!password) {
      setError("Please enter your password.");
      return;
    }

    try {
      dispatch(authActions.setSession(await login({ identifier: trimmedIdentifier, password, role }).unwrap()));
    } catch (err) {
      setError(errorMessage(err, "Login failed"));
    }
  };

  const isAdmin = role === "admin";

  return (
    <div className="admin-theme min-h-screen bg-gradient-to-br from-[#061224] via-brand to-[#142F54] px-4 py-8 flex items-center justify-center">
      <div className="w-full max-w-4xl overflow-hidden rounded-[28px] bg-m3-surface-lowest m3-elevation-4 grid md:grid-cols-12">
        {/* Left Assurance Column */}
        <aside className="relative overflow-hidden md:col-span-5 bg-brand text-white p-7 sm:p-9 flex flex-col justify-between">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(213,167,59,0.16),transparent_60%)]"
          />

          <div className="relative z-10">
            <div className="inline-flex rounded-2xl bg-white px-4 py-2.5 shadow-sm">
              <img src="/images/starhoreca-logo.jpeg" alt="Starhoreca" className="h-10 w-auto object-contain" />
            </div>

            <div className="mt-6">
              <span className="inline-flex rounded-full bg-[#C89B34] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#071529]">
                {isAdmin ? "Operations Console" : "Delivery Partner"}
              </span>
            </div>

            <h2 className="mt-4 font-display text-2xl font-bold leading-snug tracking-tight text-white">
              {isAdmin ? "Centralized Wholesale Operations" : "Delivery Dispatch Portal"}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-white/75">
              {isAdmin
                ? "Unified catalog, wholesale credit, GST invoicing, and team access control."
                : "Real-time dispatch runs, proof of delivery, and payment reconciliation."}
            </p>

            <ul className="mt-7 space-y-3.5" aria-label="Security assurances">
              {TRUST_SIGNALS.map(({ icon: Icon, text }) => (
                <li key={text} className="flex items-center gap-3 text-xs font-medium text-white/90">
                  <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/10 text-[#DFC075]">
                    <Icon className="h-4 w-4" />
                  </span>
                  <span>{text}</span>
                </li>
              ))}
            </ul>
          </div>

          <nav aria-label="Portal links" className="relative z-10 mt-8 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 pt-4 text-xs font-medium">
            <Link to="/" className="text-white/80 transition hover:text-white hover:underline">
              ← Back to storefront
            </Link>
            <Link to="/login" className="text-[#E7C878] transition hover:text-[#F5DC9B] hover:underline">
              Customer portal login →
            </Link>
          </nav>
        </aside>

        {/* Right Focused Auth Surface */}
        <section className="md:col-span-7 bg-m3-surface-lowest p-7 sm:p-10 flex flex-col justify-center">
          <div className="mb-6">
            <h1 className="font-display text-2xl font-bold tracking-tight text-m3-primary">
              Sign in to {title}
            </h1>
            <p className="mt-1.5 text-sm text-m3-on-surface-variant">
              Enter your staff email or 10-digit mobile number.
            </p>
          </div>

          {customerUser && (
            <div className="bg-m3-primary-container text-m3-on-primary-container rounded-2xl p-3.5 text-xs mb-5 flex items-start gap-2.5">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-m3-primary" />
              <div className="min-w-0 leading-relaxed">
                <p>
                  You&apos;re signed into the storefront as{" "}
                  <span className="font-semibold">{customerUser.name}</span>. Accessing the staff console requires{" "}
                  {isAdmin ? "an Admin" : "a Delivery"} login.
                </p>
                <Link
                  to="/account"
                  className="mt-1 inline-block font-semibold text-m3-primary underline-offset-2 hover:underline"
                >
                  Go to customer account
                </Link>
              </div>
            </div>
          )}

          <form onSubmit={submit} noValidate className="space-y-4">
            <Field label="Staff email or mobile number">
              <Input
                autoFocus
                value={identifier}
                onChange={(e) => {
                  setIdentifier(e.target.value);
                  if (error) setError(null);
                }}
                autoComplete="username"
                placeholder="e.g. ops@starhoreca.com or 98XXXXXXXX"
              />
            </Field>

            <Field label="Password">
              <PasswordInput
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (error) setError(null);
                }}
                autoComplete="current-password"
                placeholder="Enter your password"
              />
            </Field>

            {error && (
              <div role="alert">
                <ErrorBox message={error} />
              </div>
            )}

            <Button type="submit" size="lg" className="w-full rounded-full" loading={isLoading}>
              {!isLoading && <ShieldCheck className="h-4 w-4" />}
              <span>Sign in to console</span>
            </Button>
          </form>

          <details className="group mt-6 rounded-2xl bg-m3-surface-low/85 text-xs text-m3-on-surface-variant">
            <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 font-semibold text-m3-on-surface transition hover:text-m3-primary [&::-webkit-details-marker]:hidden">
              <span>Trouble signing in?</span>
              <ChevronDown className="h-4 w-4 shrink-0 text-m3-on-surface-variant transition-transform duration-150 group-open:rotate-180" />
            </summary>
            <div className="space-y-2 px-4 pb-3.5 leading-relaxed">
              <p>
                Staff passwords and account status are managed by an Owner in{" "}
                <span className="font-semibold text-m3-on-surface">Team &amp; access</span>. If your login is disabled
                or you need a password reset, contact an Owner to update your account.
              </p>
              {(settings?.phone || settings?.email) && (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-0.5 text-[11px] text-m3-on-surface">
                  {settings.phone && (
                    <span>
                      Phone:{" "}
                      <a href={`tel:${settings.phone}`} className="font-semibold text-m3-primary hover:underline">
                        {settings.phone}
                      </a>
                    </span>
                  )}
                  {settings.email && (
                    <span>
                      Email:{" "}
                      <a href={`mailto:${settings.email}`} className="font-semibold text-m3-primary hover:underline">
                        {settings.email}
                      </a>
                    </span>
                  )}
                </div>
              )}
            </div>
          </details>
        </section>
      </div>
    </div>
  );
}
