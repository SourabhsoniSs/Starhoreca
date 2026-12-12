import { lazy, Suspense, useEffect, type ReactNode } from "react";
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { ArrowRight, Home, ShoppingBag } from "lucide-react";
import { Toaster } from "sonner";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { StoreProvider } from "./context/StoreContext";
import { useAppSelector } from "./store";
import { Loading } from "./ui/kit";

// Code-split: every page, and the storefront chrome itself, loads only when visited, so the
// admin panel does not download the shop and the shop does not download the admin panel.
const StorefrontLayout = lazy(() => import("./components/StorefrontLayout").then((m) => ({ default: m.StorefrontLayout })));
const HomePage = lazy(() => import("./pages/HomePage").then((m) => ({ default: m.HomePage })));
const CataloguePage = lazy(() => import("./pages/CataloguePage").then((m) => ({ default: m.CataloguePage })));
const QualityPage = lazy(() => import("./pages/QualityPage").then((m) => ({ default: m.QualityPage })));
const SustainabilityPage = lazy(() => import("./pages/SustainabilityPage").then((m) => ({ default: m.SustainabilityPage })));
const BlogsPage = lazy(() => import("./pages/BlogsPage").then((m) => ({ default: m.BlogsPage })));
const StatusPage = lazy(() => import("./pages/StatusPage").then((m) => ({ default: m.StatusPage })));
const CustomerLoginPage = lazy(() => import("./pages/CustomerAuthPages").then((m) => ({ default: m.CustomerLoginPage })));
const CustomerRegisterPage = lazy(() => import("./pages/CustomerAuthPages").then((m) => ({ default: m.CustomerRegisterPage })));
const PanelLogin = lazy(() => import("./pages/PanelLogin").then((m) => ({ default: m.PanelLogin })));
const CheckoutPage = lazy(() => import("./pages/CheckoutPage").then((m) => ({ default: m.CheckoutPage })));
const account = () => import("./pages/account/AccountPages");
const AccountLayout = lazy(() => account().then((m) => ({ default: m.AccountLayout })));
const AccountOverview = lazy(() => account().then((m) => ({ default: m.AccountOverview })));
const AccountOrders = lazy(() => account().then((m) => ({ default: m.AccountOrders })));
const AccountOrderDetail = lazy(() => account().then((m) => ({ default: m.AccountOrderDetail })));
const AccountPayments = lazy(() => account().then((m) => ({ default: m.AccountPayments })));
const AccountSupport = lazy(() => account().then((m) => ({ default: m.AccountSupport })));
const AccountProfile = lazy(() => account().then((m) => ({ default: m.AccountProfile })));

