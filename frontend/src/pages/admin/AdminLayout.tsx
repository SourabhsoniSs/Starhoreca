import { Suspense, useEffect, useId, useMemo, useState, type FormEvent } from "react";
import { Link, NavLink, Navigate, Outlet, useLocation } from "react-router-dom";
import {
  BarChart3,
  Boxes,
  ChevronRight,
  ClipboardList,
  CreditCard,
  ExternalLink,
  FileText,
  FolderTree,
  HelpCircle,
  History,
  Image,
  KeyRound,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Menu,
  MessageSquareQuote,
  Package,
  Repeat,
  Rows3,
  Search,
  Settings,
  ShieldCheck,
  Tags,
  Truck,
  Users,
  Warehouse,
  X,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { useAppDispatch, useAppSelector } from "../../store";
import { api, errorMessage } from "../../store/api";
import { useAccessQuery, type Area } from "../../store/opsApi";
import { authActions } from "../../store/slices";
import { useChangePasswordMutation, useLogoutMutation } from "../../store/shopApi";
import { Button, Card, ErrorBox, Field, Loading, Modal, PasswordInput } from "../../ui/kit";
import { PanelLogin } from "../PanelLogin";
import { CommandPalette } from "./CommandPalette";

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  area: Area;
  end?: boolean;
}

const NAV: { group: string; items: NavItem[] }[] = [
  {
    group: "Overview",
    items: [
      { to: "/admin", label: "Dashboard", icon: LayoutDashboard, area: "dashboard", end: true },
    ],
  },
  {
    group: "Sales & Orders",
    items: [
      { to: "/admin/orders", label: "Orders", icon: ClipboardList, area: "orders" },
      { to: "/admin/standing-orders", label: "Standing orders", icon: Repeat, area: "orders" },
      { to: "/admin/invoices", label: "GST invoices", icon: FileText, area: "orders" },
      { to: "/admin/support", label: "Support & returns", icon: LifeBuoy, area: "support" },
    ],
  },
  {
    group: "Catalog & Pricing",
    items: [
      { to: "/admin/products", label: "Products", icon: Package, area: "catalog" },
      { to: "/admin/categories", label: "Categories", icon: FolderTree, area: "catalog" },
      { to: "/admin/pricing", label: "Customer pricing", icon: Tags, area: "catalog" },
    ],
  },
  {
    group: "Inventory & Supply",
    items: [
      { to: "/admin/inventory", label: "Inventory", icon: Boxes, area: "inventory" },
      { to: "/admin/purchases", label: "Purchases & suppliers", icon: Warehouse, area: "purchases" },
    ],
  },
  {
    group: "Customers & Logistics",
    items: [
      { to: "/admin/customers", label: "Customers", icon: Users, area: "customers" },
      { to: "/admin/delivery", label: "Delivery team", icon: Truck, area: "delivery" },
    ],
  },
  {
    group: "Finance & Reports",
    items: [
      { to: "/admin/payments", label: "Payments & dues", icon: CreditCard, area: "finance" },
      { to: "/admin/reports", label: "Reports & analytics", icon: BarChart3, area: "reports" },
    ],
  },
  {
    group: "Storefront",
    items: [
      { to: "/admin/sections", label: "Product sections", icon: Rows3, area: "catalog" },
      { to: "/admin/banners", label: "Hero banners", icon: Image, area: "content" },
      { to: "/admin/testimonials", label: "Partner testimonials", icon: MessageSquareQuote, area: "content" },
      { to: "/admin/faqs", label: "FAQs", icon: HelpCircle, area: "content" },
    ],
  },
  {
    group: "Administration",
    items: [
      { to: "/admin/team", label: "Team & access", icon: ShieldCheck, area: "team" },
      { to: "/admin/audit", label: "Audit log", icon: History, area: "team" },
      { to: "/admin/settings", label: "Settings", icon: Settings, area: "settings" },
    ],
  },
];

const ROUTE_AREA: { prefix: string; area: Area }[] = [
  ...NAV.flatMap((g) => g.items.filter((i) => !i.end).map((i) => ({ prefix: i.to, area: i.area }))),
  { prefix: "/admin/content", area: "content" },
];

