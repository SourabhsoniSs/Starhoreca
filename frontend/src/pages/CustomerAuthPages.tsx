import { useId, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  FileText,
  HelpCircle,
  Info,
  LogIn,
  Mail,
  Phone,
  Repeat,
  ShieldCheck,
  Tags,
} from "lucide-react";
import { toast } from "sonner";
import {
  assessPassword,
  digitsOnly,
  EMAIL_REGEX,
  isValidPhone,
  safeRedirectTarget,
} from "../lib/authValidation";
import { BUSINESS_TYPES } from "../lib/states";
import { useAppDispatch, useAppSelector } from "../store";
import { errorMessage } from "../store/api";
import { authActions } from "../store/slices";
import {
  useGetStoreSettingsQuery,
  useLoginMutation,
  useRegisterMutation,
  type RegisterInput,
} from "../store/shopApi";
import { Button, ErrorBox, Field, Input, PasswordInput, Select } from "../ui/kit";

type LocationRedirectState = {
  redirect?: string;
  from?: string | { pathname?: string; search?: string };
} | null;

function resolveRedirect(searchParams: URLSearchParams, state: unknown): string {
  const s = state as LocationRedirectState;
  const fromState =
    typeof s?.redirect === "string"
      ? s.redirect
      : typeof s?.from === "string"
        ? s.from
        : s?.from?.pathname
          ? `${s.from.pathname}${s.from.search ?? ""}`
          : undefined;
  return safeRedirectTarget(searchParams.get("redirect") || fromState, "/account");
}

function buildAuthSwitchPath(target: "/login" | "/register", redirectTo: string): string {
  return redirectTo !== "/account" ? `${target}?redirect=${encodeURIComponent(redirectTo)}` : target;
}

interface AuthPageShellProps {
  badge: string;
  headline: string;
  subtitle: string;
  supportPhone?: string;
  supportEmail?: string;
  panelBody: ReactNode;
  children: ReactNode;
}

