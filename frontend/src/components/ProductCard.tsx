import { Minus, Plus, Star } from "lucide-react";
import { memo } from "react";
import { useCartLine } from "../context/StoreContext";
import type { DietaryType, Product } from "../types/store";
import { ProductVisual } from "./ProductVisual";

interface ProductCardProps {
  product: Product;
  compact?: boolean;
}

function DietaryMarker({ type }: { type: DietaryType }) {
  if (type === "none") {
    return null;
  }

  if (type === "veg") {
    return (
      <span
        className="inline-flex h-4 w-4 items-center justify-center rounded-[4px] border-[1.5px] border-m3-success bg-m3-surface-lowest shadow-2xs"
        title="Vegetarian"
        aria-label="Vegetarian"
      >
        <span className="h-2 w-2 rounded-full bg-m3-success" />
      </span>
    );
  }

  if (type === "non-veg") {
    return (
      <span
        className="inline-flex h-4 w-4 items-center justify-center rounded-[4px] border-[1.5px] border-m3-error bg-m3-surface-lowest shadow-2xs"
        title="Non-Vegetarian"
        aria-label="Non-Vegetarian"
      >
        <svg viewBox="0 0 10 10" className="h-2.5 w-2.5 fill-m3-error" aria-hidden="true">
          <polygon points="5,1.5 9,8.5 1,8.5" />
        </svg>
      </span>
    );
  }

  return (
    <span
      className="inline-flex h-4 w-4 items-center justify-center rounded-[4px] border-[1.5px] border-m3-warning bg-m3-surface-lowest shadow-2xs"
      title="Contains Egg"
      aria-label="Contains Egg"
    >
      <span className="h-2 w-2 rounded-full bg-m3-warning" />
    </span>
  );
}

