import { useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  CheckCircle2,
  MapPin,
  Minus,
  Plus,
  ShoppingBag,
  Sparkles,
  Trash2,
  Truck,
  X,
} from "lucide-react";
import { useDeliveryRules, useStore } from "../context/StoreContext";
import type { DietaryType } from "../types/store";

function formatInr(amount: number): string {
  return `₹${amount.toLocaleString("en-IN")}`;
}

function DietaryIndicator({ type }: { type: DietaryType }) {
  if (type === "none") return null;
  if (type === "veg") {
    return (
      <span
        title="Vegetarian"
        aria-label="Vegetarian"
        className="inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[3px] border border-m3-success bg-m3-surface-lowest"
      >
        <span className="h-1.5 w-1.5 rounded-full bg-m3-success" />
      </span>
    );
  }
  if (type === "egg") {
    return (
      <span
        title="Contains Egg"
        aria-label="Contains Egg"
        className="inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[3px] border border-m3-warning bg-m3-surface-lowest"
      >
        <span className="h-1.5 w-1.5 rounded-full bg-m3-warning" />
      </span>
    );
  }
  return (
    <span
      title="Non-Vegetarian"
      aria-label="Non-Vegetarian"
      className="inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[3px] border border-m3-error bg-m3-surface-lowest"
    >
      <span
        aria-hidden="true"
        className="h-0 w-0 border-x-[3.5px] border-b-[6px] border-x-transparent border-b-m3-error"
      />
    </span>
  );
}

