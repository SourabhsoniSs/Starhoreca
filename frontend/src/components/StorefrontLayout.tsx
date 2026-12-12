import { Suspense } from "react";
import { Outlet } from "react-router-dom";
import { CartPriceSync } from "../context/StoreContext";
import { Loading } from "../ui/kit";
import { AuthModal } from "./AuthModal";
import { CartDrawer } from "./CartDrawer";
import { Footer } from "./Footer";
import { LocationModal } from "./LocationModal";
import { MobileBottomNav } from "./MobileBottomNav";
import { Navbar } from "./Navbar";

/**
 * Storefront chrome: M3 top bar, footer, mobile navigation bar, cart, modals.
 * In its own file and loaded lazily, so the admin panel never downloads it.
 */
export function StorefrontLayout() {
  return (
    <div className="flex min-h-screen flex-col bg-m3-surface pb-[72px] text-m3-on-surface md:pb-0">
      <CartPriceSync />
      <Navbar />
      <main className="flex-1">
        <Suspense fallback={<Loading />}>
          <Outlet />
        </Suspense>
      </main>
      <Footer />
      <MobileBottomNav />
      <CartDrawer />
      <LocationModal />
      <AuthModal />
    </div>
  );
}