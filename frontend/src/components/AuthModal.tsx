import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Info, LogIn, ShieldCheck, X } from "lucide-react";
import { toast } from "sonner";
import { useStore } from "../context/StoreContext";
import {
  assessPassword,
  digitsOnly,
  EMAIL_REGEX,
  isValidPhone,
} from "../lib/authValidation";
import { BUSINESS_TYPES } from "../lib/states";
import { useAppDispatch } from "../store";
import { errorMessage } from "../store/api";
import { authActions } from "../store/slices";
import { useLoginMutation, useRegisterMutation } from "../store/shopApi";
import { Button, ErrorBox, Field, Input, PasswordInput, Select } from "../ui/kit";

interface SignupState {
  name: string;
  businessName: string;
  businessType: string;
  phone: string;
  email: string;
  password: string;
}

type SignupField = keyof SignupState;
type ModalErrorField = SignupField | "identifier" | "loginPassword";

const emptySignup: SignupState = {
  name: "",
  businessName: "",
  businessType: "Restaurant",
  phone: "",
  email: "",
  password: "",
};

function validateSignupField(field: SignupField, form: SignupState): string | undefined {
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
        ? "Enter a valid 10-digit mobile starting with 6–9"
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
    default:
      return undefined;
  }
}

export function AuthModal() {
  const { authModal, closeAuthModal, setAuthMode } = useStore();
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const [login, loginState] = useLoginMutation();
  const [register, registerState] = useRegisterMutation();

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [form, setForm] = useState<SignupState>(emptySignup);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<ModalErrorField, string>>>({});
  const [error, setError] = useState<string | null>(null);

  const isSignup = authModal.mode === "signup";
  const pwAssessment = useMemo(() => assessPassword(form.password), [form.password]);

  // keep state identity when already empty, so these resets never trigger a re-render on their own
  const clearFieldErrors = useCallback(
    () => setFieldErrors((prev) => (Object.keys(prev).length ? {} : prev)),
    []
  );

  const resetTransient = useCallback(() => {
    setError(null);
    clearFieldErrors();
    setPassword("");
    setForm((prev) => (prev.password ? { ...prev, password: "" } : prev));
  }, [clearFieldErrors]);

  const handleClose = useCallback(() => {
    resetTransient();
    closeAuthModal();
  }, [closeAuthModal, resetTransient]);

  // closeAuthModal from useStore() is a new function every render; read it through a ref
  // so the effect below runs only when the modal opens or closes.
  const handleCloseRef = useRef(handleClose);
  handleCloseRef.current = handleClose;

  useEffect(() => {
    if (!authModal.isOpen) {
      resetTransient();
      return;
    }
    setError(null);
    clearFieldErrors();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && handleCloseRef.current();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [authModal.isOpen, resetTransient, clearFieldErrors]);

  if (!authModal.isOpen) return null;

  const fullPageBase = isSignup ? "/register" : "/login";
  const fullPageTo =
    pathname === "/checkout" || pathname.startsWith("/account")
      ? `${fullPageBase}?redirect=${encodeURIComponent(`${pathname}${search}`)}`
      : fullPageBase;

  const setSignupField = (field: SignupField, rawValue: string) => {
    const value = field === "phone" ? digitsOnly(rawValue, 10) : rawValue;
    const nextForm: SignupState = { ...form, [field]: value };

    setForm(nextForm);
    if (error) setError(null);
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({
        ...prev,
        [field]: validateSignupField(field, nextForm),
      }));
    }
  };

  const blurSignupField = (field: SignupField) => {
    setFieldErrors((prev) => ({
      ...prev,
      [field]: validateSignupField(field, form),
    }));
  };

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanId = identifier.trim();
    const nextErrors: Partial<Record<ModalErrorField, string>> = {};
    if (cleanId.length < 3) {
      nextErrors.identifier = "Enter your registered mobile number or email";
    }
    if (!password) {
      nextErrors.loginPassword = "Enter your password";
    }
    if (nextErrors.identifier || nextErrors.loginPassword) {
      setFieldErrors(nextErrors);
      return;
    }

    try {
      const res = await login({ identifier: cleanId, password, role: "customer" }).unwrap();
      dispatch(authActions.setSession(res));
      toast.success(`Welcome back, ${res.user.name}`);
      handleClose();
    } catch (err) {
      setError(errorMessage(err, "Login failed"));
    }
  };

  const handleSignup = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const fieldsToCheck: SignupField[] = [
      "name",
      "businessName",
      "phone",
      "email",
      "password",
    ];

    const nextErrors: Partial<Record<ModalErrorField, string>> = {};
    let hasError = false;
    for (const f of fieldsToCheck) {
      const msg = validateSignupField(f, form);
      if (msg) {
        nextErrors[f] = msg;
        hasError = true;
      }
    }
    if (hasError) {
      setFieldErrors(nextErrors);
      return;
    }

    try {
      const res = await register({
        name: form.name.trim(),
        phone: form.phone.trim(),
        email: form.email.trim(),
        password: form.password,
        businessName: form.businessName.trim(),
        businessType: form.businessType,
      }).unwrap();

      dispatch(authActions.setSession(res));
      toast.success("Account created. We'll verify your business shortly.");
      setForm(emptySignup);
      handleClose();
      if (pathname !== "/checkout") {
        navigate("/account");
      }
    } catch (err) {
      setError(errorMessage(err, "Registration failed"));
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div
        className="fixed inset-0 bg-[#0B1F3A]/45 backdrop-blur-[2px]"
        onClick={handleClose}
        aria-hidden="true"
      />

      <div className="relative z-10 flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-[28px] bg-m3-surface-lowest m3-elevation-4 sm:rounded-[28px]">
        <div className="bg-m3-surface-low/85 px-6 py-5 shadow-2xs">
          <div className="flex items-start justify-between gap-4">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-m3-primary-container px-3 py-0.5 text-[11px] font-semibold text-m3-on-primary-container">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Starhoreca business account
              </span>
              <h2
                id="auth-modal-title"
                className="mt-2 font-display text-xl font-bold text-m3-on-surface"
              >
                {isSignup ? "Register your business" : "Sign in to your account"}
              </h2>
            </div>
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close"
              className="m3-state-layer flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-m3-on-surface-variant"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5">
            {/* M3 Segmented Pill Switcher */}
            <div className="inline-flex rounded-full bg-m3-surface-highest p-1">
              {(["login", "signup"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    if (authModal.mode !== m) {
                      resetTransient();
                      setAuthMode(m);
                    }
                  }}
                  className={`m3-ease cursor-pointer rounded-full px-5 py-1.5 text-xs font-bold transition ${
                    authModal.mode === m
                      ? "bg-m3-surface-lowest text-m3-primary m3-elevation-1"
                      : "text-m3-on-surface-variant hover:text-m3-on-surface"
                  }`}
                >
                  {m === "login" ? "Login" : "Create account"}
                </button>
              ))}
            </div>

            <Link
              to={fullPageTo}
              onClick={handleClose}
              className="inline-flex items-center gap-1 rounded-full bg-m3-surface-lowest px-3 py-1.5 text-xs font-semibold text-m3-primary shadow-2xs transition hover:shadow-xs"
            >
              Full-page experience <span aria-hidden="true">↗</span>
            </Link>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {error && (
            <div role="alert" className="mb-4">
              <ErrorBox message={error} className="text-xs" />
            </div>
          )}

          {!isSignup ? (
            <form onSubmit={handleLogin} noValidate className="space-y-4">
              <Field label="Mobile number or email" error={fieldErrors.identifier}>
                <Input
                  autoFocus
                  value={identifier}
                  onChange={(e) => {
                    setIdentifier(e.target.value);
                    if (fieldErrors.identifier) setFieldErrors((p) => ({ ...p, identifier: undefined }));
                    if (error) setError(null);
                  }}
                  placeholder="10-digit mobile or work email"
                  autoComplete="username"
                  required
                />
              </Field>
              <Field label="Password" error={fieldErrors.loginPassword}>
                <PasswordInput
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (fieldErrors.loginPassword) setFieldErrors((p) => ({ ...p, loginPassword: undefined }));
                    if (error) setError(null);
                  }}
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  required
                />
              </Field>
              <Button
                type="submit"
                size="lg"
                className="w-full"
                loading={loginState.isLoading}
              >
                {!loginState.isLoading && <LogIn className="h-4 w-4" aria-hidden="true" />}
                Sign in
              </Button>
            </form>
          ) : (
            <form onSubmit={handleSignup} noValidate className="space-y-4">
              <div className="grid gap-3.5 sm:grid-cols-2">
                <Field label="Owner / contact name *" error={fieldErrors.name}>
                  <Input
                    autoFocus
                    value={form.name}
                    onChange={(e) => setSignupField("name", e.target.value)}
                    onBlur={() => blurSignupField("name")}
                    placeholder="Full name"
                    autoComplete="name"
                    maxLength={80}
                    required
                  />
                </Field>
                <Field label="Mobile number *" error={fieldErrors.phone}>
                  <Input
                    value={form.phone}
                    onChange={(e) => setSignupField("phone", e.target.value)}
                    onBlur={() => blurSignupField("phone")}
                    inputMode="numeric"
                    maxLength={10}
                    placeholder="10-digit mobile"
                    autoComplete="tel-national"
                    className="tabular-nums"
                    required
                  />
                </Field>
                <Field label="Hotel / restaurant / business name *" error={fieldErrors.businessName}>
                  <Input
                    value={form.businessName}
                    onChange={(e) => setSignupField("businessName", e.target.value)}
                    onBlur={() => blurSignupField("businessName")}
                    placeholder="e.g. Spice Route Kitchen"
                    autoComplete="organization"
                    maxLength={120}
                    required
                  />
                </Field>
                <Field label="Business category">
                  <Select
                    value={form.businessType}
                    onChange={(e) => setSignupField("businessType", e.target.value)}
                  >
                    {BUSINESS_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>

              <Field label="Email ID *" error={fieldErrors.email}>
                <Input
                  type="email"
                  value={form.email}
                  onChange={(e) => setSignupField("email", e.target.value)}
                  onBlur={() => blurSignupField("email")}
                  placeholder="owner@restaurant.com"
                  autoComplete="email"
                  required
                />
              </Field>

              <Field
                label="Password *"
                hint={pwAssessment.label || "At least 8 characters"}
                error={fieldErrors.password}
              >
                <PasswordInput
                  value={form.password}
                  onChange={(e) => setSignupField("password", e.target.value)}
                  onBlur={() => blurSignupField("password")}
                  autoComplete="new-password"
                  placeholder="At least 8 characters"
                  maxLength={100}
                  required
                />
              </Field>

              <div className="flex items-start gap-2.5 rounded-2xl bg-m3-primary-container/55 px-4 py-3 text-[11px] leading-relaxed text-m3-on-primary-container">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-m3-primary" aria-hidden="true" />
                <p>
                  Delivery addresses &amp; optional GSTIN/FSSAI details can be added later in Business Profile or Checkout.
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
          )}
        </div>
      </div>
    </div>
  );
}