export function AdminLayout() {
  const session = useAppSelector((s) => s.auth.admin);
  const dispatch = useAppDispatch();
  const [logout, { isLoading: loggingOut }] = useLogoutMutation();
  const [open, setOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const { pathname } = useLocation();
  const access = useAccessQuery(session?.user._id ?? "", { skip: !session });

  // until access loads, show only the dashboard so restricted users never see links they cannot use
  const allowedAreas = useMemo(() => new Set<Area>(access.data?.areas ?? ["dashboard"]), [access.data]);
  const groups = useMemo(() => {
    return NAV.map((g) => ({ ...g, items: g.items.filter((i) => allowedAreas.has(i.area)) })).filter((g) => g.items.length);
  }, [allowedAreas]);
  const pages = useMemo(() => groups.flatMap((g) => g.items.map((i) => ({ to: i.to, label: i.label }))), [groups]);

  const currentArea = useMemo<Area | null>(() => {
    const clean = pathname.replace(/\/+$/, "") || "/admin";
    if (clean === "/admin") return "dashboard";
    const hit = ROUTE_AREA.find((r) => clean === r.prefix || clean.startsWith(`${r.prefix}/`));
    return hit?.area ?? null;
  }, [pathname]);

  const activeBreadcrumb = useMemo(() => {
    const clean = pathname.replace(/\/+$/, "") || "/admin";
    if (clean === "/admin") return { group: "Overview", label: "Dashboard" };
    if (clean === "/admin/content") return { group: "Storefront", label: "Website content" };
    for (const g of NAV) {
      const match = g.items.find((i) => !i.end && (clean === i.to || clean.startsWith(`${i.to}/`)));
      if (match) return { group: g.group, label: match.label };
    }
    return null;
  }, [pathname]);

  useEffect(() => {
    if (!session) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearching((s) => !s);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [session]);

  if (!session) return <PanelLogin role="admin" title="Admin panel" />;

  const roleLabel = access.data?.adminRole ? access.data.adminRole[0]!.toUpperCase() + access.data.adminRole.slice(1) : "";

  const sidebar = (
    <div className="flex min-h-full flex-col justify-between">
      <nav className="flex flex-col px-3 py-3.5" aria-label="Admin navigation">
        {groups.map((g) => (
          <div key={g.group} className="mb-3.5 last:mb-0">
            <p className="px-3.5 pb-1.5 text-[10.5px] font-bold uppercase tracking-wider text-[#DFC075]/90">
              {g.group}
            </p>
            <div className="flex flex-col gap-0.5">
              {g.items.map(({ to, label, icon: Icon, end }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  onClick={() => setOpen(false)}
                  className={({ isActive }) =>
                    `m3-state-layer flex h-9.5 items-center gap-3 rounded-full bg-gradient-to-r px-3.5 text-[13.5px] transition duration-300 ease-out active:scale-[0.97] active:duration-100 ${
                      isActive
                        ? "from-[#D5A73B] to-[#BC8B1E] font-semibold text-[#071529] shadow-xs"
                        : "from-transparent to-transparent font-medium text-white/80 hover:bg-white/10 hover:text-white"
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <Icon className={`h-4 w-4 shrink-0 transition-colors duration-300 ${isActive ? "text-[#071529]" : ""}`} />
                      <span className="truncate">{label}</span>
                    </>
                  )}
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>
      <div className="space-y-1.5 px-3 py-3.5">
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            setChangingPassword(true);
          }}
          className="m3-state-layer flex h-9.5 w-full cursor-pointer items-center justify-between rounded-full bg-white/8 px-3.5 text-xs font-semibold text-white/85 transition hover:bg-white/14 hover:text-white"
        >
          <span>Change password</span>
          <KeyRound className="h-3.5 w-3.5 text-[#DFC075]" />
        </button>
        <Link
          to="/"
          target="_blank"
          rel="noreferrer"
          onClick={() => setOpen(false)}
          className="m3-state-layer flex h-9.5 items-center justify-between rounded-full bg-white/10 px-3.5 text-xs font-semibold text-[#DFC075] shadow-xs transition hover:bg-white/16 hover:text-white"
        >
          <span>View storefront</span>
          <ExternalLink className="h-3.5 w-3.5" />
        </Link>
      </div>
    </div>
  );

  return (
    <div className="admin-theme min-h-screen bg-m3-surface text-m3-on-surface">
      {/* Desktop Brand Navigation Drawer (Deep Navy + Burnished Gold from Starhoreca Logo) */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col bg-brand text-white shadow-[4px_0_18px_rgba(7,21,41,0.14)] lg:flex">
        <Link
          to="/admin"
          className="relative z-10 flex h-16 shrink-0 items-center justify-between gap-2 bg-white px-4 shadow-xs transition hover:bg-[#FAF8F5]"
        >
          <img
            src="/images/starhoreca-logo.jpeg"
            alt="Starhoreca"
            className="h-9 w-auto max-w-[162px] object-contain"
          />
          <span className="rounded-full bg-[#C89B34] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#071529]">
            Admin
          </span>
        </Link>
        <div className="flex-1 overflow-y-auto">{sidebar}</div>
      </aside>

      {/* Mobile Brand Modal Navigation Drawer */}
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-[#0B1F3A]/50 backdrop-blur-[2px]" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-72 flex-col overflow-hidden rounded-r-[28px] bg-brand text-white m3-elevation-4">
            <div className="relative z-10 flex h-16 shrink-0 items-center justify-between bg-white px-4 shadow-xs">
              <div className="flex items-center gap-2">
                <img
                  src="/images/starhoreca-logo.jpeg"
                  alt="Starhoreca"
                  className="h-9 w-auto max-w-[162px] object-contain"
                />
                <span className="rounded-full bg-[#C89B34] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#071529]">
                  Admin
                </span>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close menu"
                className="m3-state-layer flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-brand"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">{sidebar}</div>
          </aside>
        </div>
      )}

      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 bg-m3-surface-lowest/95 px-4 shadow-[0_1px_6px_rgba(11,31,58,0.06)] backdrop-blur-md sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              className="m3-state-layer flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-m3-primary lg:hidden"
              onClick={() => setOpen(true)}
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <Link to="/admin" className="shrink-0 rounded-xl bg-white px-1.5 py-1 lg:hidden">
              <img
                src="/images/starhoreca-logo.jpeg"
                alt="Starhoreca"
                className="h-7 w-auto object-contain"
              />
            </Link>
            {activeBreadcrumb && (
              <div className="hidden items-center gap-1.5 text-xs md:flex">
                <span className="font-medium text-m3-on-surface-variant">{activeBreadcrumb.group}</span>
                <ChevronRight className="h-3.5 w-3.5 text-m3-tertiary" />
                <span className="font-semibold text-m3-primary">{activeBreadcrumb.label}</span>
              </div>
            )}
          </div>

          <div className="flex min-w-0 flex-1 items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setSearching(true)}
              className="m3-state-layer flex h-10 w-full max-w-xs cursor-pointer items-center gap-2.5 rounded-full bg-m3-surface-container px-4 text-sm text-m3-on-surface-variant transition hover:bg-m3-surface-high lg:max-w-sm"
            >
              <Search className="h-4 w-4 shrink-0" />
              <span className="flex-1 truncate text-left">Search orders, customers, products…</span>
              <kbd className="hidden rounded-full bg-m3-surface-lowest px-2 py-0.5 text-[10px] font-semibold text-m3-on-surface-variant sm:inline">Ctrl K</kbd>
            </button>

            <div className="flex shrink-0 items-center gap-2 pl-2 text-sm">
              <div className="hidden items-center gap-2 sm:flex">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#EDE3CA] text-xs font-bold text-[#382B09] shadow-2xs">
                  {(session.user.name?.[0] ?? "A").toUpperCase()}
                </span>
                <span className="text-left">
                  <span className="block font-semibold leading-tight text-m3-on-surface">{session.user.name}</span>
                  {roleLabel && <span className="block text-[11px] leading-tight text-m3-on-surface-variant">{roleLabel}</span>}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setChangingPassword(true)}
                title="Change password"
                aria-label="Change password"
                className="m3-state-layer inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-m3-surface-low text-m3-on-surface shadow-xs transition hover:bg-m3-surface-container hover:text-m3-primary hover:shadow-sm"
              >
                <KeyRound className="h-4 w-4" />
              </button>
              <button
                type="button"
                disabled={loggingOut}
                onClick={async () => {
                  try {
                    await logout("admin").finally(() => {
                      setChangingPassword(false);
                      dispatch(authActions.clearSession("admin"));
                      dispatch(api.util.resetApiState());
                    });
                  } catch {
                    /* session cleared in finally */
                  }
                }}
                className="m3-state-layer inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-m3-surface-low px-3.5 text-xs font-semibold text-m3-on-surface shadow-xs transition hover:shadow-sm disabled:cursor-not-allowed disabled:opacity-50"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Logout</span>
              </button>
            </div>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1400px] p-4 sm:p-6 lg:px-8 lg:py-7">
          <Suspense fallback={<Loading />}>
            {access.isLoading && !access.data ? (
              <Loading />
            ) : access.isError && !access.data ? (
              // without the access list every section would look forbidden: say what went wrong instead
              <div className="mx-auto max-w-md space-y-3">
                <ErrorBox message="Could not load your access rights. Check your connection and try again." />
                <button type="button" onClick={() => void access.refetch()} className="m3-state-layer inline-flex h-9 items-center rounded-full border border-m3-outline px-5 text-sm font-semibold text-m3-primary">
                  Try again
                </button>
              </div>
            ) : access.data && currentArea === "dashboard" && !allowedAreas.has("dashboard") && pages[0] ? (
              <Navigate to={pages[0].to} replace />
            ) : access.data && currentArea && !allowedAreas.has(currentArea) ? (
              <Card title="Section restricted" className="mx-auto max-w-md">
                <p className="text-sm text-m3-on-surface-variant">
                  Your account does not have permission to open this section. Ask an Owner to update your access in Team &amp; access.
                </p>
                {pages[0] && (
                  <Link
                    to={pages[0].to}
                    className="m3-state-layer mt-4 inline-flex h-10 items-center rounded-full bg-m3-primary px-5 text-sm font-semibold text-m3-on-primary"
                  >
                    Go to {pages[0].label}
                  </Link>
                )}
              </Card>
            ) : (
              <div key={pathname} className="panel-fade">
                <Outlet />
              </div>
            )}
          </Suspense>
        </main>
      </div>
      <CommandPalette open={searching} onClose={() => setSearching(false)} pages={pages} />
      <ChangePasswordModal open={changingPassword} onClose={() => setChangingPassword(false)} />
    </div>
  );
}

interface PasswordFieldErrors {
  currentPassword?: string;
  newPassword?: string;
  confirmPassword?: string;
}

function ChangePasswordModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const formId = useId();
  const [changePassword, { isLoading }] = useChangePasswordMutation();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<PasswordFieldErrors>({});
  const [apiError, setApiError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setFieldErrors({});
    setApiError(null);
  }, [open]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setApiError(null);

    const nextErrors: PasswordFieldErrors = {};
    if (!currentPassword) nextErrors.currentPassword = "Enter your current password.";
    if (newPassword.length < 8) nextErrors.newPassword = "New password must be at least 8 characters.";
    if (newPassword !== confirmPassword) nextErrors.confirmPassword = "Passwords do not match.";

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    try {
      await changePassword({ currentPassword, newPassword, role: "admin" }).unwrap();
      toast.success("Password updated");
      onClose();
    } catch (err) {
      setApiError(errorMessage(err, "Unable to update password"));
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Change password"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button type="submit" form={formId} loading={isLoading}>
            Update password
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={submit} noValidate className="space-y-4">
        <p className="text-xs leading-relaxed text-m3-on-surface-variant">
          Update the password for your staff console account. Choose a strong password with at least 8 characters.
        </p>

        {apiError && (
          <div role="alert">
            <ErrorBox message={apiError} />
          </div>
        )}

        <Field label="Current password *" error={fieldErrors.currentPassword}>
          <PasswordInput
            autoFocus
            value={currentPassword}
            onChange={(e) => {
              setCurrentPassword(e.target.value);
              if (fieldErrors.currentPassword) setFieldErrors((prev) => ({ ...prev, currentPassword: undefined }));
              if (apiError) setApiError(null);
            }}
            autoComplete="current-password"
            placeholder="Enter current password"
            disabled={isLoading}
          />
        </Field>

        <Field label="New password *" hint="Minimum 8 characters" error={fieldErrors.newPassword}>
          <PasswordInput
            value={newPassword}
            onChange={(e) => {
              setNewPassword(e.target.value);
              if (fieldErrors.newPassword || fieldErrors.confirmPassword) {
                setFieldErrors((prev) => ({ ...prev, newPassword: undefined, confirmPassword: undefined }));
              }
              if (apiError) setApiError(null);
            }}
            autoComplete="new-password"
            minLength={8}
            placeholder="At least 8 characters"
            disabled={isLoading}
          />
        </Field>

        <Field label="Confirm new password *" error={fieldErrors.confirmPassword}>
          <PasswordInput
            value={confirmPassword}
            onChange={(e) => {
              setConfirmPassword(e.target.value);
              if (fieldErrors.confirmPassword) setFieldErrors((prev) => ({ ...prev, confirmPassword: undefined }));
              if (apiError) setApiError(null);
            }}
            autoComplete="new-password"
            placeholder="Re-enter new password"
            disabled={isLoading}
          />
        </Field>
      </form>
    </Modal>
  );
}