function AuthPageShell({
  badge,
  headline,
  subtitle,
  supportPhone,
  supportEmail,
  panelBody,
  children,
}: AuthPageShellProps) {
  return (
    <div className="flex min-h-screen flex-col bg-m3-surface text-m3-on-surface">
      <header className="sticky top-0 z-20 bg-m3-surface-lowest shadow-xs">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4">
          <Link to="/" className="inline-flex shrink-0 items-center rounded-xl py-1">
            <img
              src="/images/starhoreca-logo.jpeg"
              alt="Starhoreca"
              className="h-9 w-auto object-contain"
            />
          </Link>

          <div className="flex items-center gap-2 sm:gap-3">
            {supportPhone && (
              <a
                href={`tel:${supportPhone.replace(/\s+/g, "")}`}
                aria-label={`Call wholesale support ${supportPhone}`}
                className="m3-state-layer inline-flex items-center gap-1.5 rounded-full bg-m3-surface-low px-3 py-1.5 text-xs font-semibold text-m3-primary shadow-2xs transition hover:bg-m3-surface-container"
              >
                <Phone className="h-3.5 w-3.5 text-[#C59B38]" aria-hidden="true" />
                <span className="tabular-nums">{supportPhone}</span>
              </a>
            )}
            <Link
              to="/catalogue"
              className="m3-state-layer inline-flex items-center gap-1.5 rounded-full bg-m3-surface-low px-3.5 py-1.5 text-xs font-semibold text-m3-on-surface shadow-2xs transition hover:text-m3-primary sm:text-sm"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Back to catalog</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="flex flex-1 items-center">
        <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:py-10 lg:grid lg:grid-cols-12 lg:items-stretch lg:gap-8">
          <aside className="relative mb-4 overflow-hidden rounded-[22px] bg-brand px-5 py-4 text-white m3-elevation-3 lg:col-span-5 lg:mb-0 lg:flex lg:flex-col lg:justify-between lg:rounded-[28px] lg:p-8">
            <div
              className="pointer-events-none absolute -right-14 -top-14 h-44 w-44 rounded-full bg-[#C59B38]/15 blur-2xl"
              aria-hidden="true"
            />

            <div className="relative">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#C89B34]/20 px-3 py-1 text-[11px] font-bold tracking-wide text-[#DFC075]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#C59B38]" aria-hidden="true" />
                {badge}
              </span>
              <h1 className="mt-2.5 font-display text-xl font-extrabold tracking-tight text-white lg:mt-4 lg:text-3xl lg:leading-tight">
                {headline}
              </h1>
              <p className="mt-1 text-xs leading-relaxed text-white/75 lg:mt-2.5 lg:text-sm">
                {subtitle}
              </p>

              <div className="mt-7 hidden lg:block">{panelBody}</div>
            </div>

            {(supportPhone || supportEmail) && (
              <div className="relative mt-8 hidden rounded-2xl bg-white/8 px-4 py-3.5 lg:block">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#DFC075]">
                  Partner Desk Support
                </p>
                <div className="mt-2 flex flex-col gap-1.5 text-xs text-white/90">
                  {supportPhone && (
                    <a
                      href={`tel:${supportPhone.replace(/\s+/g, "")}`}
                      className="inline-flex items-center gap-2 transition hover:text-[#DFC075]"
                    >
                      <Phone className="h-3.5 w-3.5 text-[#C59B38]" aria-hidden="true" />
                      <span className="tabular-nums">{supportPhone}</span>
                    </a>
                  )}
                  {supportEmail && (
                    <a
                      href={`mailto:${supportEmail}`}
                      className="inline-flex items-center gap-2 transition hover:text-[#DFC075]"
                    >
                      <Mail className="h-3.5 w-3.5 text-[#C59B38]" aria-hidden="true" />
                      <span className="truncate">{supportEmail}</span>
                    </a>
                  )}
                </div>
              </div>
            )}
          </aside>

          <section className="rounded-[28px] bg-m3-surface-lowest p-6 m3-elevation-2 sm:p-9 lg:col-span-7">
            {children}
          </section>
        </div>
      </main>
    </div>
  );
}

const LOGIN_PERKS = [
  {
    icon: FileText,
    title: "GST Input Credit Invoices",
    detail: "HSN-wise CGST, SGST & IGST invoices ready to download on every dispatch.",
  },
  {
    icon: Tags,
    title: "Slab & Negotiated City Pricing",
    detail: "Live bulk slab breaks and custom contract pricing tailored to your outlet.",
  },
  {
    icon: Repeat,
    title: "Standing Kitchen Reorders",
    detail: "One-tap repeat orders, outlet management, and credit ledger visibility.",
  },
] as const;

