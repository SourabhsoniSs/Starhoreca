import { useMemo } from "react";
import { Link } from "react-router-dom";
import { useAutoSlideScroll } from "../hooks/useAutoSlideScroll";
import { useCatalog } from "../hooks/useCatalog";
import type { Product, ShelfSection } from "../types/store";
import { ProductCard } from "./ProductCard";

interface ProductShelfProps {
  shelf: ShelfSection;
}

export function ProductShelf({ shelf }: ProductShelfProps) {
  const { products: PRODUCTS, categories: CATEGORIES } = useCatalog();

  const category = useMemo(
    () =>
      shelf.categoryId
        ? CATEGORIES.find((cat) => cat.id === shelf.categoryId || cat.slug === shelf.categoryId)
        : undefined,
    [shelf.categoryId, CATEGORIES]
  );

  const shelfProducts = useMemo(() => {
    const productMap = new Map<string, Product>();
    for (const item of PRODUCTS) {
      productMap.set(item.id, item);
      if (item._id) productMap.set(item._id, item);
    }

    const ordered: Product[] = [];
    const seen = new Set<string>();

    for (const id of shelf.productIds) {
      const match = productMap.get(id);
      if (match && !seen.has(match.id)) {
        ordered.push(match);
        seen.add(match.id);
      }
    }

    if (shelf.includeCategoryProducts !== false && shelf.categoryId) {
      for (const item of PRODUCTS) {
        if (item.categoryId === shelf.categoryId && !seen.has(item.id)) {
          ordered.push(item);
          seen.add(item.id);
        }
      }
    }

    return ordered;
  }, [shelf.productIds, shelf.categoryId, shelf.includeCategoryProducts, PRODUCTS]);

  const { scrollRef, pauseHandlers } = useAutoSlideScroll(shelfProducts.length, 2800);

  if (shelfProducts.length === 0) {
    return null;
  }

  const seeMoreTo = shelf.categoryId
    ? `/catalogue?category=${encodeURIComponent(shelf.categoryId)}`
    : "/catalogue";

  return (
    <section
      className="py-3.5 sm:py-5"
      aria-labelledby={`shelf-heading-${shelf.id}`}
      {...pauseHandlers}
    >
      <div className="mx-auto max-w-7xl px-3 sm:px-6 lg:px-8">
        {/* Single-line M3 Shelf Header Row: Thumbnail + Title + Tonal See More Pill */}
        <div className="mb-3 flex items-center justify-between gap-3 sm:mb-4">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            {category?.image && (
              <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-m3-outline-variant/65 bg-m3-surface-lowest m3-elevation-1 sm:h-10 sm:w-10">
                <img
                  src={category.image}
                  alt={category.name}
                  className={`h-full w-full ${
                    category.image.endsWith(".png") ? "object-contain p-1" : "object-cover"
                  }`}
                />
              </div>
            )}

            <div className="min-w-0">
              <h2
                id={`shelf-heading-${shelf.id}`}
                className="truncate font-display text-base font-bold tracking-tight text-m3-on-surface sm:text-xl"
              >
                {shelf.title}
              </h2>
              {shelf.subtitle && (
                <p className="mt-0.5 hidden line-clamp-1 text-xs text-m3-on-surface-variant sm:block sm:text-sm">
                  {shelf.subtitle}
                </p>
              )}
            </div>
          </div>

          <Link
            to={seeMoreTo}
            className="m3-state-layer inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-full border border-m3-outline/75 bg-m3-surface-lowest px-3.5 text-xs font-semibold text-m3-primary transition-colors hover:bg-m3-secondary-container"
          >
            See more
          </Link>
        </div>

        {/* Arrow-free Auto-Sliding Compact Cards */}
        <div
          ref={scrollRef}
          className="no-scrollbar flex snap-x snap-mandatory gap-2.5 overflow-x-auto scroll-smooth pb-1.5 sm:gap-3.5"
        >
          {shelfProducts.map((product) => (
            <div
              key={product.id}
              className="w-[152px] shrink-0 snap-start sm:w-[172px] md:w-[180px] lg:w-[190px]"
            >
              <ProductCard product={product} compact />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
