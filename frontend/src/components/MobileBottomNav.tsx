import { ClipboardList, Home, LayoutGrid, ShoppingCart, User } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { useStore } from "../context/StoreContext";

const itemBase =
  "group relative flex flex-1 flex-col items-center justify-center gap-1 py-2 text-[12px] font-medium tracking-[0.02em] transition-colors";

function NavIconPill({
  active,
  children,
}: {
  active: boolean;
  children: React.ReactNode;
}) {
  return (
    <span
      className={`m3-ease relative flex h-8 w-16 items-center justify-center rounded-full transition-all duration-200 ${
        active
          ? "bg-m3-secondary-container text-m3-on-secondary-container"
          : "text-m3-on-surface-variant group-hover:bg-m3-on-surface/8"
      }`}
    >
      {children}
    </span>
  );
}

/**
 * Material Design 3 Navigation Bar for mobile app-like quick access
 * featuring the 64x32dp tonal active indicator pill.
 */
export function MobileBottomNav() {
  const { pathname } = useLocation();
  const { cartCount, openCart, user } = useStore();

  const isHome = pathname === "/";
  const isCatalogue = pathname.startsWith("/catalogue");
  const isOrders = pathname.startsWith("/account/orders");
  const isAccount = pathname.startsWith("/account") && !isOrders;

  return (
    <nav
      aria-label="Mobile quick navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-m3-outline-variant/55 bg-m3-surface-container/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md m3-elevation-2 md:hidden"
    >
      <div className="mx-auto flex h-[72px] max-w-md items-stretch justify-around px-2">
        <Link
          to="/"
          aria-current={isHome ? "page" : undefined}
          className={`${itemBase} ${
            isHome ? "font-semibold text-m3-on-surface" : "text-m3-on-surface-variant"
          }`}
        >
          <NavIconPill active={isHome}>
            <Home className="h-5 w-5" aria-hidden="true" />
          </NavIconPill>
          <span>Home</span>
        </Link>

        <Link
          to="/catalogue"
          aria-current={isCatalogue ? "page" : undefined}
          className={`${itemBase} ${
            isCatalogue
              ? "font-semibold text-m3-on-surface"
              : "text-m3-on-surface-variant"
          }`}
        >
          <NavIconPill active={isCatalogue}>
            <LayoutGrid className="h-5 w-5" aria-hidden="true" />
          </NavIconPill>
          <span>Categories</span>
        </Link>

        <button
          type="button"
          onClick={openCart}
          aria-label={`Open cart (${cartCount} ${cartCount === 1 ? "item" : "items"})`}
          className={`${itemBase} cursor-pointer text-m3-on-surface-variant`}
        >
          <NavIconPill active={false}>
            <span className="relative flex items-center justify-center">
              <ShoppingCart className="h-5 w-5" aria-hidden="true" />
              {cartCount > 0 && (
                <span className="absolute -right-3 -top-2 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-m3-error px-1 text-[10px] font-bold leading-none text-m3-on-error tabular-nums ring-2 ring-m3-surface-container">
                  {cartCount > 99 ? "99+" : cartCount}
                </span>
              )}
            </span>
          </NavIconPill>
          <span>Cart</span>
        </button>

        {user ? (
          <Link
            to="/account/orders"
            aria-current={isOrders ? "page" : undefined}
            className={`${itemBase} ${
              isOrders
                ? "font-semibold text-m3-on-surface"
                : "text-m3-on-surface-variant"
            }`}
          >
            <NavIconPill active={isOrders}>
              <ClipboardList className="h-5 w-5" aria-hidden="true" />
            </NavIconPill>
            <span>Orders</span>
          </Link>
        ) : (
          <Link
            to="/login?redirect=/account/orders"
            className={`${itemBase} text-m3-on-surface-variant`}
          >
            <NavIconPill active={false}>
              <ClipboardList className="h-5 w-5" aria-hidden="true" />
            </NavIconPill>
            <span>Orders</span>
          </Link>
        )}

        {user ? (
          <Link
            to="/account"
            aria-current={isAccount ? "page" : undefined}
            className={`${itemBase} ${
              isAccount
                ? "font-semibold text-m3-on-surface"
                : "text-m3-on-surface-variant"
            }`}
          >
            <NavIconPill active={isAccount}>
              <User className="h-5 w-5" aria-hidden="true" />
            </NavIconPill>
            <span>Account</span>
          </Link>
        ) : (
          <Link
            to="/login"
            className={`${itemBase} text-m3-on-surface-variant`}
          >
            <NavIconPill active={false}>
              <User className="h-5 w-5" aria-hidden="true" />
            </NavIconPill>
            <span>Login</span>
          </Link>
        )}
      </div>
    </nav>
  );
}