/** Memoised and subscribed to its own cart line only: re-renders when this product or its quantity changes. */
export const ProductCard = memo(function ProductCard({ product, compact = false }: ProductCardProps) {
  const { quantity, add, setQuantity } = useCartLine(product.id);
  const hasMrpDiscount = product.mrp > product.wholesalePrice;

  return (
    <article
      className={`m3-ease group flex h-full flex-col border border-m3-outline-variant/65 bg-m3-surface-lowest m3-elevation-1 transition-all duration-200 hover:border-m3-primary/35 hover:m3-elevation-2 ${
        compact ? "rounded-2xl p-2" : "rounded-[20px] p-2.5"
      }`}
    >
      {/* Visual Box */}
      <div
        className={`relative aspect-square w-full overflow-hidden border border-m3-outline-variant/35 bg-m3-surface-low ${
          compact ? "rounded-xl" : "rounded-2xl"
        }`}
      >
        <ProductVisual product={product} />

        {/* Bottom-left dietary symbol */}
        <div
          className={`pointer-events-none absolute z-10 ${
            compact ? "bottom-1.5 left-1.5" : "bottom-2 left-2"
          }`}
        >
          <DietaryMarker type={product.dietaryType} />
        </div>

        {/* Bottom-right M3 Pill ADD button / quantity stepper */}
        <div
          className={`absolute z-10 ${
            compact ? "bottom-1.5 right-1.5" : "bottom-2 right-2"
          }`}
        >
          {!product.inStock ? (
            <span
              className={`inline-flex items-center rounded-full border border-m3-outline-variant bg-m3-surface-lowest/95 font-semibold text-m3-on-surface-variant ${
                compact ? "h-7 px-2.5 text-[10px]" : "h-8 px-3 text-[11px]"
              }`}
            >
              Out of stock
            </span>
          ) : quantity === 0 ? (
            <button
              type="button"
              onClick={() => add(product, product.minOrderQty || 1)}
              aria-label={`Add ${product.name} to cart`}
              className={`m3-state-layer inline-flex cursor-pointer items-center justify-center rounded-full border border-m3-primary/30 bg-m3-surface-lowest/95 font-bold uppercase tracking-wide text-m3-primary m3-elevation-1 transition-colors hover:bg-m3-primary hover:text-m3-on-primary active:scale-[0.97] ${
                compact ? "h-7 px-3 text-[11px]" : "h-8 px-4 text-xs"
              }`}
            >
              ADD
            </button>
          ) : (
            <div
              className={`inline-flex items-center overflow-hidden rounded-full bg-m3-primary text-m3-on-primary m3-elevation-2 ${
                compact ? "h-7" : "h-8"
              }`}
              role="group"
              aria-label={`Quantity controls for ${product.name}`}
            >
              <button
                type="button"
                onClick={() => setQuantity(quantity - 1)}
                aria-label={`Decrease quantity of ${product.name}`}
                className={`flex h-full cursor-pointer items-center justify-center transition-colors hover:bg-white/10 ${
                  compact ? "w-6" : "w-7"
                }`}
              >
                <Minus className="h-3 w-3 stroke-[2.5]" />
              </button>
              <span
                className={`px-1 text-center font-bold tabular-nums text-m3-tertiary-container ${
                  compact ? "min-w-[1.25rem] text-[11px]" : "min-w-[1.5rem] text-xs"
                }`}
                aria-live="polite"
              >
                {quantity}
              </span>
              <button
                type="button"
                onClick={() => setQuantity(quantity + 1)}
                aria-label={`Increase quantity of ${product.name}`}
                className={`flex h-full cursor-pointer items-center justify-center transition-colors hover:bg-white/10 ${
                  compact ? "w-6" : "w-7"
                }`}
              >
                <Plus className="h-3 w-3 stroke-[2.5]" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Card Body */}
      <div
        className={`flex flex-1 flex-col ${
          compact ? "px-1 pt-2 pb-0.5" : "px-1.5 pt-2.5 pb-1"
        }`}
      >
        <h3
          className={`line-clamp-2 font-medium leading-snug text-m3-on-surface transition-colors group-hover:text-m3-primary ${
            compact ? "min-h-[2rem] text-xs" : "min-h-[2.5rem] text-sm"
          }`}
        >
          {product.name}
        </h3>

        {/* Pack size + M3 tonal rating chip */}
        <div
          className={`flex items-center justify-between gap-1.5 ${
            compact ? "mt-1" : "mt-1.5"
          }`}
        >
          <span
            className={`truncate text-m3-on-surface-variant ${
              compact ? "text-[11px]" : "text-xs"
            }`}
          >
            {product.packSize}
          </span>
          <span
            className={`inline-flex shrink-0 items-center gap-0.5 rounded-lg bg-m3-success-container px-1.5 py-0.5 font-semibold tabular-nums text-m3-on-success-container ${
              compact ? "text-[10px]" : "text-[11px]"
            }`}
          >
            <Star className="h-2.5 w-2.5 fill-current" />
            <span>{product.rating.toFixed(1)}</span>
            {!compact && (
              <span className="font-normal opacity-80">({product.reviewCount})</span>
            )}
          </span>
        </div>

        {/* Wholesale price + MRP strikethrough + unit label */}
        <div className={`mt-auto ${compact ? "pt-1.5" : "pt-2.5"}`}>
          <div className="flex flex-wrap items-baseline gap-1">
            <span
              className={`price-tabular font-bold text-m3-on-surface ${
                compact ? "text-sm" : "text-base"
              }`}
            >
              ₹{product.wholesalePrice.toLocaleString("en-IN")}
            </span>
            {hasMrpDiscount && (
              <span
                className={`price-tabular text-m3-on-surface-variant line-through ${
                  compact ? "text-[11px]" : "text-xs"
                }`}
              >
                ₹{product.mrp.toLocaleString("en-IN")}
              </span>
            )}
            <span
              className={`font-medium text-m3-on-surface-variant ${
                compact ? "text-[10px]" : "text-[11px]"
              }`}
            >
              / {product.unitLabel}
            </span>
          </div>

          {product.bestRateNote && (
            <p
              className={`line-clamp-1 font-semibold leading-tight text-m3-success ${
                compact ? "mt-0.5 text-[10px]" : "mt-1 text-[11px]"
              }`}
            >
              {product.bestRateNote}
            </p>
          )}
        </div>
      </div>
    </article>
  );
});