const AdminLayout = lazy(() => import("./pages/admin/AdminLayout").then((m) => ({ default: m.AdminLayout })));
const Dashboard = lazy(() => import("./pages/admin/Dashboard"));
const Products = lazy(() => import("./pages/admin/Products"));
const Categories = lazy(() => import("./pages/admin/Categories"));
const Sections = lazy(() => import("./pages/admin/Sections"));
const Inventory = lazy(() => import("./pages/admin/Inventory"));
const Pricing = lazy(() => import("./pages/admin/Pricing"));
const Customers = lazy(() => import("./pages/admin/Customers"));
const DeliveryTeam = lazy(() => import("./pages/admin/DeliveryTeam"));
const orders = () => import("./pages/admin/Orders");
const OrdersList = lazy(() => orders().then((m) => ({ default: m.OrdersList })));
const OrderDetail = lazy(() => orders().then((m) => ({ default: m.OrderDetail })));
const Invoices = lazy(() => orders().then((m) => ({ default: m.Invoices })));
const Finance = lazy(() => import("./pages/admin/Finance"));
const Support = lazy(() => import("./pages/admin/Support"));
const Reports = lazy(() => import("./pages/admin/Reports"));
const Content = lazy(() => import("./pages/admin/Content"));
const HeroBannersPage = lazy(() => import("./pages/admin/Content").then((m) => ({ default: m.HeroBannersPage })));
const PartnerTestimonialsPage = lazy(() => import("./pages/admin/Content").then((m) => ({ default: m.PartnerTestimonialsPage })));
const FaqsPage = lazy(() => import("./pages/admin/Content").then((m) => ({ default: m.FaqsPage })));
const Settings = lazy(() => import("./pages/admin/Settings"));
const Purchases = lazy(() => import("./pages/admin/Purchases"));
const StandingOrders = lazy(() => import("./pages/admin/StandingOrders"));
const Team = lazy(() => import("./pages/admin/Team"));
const AuditLog = lazy(() => import("./pages/admin/Team").then((m) => ({ default: m.AuditLog })));

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function NotFoundView() {
  return (
    <div className="bg-m3-surface py-16 sm:py-24">
      <div className="mx-auto max-w-xl px-4 text-center sm:px-6">
        <div className="rounded-[28px] border border-m3-outline-variant/65 bg-m3-surface-lowest p-8 m3-elevation-2 sm:p-10">
          <span className="inline-flex items-center rounded-full bg-m3-error-container px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-m3-on-error-container">
            Error 404
          </span>
          <h1 className="mt-4 font-display text-2xl font-extrabold text-m3-on-surface sm:text-3xl">
            We couldn&apos;t find that aisle
          </h1>
          <p className="mt-2 text-sm text-m3-on-surface-variant">
            The page or wholesale link you requested doesn&apos;t exist. Jump
            back to our storefront or browse 5,000+ HoReCa ingredients.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Link
              to="/"
              className="m3-state-layer inline-flex h-10 items-center gap-2 rounded-full bg-m3-primary px-6 text-sm font-semibold text-m3-on-primary shadow-xs"
            >
              <Home className="h-4 w-4" />
              Back to Home
            </Link>
            <Link
              to="/catalogue"
              className="m3-state-layer inline-flex h-10 items-center gap-2 rounded-full border border-m3-outline bg-transparent px-6 text-sm font-semibold text-m3-primary"
            >
              <ShoppingBag className="h-4 w-4" />
              Browse Catalogue
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

function AdminLoginRoute() {
  const session = useAppSelector((s) => s.auth.admin);
  if (session) return <Navigate to="/admin" replace />;
  return <PanelLogin role="admin" title="Admin panel" />;
}

/** Page crashes show a recovery screen instead of blanking the app; navigating away clears it. */
function RouteErrorBoundary({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  return <ErrorBoundary resetKey={pathname}>{children}</ErrorBoundary>;
}

export function App() {
  return (
    <StoreProvider>
      <BrowserRouter>
        <ScrollToTop />
        <Toaster position="top-right" richColors closeButton />
        <RouteErrorBoundary>
        <Suspense fallback={<Loading />}>
          <Routes>
            <Route element={<StorefrontLayout />}>
              <Route path="/" element={<HomePage />} />
              <Route path="/catalogue" element={<CataloguePage />} />
              <Route path="/quality" element={<QualityPage />} />
              <Route path="/sustainability" element={<SustainabilityPage />} />
              <Route path="/blogs" element={<BlogsPage />} />
              <Route path="/status" element={<StatusPage />} />
              <Route path="/checkout" element={<CheckoutPage />} />
              <Route path="/account" element={<AccountLayout />}>
                <Route index element={<AccountOverview />} />
                <Route path="orders" element={<AccountOrders />} />
                <Route path="orders/:id" element={<AccountOrderDetail />} />
                <Route path="payments" element={<AccountPayments />} />
                <Route path="support" element={<AccountSupport />} />
                <Route path="profile" element={<AccountProfile />} />
              </Route>
              <Route path="*" element={<NotFoundView />} />
            </Route>

            <Route path="/login" element={<CustomerLoginPage />} />
            <Route path="/register" element={<CustomerRegisterPage />} />
            <Route path="/signup" element={<Navigate to="/register" replace />} />
            <Route path="/admin/login" element={<AdminLoginRoute />} />

            <Route path="/admin" element={<AdminLayout />}>
              <Route index element={<Dashboard />} />
              <Route path="orders" element={<OrdersList />} />
              <Route path="orders/:id" element={<OrderDetail />} />
              <Route path="products" element={<Products />} />
              <Route path="categories" element={<Categories />} />
              <Route path="sections" element={<Sections />} />
              <Route path="inventory" element={<Inventory />} />
              <Route path="pricing" element={<Pricing />} />
              <Route path="customers" element={<Customers />} />
              <Route path="delivery" element={<DeliveryTeam />} />
              <Route path="invoices" element={<Invoices />} />
              <Route path="payments" element={<Finance />} />
              <Route path="support" element={<Support />} />
              <Route path="reports" element={<Reports />} />
              <Route path="banners" element={<HeroBannersPage />} />
              <Route path="testimonials" element={<PartnerTestimonialsPage />} />
              <Route path="faqs" element={<FaqsPage />} />
              <Route path="content" element={<Content />} />
              <Route path="settings" element={<Settings />} />
              <Route path="purchases" element={<Purchases />} />
              <Route path="standing-orders" element={<StandingOrders />} />
              <Route path="team" element={<Team />} />
              <Route path="audit" element={<AuditLog />} />
              <Route path="*" element={<NotFoundView />} />
            </Route>
          </Routes>
        </Suspense>
        </RouteErrorBoundary>
      </BrowserRouter>
    </StoreProvider>
  );
}

export default App;