export function CartDrawer() {
  const {
    isCartOpen,
    closeCart,
    cartItems,
    cartCount,
    cartSubtotal,
    cartSavings,
    updateQuantity,
    removeFromCart,
    selectedCity,
    openLocationModal,
    user,
  } = useStore();

  const navigate = useNavigate();
  // delivery charges come from the admin Settings, the same rules checkout uses
  const rules = useDeliveryRules();
  const FREE_DELIVERY_THRESHOLD = rules?.freeAbove ?? 0;
  const STANDARD_DELIVERY_FEE = rules?.fee ?? 0;

  useEffect(() => {
    if (!isCartOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeCart();
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isCartOpen, closeCart]);

  if (!isCartOpen) {
    return null;
  }

  // no free-delivery offer when the threshold is 0; no charge at all when the fee is 0
  const hasFreeOffer = FREE_DELIVERY_THRESHOLD > 0 && STANDARD_DELIVERY_FEE > 0;
  const remainingForFreeDelivery = Math.max(0, FREE_DELIVERY_THRESHOLD - cartSubtotal);
  const freeDeliveryUnlocked = STANDARD_DELIVERY_FEE === 0 || (hasFreeOffer && cartSubtotal >= FREE_DELIVERY_THRESHOLD);
  const deliveryFee =
    cartSubtotal === 0 || freeDeliveryUnlocked ? 0 : STANDARD_DELIVERY_FEE;
  const grandTotal = cartSubtotal + deliveryFee;
  const progressPercent = hasFreeOffer
    ? Math.min(100, Math.round((cartSubtotal / FREE_DELIVERY_THRESHOLD) * 100))
    : 100;

  const handleClose = () => closeCart();

  const handlePlaceOrder = () => {
    if (cartItems.length === 0) return;
    closeCart();
    if (!user) {
      navigate("/login?redirect=/checkout");
      return;
    }
    navigate("/checkout");
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cart-drawer-title"
    >
      {/* M3 Scrim */}
      <div
        className="fixed inset-0 bg-[#0B1F3A]/45 backdrop-blur-[2px] transition-opacity"
        onClick={handleClose}
        aria-hidden="true"
      />

      {/* M3 Modal Side Sheet */}
      <aside className="relative z-10 flex h-full w-full max-w-md flex-col bg-m3-surface m3-elevation-4 sm:rounded-l-[28px] sm:overflow-hidden">
        {/* Header */}
        <header className="flex items-start justify-between gap-3 border-b border-m3-outline-variant/50 bg-m3-surface-lowest px-5 py-4 sm:px-6">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <h2
                id="cart-drawer-title"
                className="font-display text-lg font-bold text-m3-on-surface"
              >
                Wholesale PO Cart
              </h2>
              {cartCount > 0 && (
                <span className="inline-flex items-center rounded-full bg-m3-tertiary-container px-2.5 py-0.5 text-xs font-bold text-m3-on-tertiary-container tabular-nums">
                  {cartCount} {cartCount === 1 ? "pack" : "packs"}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                handleClose();
                openLocationModal();
              }}
              className="m3-state-layer inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-m3-outline-variant/75 bg-m3-surface-low px-3 py-1 text-xs font-medium text-m3-on-surface-variant hover:text-m3-on-surface"
            >
              <MapPin className="h-3.5 w-3.5 text-m3-primary" />
              <span>
                {selectedCity ? `Hub: ${selectedCity}` : "Select delivery city"}
              </span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Close wholesale cart drawer"
            className="m3-state-layer flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-m3-on-surface-variant"
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        {/* Body */}
        {cartItems.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center px-6 py-10 text-center">
            <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-3xl bg-m3-secondary-container text-m3-on-secondary-container m3-elevation-1">
              <ShoppingBag className="h-8 w-8" />
            </div>
            <h3 className="font-display text-lg font-bold text-m3-on-surface">
              Your kitchen cart is empty
            </h3>
            <p className="mt-2 max-w-xs text-sm leading-relaxed text-m3-on-surface-variant">
              Stock up on farm-fresh produce, dairy, mozzarella, edible oils,
              and eco packaging at wholesale mandi rates.
            </p>
            {hasFreeOffer && (
              <div className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-m3-success-container px-3.5 py-1.5 text-xs font-semibold text-m3-on-success-container">
                <Truck className="h-3.5 w-3.5" />
                Free delivery on orders {formatInr(FREE_DELIVERY_THRESHOLD)}+
              </div>
            )}
            <Link
              to="/catalogue"
              onClick={handleClose}
              className="m3-state-layer mt-6 inline-flex h-11 items-center justify-center gap-2 rounded-full bg-m3-primary px-6 text-sm font-semibold text-m3-on-primary m3-elevation-2"
            >
              Explore Wholesale Catalogue
            </Link>
          </div>
        ) : (
          <>
            {/* Free delivery threshold & M3 linear progress */}
            <div className="space-y-2.5 border-b border-m3-outline-variant/50 bg-m3-surface-low px-5 py-3.5 sm:px-6">
              {hasFreeOffer && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5 font-medium text-m3-on-surface">
                    <Truck
                      className={`h-3.5 w-3.5 ${
                        freeDeliveryUnlocked ? "text-m3-success" : "text-m3-primary"
                      }`}
                    />
                    {freeDeliveryUnlocked ? (
                      <span className="font-semibold text-m3-success">
                        Free Delivery Unlocked!
                      </span>
                    ) : (
                      <span>
                        Add{" "}
                        <strong className="price-tabular text-m3-primary">
                          {formatInr(remainingForFreeDelivery)}
                        </strong>{" "}
                        for FREE delivery
                      </span>
                    )}
                  </span>
                  <span className="text-[11px] font-semibold text-m3-on-surface-variant tabular-nums">
                    {progressPercent}%
                  </span>
                </div>
                <div
                  className="h-1.5 w-full overflow-hidden rounded-full bg-m3-surface-highest"
                  role="progressbar"
                  aria-valuenow={progressPercent}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="Free delivery threshold progress"
                >
                  <div
                    className={`m3-ease h-full rounded-full transition-all duration-300 ${
                      freeDeliveryUnlocked ? "bg-m3-success" : "bg-m3-primary"
                    }`}
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
              </div>
              )}

              {cartSavings > 0 && (
                <div className="flex items-center justify-between rounded-xl bg-m3-success-container px-3.5 py-2 text-xs text-m3-on-success-container">
                  <span className="flex items-center gap-1.5 font-semibold">
                    <Sparkles className="h-3.5 w-3.5" />
                    Wholesale margin saved vs MRP
                  </span>
                  <span className="price-tabular font-bold">{formatInr(cartSavings)}</span>
                </div>
              )}
            </div>

            {/* Cart items list */}
            <div className="flex-1 divide-y divide-m3-outline-variant/45 overflow-y-auto bg-m3-surface-lowest px-5 sm:px-6">
              {cartItems.map(({ product, quantity }) => {
                const lineTotal = product.wholesalePrice * quantity;
                const lineMrpTotal = product.mrp * quantity;

                return (
                  <div key={product.id} className="py-4">
                    <div className="flex gap-3">
                      <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-m3-outline-variant/50 bg-m3-surface-low">
                        <img
                          src={product.image}
                          alt={product.imageAlt}
                          className={`h-full w-full ${
                            product.imageMode === "cutout"
                              ? "object-contain p-1.5"
                              : "object-cover"
                          }`}
                        />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <DietaryIndicator type={product.dietaryType} />
                            <span className="text-[11px] font-semibold uppercase tracking-wide text-m3-on-surface-variant">
                              {product.brand}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeFromCart(product.id)}
                            aria-label={`Remove ${product.name} from cart`}
                            className="m3-state-layer flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-m3-on-surface-variant hover:text-m3-error"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <h4 className="mt-0.5 line-clamp-2 text-sm font-semibold leading-snug text-m3-on-surface">
                          {product.name}
                        </h4>

                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-m3-on-surface-variant">
                          <span>{product.packSize}</span>
                          {product.shelfLife && (
                            <>
                              <span>•</span>
                              <span>{product.shelfLife}</span>
                            </>
                          )}
                        </div>

                        <div className="mt-3 flex items-center justify-between gap-3">
                          <div className="inline-flex h-8 items-center overflow-hidden rounded-full bg-m3-secondary-container text-m3-on-secondary-container">
                            <button
                              type="button"
                              onClick={() => updateQuantity(product.id, quantity - 1)}
                              aria-label={`Decrease quantity of ${product.name}`}
                              className="flex h-8 w-8 cursor-pointer items-center justify-center transition hover:bg-black/10"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span className="min-w-[2rem] px-1 text-center text-xs font-bold tabular-nums">
                              {quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateQuantity(product.id, quantity + 1)}
                              aria-label={`Increase quantity of ${product.name}`}
                              className="flex h-8 w-8 cursor-pointer items-center justify-center transition hover:bg-black/10"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>

                          <div className="text-right">
                            <p className="price-tabular text-sm font-bold text-m3-on-surface">
                              {formatInr(lineTotal)}
                            </p>
                            {lineMrpTotal > lineTotal && (
                              <p className="price-tabular text-[11px] text-m3-on-surface-variant line-through">
                                {formatInr(lineMrpTotal)}
                              </p>
                            )}
                          </div>
                        </div>

                        {product.bestRateNote && (
                          <p className="mt-1.5 text-[11px] font-medium text-m3-success">
                            {product.bestRateNote}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Footer totals & M3 Filled Pill CTA */}
            <footer className="space-y-3 border-t border-m3-outline-variant/55 bg-m3-surface-low px-5 py-4 sm:px-6">
              <div className="space-y-1.5 text-xs">
                <div className="flex items-center justify-between text-m3-on-surface-variant">
                  <span>Wholesale Subtotal ({cartCount} packs)</span>
                  <span className="price-tabular font-semibold text-m3-on-surface">
                    {formatInr(cartSubtotal)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-m3-on-surface-variant">
                  <span>Delivery</span>
                  <span
                    className={`price-tabular font-semibold ${
                      freeDeliveryUnlocked ? "text-m3-success" : "text-m3-on-surface"
                    }`}
                  >
                    {!rules ? "—" : freeDeliveryUnlocked ? "FREE" : formatInr(STANDARD_DELIVERY_FEE)}
                  </span>
                </div>
                <div className="flex items-center justify-between border-t border-m3-outline-variant/50 pt-2.5 text-sm font-bold text-m3-on-surface">
                  <span>Estimated total (final at checkout)</span>
                  <span className="price-tabular text-base text-m3-primary">
                    {formatInr(grandTotal)}
                  </span>
                </div>
              </div>

              {!user && (
                <div className="flex items-center justify-between rounded-2xl bg-m3-surface-lowest px-3.5 py-2 text-[11px] text-m3-on-surface-variant">
                  <span>Want Net-15 credit billing?</span>
                  <Link
                    to="/login?redirect=/checkout"
                    onClick={handleClose}
                    className="font-semibold text-m3-primary hover:underline"
                  >
                    Partner Sign In
                  </Link>
                </div>
              )}

              <button
                type="button"
                onClick={handlePlaceOrder}
                className="m3-state-layer flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-m3-primary px-5 text-sm font-bold text-m3-on-primary m3-elevation-2"
              >
                <CheckCircle2 className="h-4 w-4" />
                {user ? "Proceed to Checkout" : "Sign in to Checkout"} •{" "}
                {formatInr(grandTotal)}
              </button>
            </footer>
          </>
        )}
      </aside>
    </div>
  );
}