export function CustomerLoginPage() {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const customerSession = useAppSelector((s) => s.auth.customer);
  const settings = useGetStoreSettingsQuery();
  const [login, loginState] = useLoginMutation();

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{ identifier?: string; password?: string }>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const helpId = useId();

  const redirectTo = resolveRedirect(searchParams, location.state);

  if (customerSession) {
    return <Navigate to={redirectTo} replace />;
  }

  const supportPhone = settings.data?.phone;
  const supportEmail = settings.data?.email;

  const validate = () => {
    const next: { identifier?: string; password?: string } = {};
    if (identifier.trim().length < 3) {
      next.identifier = "Enter your registered 10-digit mobile number or work email";
    }
    if (!password) {
      next.password = "Enter your password";
    }
    setFieldErrors(next);
    return !next.identifier && !next.password;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setServerError(null);
    if (!validate()) return;

    try {
      const res = await login({
        identifier: identifier.trim(),
        password,
        role: "customer",
      }).unwrap();
      dispatch(authActions.setSession(res));
      toast.success(`Welcome back, ${res.user.name}`);
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setServerError(errorMessage(err, "Sign in failed. Please check your credentials."));
    }
  };

  return (
    <AuthPageShell
      badge="Verified Wholesale Partner Access"
      headline="Welcome back to Starhoreca"
      subtitle="Sign in to view negotiated kitchen rates, place bulk orders, and manage GST invoices."
      supportPhone={supportPhone}
      supportEmail={supportEmail}
      panelBody={
        <ul className="space-y-4">
          {LOGIN_PERKS.map((perk) => {
            const Icon = perk.icon;
            return (
              <li key={perk.title} className="flex items-start gap-3.5">
                <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 text-[#C59B38]">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-white">{perk.title}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-white/70">{perk.detail}</p>
                </div>
              </li>
            );
          })}
        </ul>
      }
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-m3-on-surface">
            Partner Sign In
          </h2>
          <p className="mt-1 text-sm text-m3-on-surface-variant">
            Use your registered mobile number or work email.
          </p>
        </div>
        <Link
          to={buildAuthSwitchPath("/register", redirectTo)}
          className="m3-state-layer inline-flex items-center rounded-full bg-m3-primary-container px-3.5 py-1.5 text-xs font-semibold text-m3-on-primary-container transition hover:shadow-xs"
        >
          New business? Create account
        </Link>
      </div>

      <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
        {serverError && (
          <div role="alert">
            <ErrorBox message={serverError} />
          </div>
        )}

        <Field label="Mobile number or email" error={fieldErrors.identifier}>
          <Input
            autoFocus
            value={identifier}
            onChange={(e) => {
              setIdentifier(e.target.value);
              if (fieldErrors.identifier) setFieldErrors((p) => ({ ...p, identifier: undefined }));
              if (serverError) setServerError(null);
            }}
            placeholder="10-digit mobile or work email"
            autoComplete="username"
            required
          />
        </Field>

        <Field label="Password" error={fieldErrors.password}>
          <PasswordInput
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (fieldErrors.password) setFieldErrors((p) => ({ ...p, password: undefined }));
              if (serverError) setServerError(null);
            }}
            placeholder="Enter your password"
            autoComplete="current-password"
            required
          />
        </Field>

        <Button
          type="submit"
          size="lg"
          className="mt-2 w-full"
          loading={loginState.isLoading}
        >
          {!loginState.isLoading && <LogIn className="h-4 w-4" aria-hidden="true" />}
          Sign in
        </Button>
      </form>

      <div className="mt-6 rounded-2xl bg-m3-surface-low/80 px-4 py-3 shadow-2xs">
        <button
          type="button"
          aria-expanded={helpOpen}
          aria-controls={helpId}
          onClick={() => setHelpOpen((v) => !v)}
          className="flex w-full cursor-pointer items-center justify-between gap-2 text-left text-xs font-semibold text-m3-primary"
        >
          <span className="inline-flex items-center gap-2">
            <HelpCircle className="h-4 w-4 text-[#C59B38]" aria-hidden="true" />
            Having trouble signing in?
          </span>
          <ChevronDown
            className={`h-4 w-4 transition-transform duration-200 ${helpOpen ? "rotate-180" : ""}`}
            aria-hidden="true"
          />
        </button>

        {helpOpen && (
          <div id={helpId} className="mt-3 space-y-2 text-xs leading-relaxed text-m3-on-surface-variant">
            <p>
              <strong className="font-semibold text-m3-on-surface">Pending verification:</strong>{" "}
              New accounts can sign in immediately to browse wholesale prices; checkout activates once verified by our team.
            </p>
            <p>
              <strong className="font-semibold text-m3-on-surface">
                Disabled account or forgotten password:
              </strong>{" "}
              Enter your 10-digit mobile without <span className="font-mono">+91</span>, or reach our Partner Desk to verify or reactivate your account.
            </p>
            {(supportPhone || supportEmail) && (
              <div className="flex flex-wrap items-center gap-3 pt-1">
                {supportPhone && (
                  <a
                    href={`tel:${supportPhone.replace(/\s+/g, "")}`}
                    className="inline-flex items-center gap-1.5 font-semibold text-m3-primary hover:underline"
                  >
                    <Phone className="h-3.5 w-3.5 text-[#C59B38]" aria-hidden="true" />
                    <span className="tabular-nums">{supportPhone}</span>
                  </a>
                )}
                {supportEmail && (
                  <a
                    href={`mailto:${supportEmail}`}
                    className="inline-flex items-center gap-1.5 font-semibold text-m3-primary hover:underline"
                  >
                    <Mail className="h-3.5 w-3.5 text-[#C59B38]" aria-hidden="true" />
                    <span>{supportEmail}</span>
                  </a>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="mt-5 flex items-center justify-between rounded-2xl bg-m3-surface-low/55 px-4 py-2.5 text-xs text-m3-on-surface-variant">
        <span>Starhoreca operations team?</span>
        <Link to="/admin" className="font-semibold text-m3-primary transition hover:underline">
          Staff / Admin login &rarr;
        </Link>
      </div>
    </AuthPageShell>
  );
}

const ONBOARDING_STAGES = [
  {
    step: "1",
    title: "Create login & browse live wholesale rates",
    detail: "Immediate access to bulk pack rates, slab discounts & SKU availability.",
  },
  {
    step: "2",
    title: "Instant team verification unlocks checkout & GST billing",
    detail: "Quick business validation enables wholesale dispatch and tax credit invoices.",
  },
  {
    step: "3",
    title: "Optional credit terms & recurring deliveries",
    detail: "Scale seamlessly with net credit cycles and scheduled outlet restocks.",
  },
] as const;

interface RegisterFormState {
  name: string;
  businessName: string;
  businessType: string;
  phone: string;
  email: string;
  password: string;
  confirmPassword: string;
}

type RegisterField = keyof RegisterFormState;

const INITIAL_REGISTER_FORM: RegisterFormState = {
  name: "",
  businessName: "",
  businessType: "Restaurant",
  phone: "",
  email: "",
  password: "",
  confirmPassword: "",
};

const REGISTER_FIELDS: RegisterField[] = [
  "name",
  "businessName",
  "businessType",
  "phone",
  "email",
  "password",
  "confirmPassword",
];

function validateRegisterField(field: RegisterField, form: RegisterFormState): string | undefined {
  switch (field) {
    case "name":
      return form.name.trim().length < 2
        ? "Enter owner or contact name (min 2 chars)"
        : undefined;
    case "businessName":
      return form.businessName.trim().length < 2
        ? "Enter hotel, restaurant or business name (min 2 chars)"
        : undefined;
    case "phone":
      return !isValidPhone(form.phone)
        ? "Enter a valid 10-digit mobile number starting with 6–9"
        : undefined;
    case "email": {
      const clean = form.email.trim();
      if (!clean) return "Enter your email ID";
      return !EMAIL_REGEX.test(clean) ? "Enter a valid email ID" : undefined;
    }
    case "password":
      return form.password.length < 8
        ? "Password must be at least 8 characters"
        : undefined;
    case "confirmPassword":
      if (!form.confirmPassword) return "Confirm your password";
      return form.confirmPassword !== form.password
        ? "Passwords do not match"
        : undefined;
    default:
      return undefined;
  }
}

export function CustomerRegisterPage() {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const customerSession = useAppSelector((s) => s.auth.customer);
  const settings = useGetStoreSettingsQuery();
  const [register, registerState] = useRegisterMutation();

  const [form, setForm] = useState<RegisterFormState>(INITIAL_REGISTER_FORM);
  const [touched, setTouched] = useState<Partial<Record<RegisterField, boolean>>>({});
  const [errors, setErrors] = useState<Partial<Record<RegisterField, string>>>({});
  const [serverError, setServerError] = useState<string | null>(null);

  const redirectTo = resolveRedirect(searchParams, location.state);
  const pwAssessment = useMemo(() => assessPassword(form.password), [form.password]);

  if (customerSession) {
    return <Navigate to={redirectTo} replace />;
  }

  const supportPhone = settings.data?.phone;
  const supportEmail = settings.data?.email;

  const updateField = (field: RegisterField, rawValue: string) => {
    const value = field === "phone" ? digitsOnly(rawValue, 10) : rawValue;
    const nextForm: RegisterFormState = { ...form, [field]: value };
    setForm(nextForm);
    if (serverError) setServerError(null);

    setErrors((prev) => {
      const updated = { ...prev };
      if (touched[field] || prev[field]) {
        updated[field] = validateRegisterField(field, nextForm);
      }
      if (
        (field === "password" || field === "confirmPassword") &&
        (touched.confirmPassword || prev.confirmPassword || nextForm.confirmPassword.length > 0)
      ) {
        updated.confirmPassword = validateRegisterField("confirmPassword", nextForm);
      }
      return updated;
    });
  };

  const handleBlur = (field: RegisterField) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    setErrors((prev) => ({
      ...prev,
      [field]: validateRegisterField(field, form),
    }));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setServerError(null);

    const nextTouched: Partial<Record<RegisterField, boolean>> = {};
    const nextErrors: Partial<Record<RegisterField, string>> = {};
    let valid = true;

    for (const f of REGISTER_FIELDS) {
      nextTouched[f] = true;
      const err = validateRegisterField(f, form);
      nextErrors[f] = err;
      if (err) valid = false;
    }

    setTouched(nextTouched);
    setErrors(nextErrors);
    if (!valid) return;

    const payload: RegisterInput = {
      name: form.name.trim(),
      phone: form.phone.trim(),
      email: form.email.trim(),
      password: form.password,
      businessName: form.businessName.trim(),
      businessType: form.businessType,
    };

    try {
      const res = await register(payload).unwrap();
      dispatch(authActions.setSession(res));
      toast.success("Account created. Ordering unlocks once verified.");
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setServerError(errorMessage(err, "Registration failed. Please review your details."));
    }
  };

  const confirmMatch =
    form.confirmPassword.length > 0 && form.confirmPassword === form.password;

  const strengthBarClass = !form.password
    ? "bg-m3-surface-highest"
    : !pwAssessment.minLength
      ? "bg-m3-error"
      : pwAssessment.score < 3
        ? "bg-[#C59B38]"
        : "bg-m3-success";

  return (
    <AuthPageShell
      badge="HoReCa Wholesale Onboarding"
      headline="Quick partner registration"
      subtitle="Join restaurants, hotels, cloud kitchens & caterers sourcing direct wholesale staples."
      supportPhone={supportPhone}
      supportEmail={supportEmail}
      panelBody={
        <ol className="space-y-4">
          {ONBOARDING_STAGES.map((item) => (
            <li key={item.step} className="flex items-start gap-3.5">
              <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#C89B34] text-xs font-extrabold text-[#071529] tabular-nums">
                {item.step}
              </span>
              <div>
                <p className="text-sm font-semibold text-white">{item.title}</p>
                <p className="mt-0.5 text-xs leading-relaxed text-white/70">{item.detail}</p>
              </div>
            </li>
          ))}
        </ol>
      }
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-m3-on-surface">
            Create business account
          </h2>
          <p className="mt-1 text-sm text-m3-on-surface-variant">
            Enter basic business details &amp; login credentials to get started.
          </p>
        </div>
        <Link
          to={buildAuthSwitchPath("/login", redirectTo)}
          className="m3-state-layer inline-flex items-center rounded-full bg-m3-primary-container px-3.5 py-1.5 text-xs font-semibold text-m3-on-primary-container transition hover:shadow-xs"
        >
          Already a partner? Sign in
        </Link>
      </div>

      <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
        {serverError && (
          <div role="alert">
            <ErrorBox message={serverError} />
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Owner / contact name *" error={errors.name}>
            <Input
              autoFocus
              value={form.name}
              onChange={(e) => updateField("name", e.target.value)}
              onBlur={() => handleBlur("name")}
              placeholder="e.g. Rajesh Sharma"
              autoComplete="name"
              maxLength={80}
              required
            />
          </Field>

          <Field label="Mobile number *" error={errors.phone}>
            <Input
              value={form.phone}
              onChange={(e) => updateField("phone", e.target.value)}
              onBlur={() => handleBlur("phone")}
              inputMode="numeric"
              maxLength={10}
              placeholder="10-digit mobile number"
              autoComplete="tel-national"
              className="tabular-nums"
              required
            />
          </Field>

          <Field label="Hotel / restaurant / business name *" error={errors.businessName}>
            <Input
              value={form.businessName}
              onChange={(e) => updateField("businessName", e.target.value)}
              onBlur={() => handleBlur("businessName")}
              placeholder="e.g. Spice Route Kitchen"
              autoComplete="organization"
              maxLength={120}
              required
            />
          </Field>

          <Field label="Business category">
            <Select
              value={form.businessType}
              onChange={(e) => updateField("businessType", e.target.value)}
            >
              {BUSINESS_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <Field label="Email ID *" error={errors.email}>
          <Input
            type="email"
            value={form.email}
            onChange={(e) => updateField("email", e.target.value)}
            onBlur={() => handleBlur("email")}
            placeholder="owner@restaurant.com"
            autoComplete="email"
            required
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Password *" error={errors.password}>
            <PasswordInput
              value={form.password}
              onChange={(e) => updateField("password", e.target.value)}
              onBlur={() => handleBlur("password")}
              placeholder="Minimum 8 characters"
              autoComplete="new-password"
              maxLength={100}
              required
            />
          </Field>

          <Field
            label="Confirm password *"
            hint={confirmMatch && !errors.confirmPassword ? "Passwords match" : undefined}
            error={errors.confirmPassword}
          >
            <PasswordInput
              value={form.confirmPassword}
              onChange={(e) => updateField("confirmPassword", e.target.value)}
              onBlur={() => handleBlur("confirmPassword")}
              placeholder="Re-enter password"
              autoComplete="new-password"
              maxLength={100}
              required
            />
          </Field>
        </div>

        {form.password && (
          <div className="rounded-2xl bg-m3-surface-low/80 px-4 py-3 shadow-2xs">
            <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-m3-on-surface-variant">
              <span>Password strength</span>
              {pwAssessment.label && (
                <span
                  className={
                    !pwAssessment.minLength
                      ? "font-semibold text-m3-error"
                      : pwAssessment.score === 3
                        ? "font-semibold text-m3-success"
                        : "font-semibold text-[#8B6712]"
                  }
                >
                  {pwAssessment.label}
                </span>
              )}
            </div>
            <div className="mt-2 grid grid-cols-3 gap-1.5" aria-hidden="true">
              {[1, 2, 3].map((segment) => (
                <span
                  key={segment}
                  className={`h-1.5 rounded-full transition-colors ${
                    pwAssessment.score >= segment
                      ? strengthBarClass
                      : "bg-m3-surface-highest"
                  }`}
                />
              ))}
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
                  pwAssessment.minLength
                    ? "bg-m3-success-container text-m3-on-success-container"
                    : "bg-m3-surface-container text-m3-on-surface-variant"
                }`}
              >
                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                Min 8 characters
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
                  pwAssessment.hasLetter && pwAssessment.hasNumberOrSymbol
                    ? "bg-m3-success-container text-m3-on-success-container"
                    : "bg-m3-surface-container text-m3-on-surface-variant"
                }`}
              >
                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                Letters &amp; numbers/symbols
              </span>
            </div>
          </div>
        )}

        <div className="flex items-start gap-2.5 rounded-2xl bg-m3-primary-container/55 px-4 py-3 text-xs leading-relaxed text-m3-on-primary-container">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-m3-primary" aria-hidden="true" />
          <p>
            Delivery addresses &amp; optional GSTIN/FSSAI details can be added later from your Business Profile or at Checkout.
          </p>
        </div>

        <Button
          type="submit"
          size="lg"
          className="w-full"
          loading={registerState.isLoading}
        >
          Create business account
        </Button>
      </form>
    </AuthPageShell>
  );
}
