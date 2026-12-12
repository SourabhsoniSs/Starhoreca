import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Check,
  MapPin,
  PackageCheck,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Truck,
  X,
} from "lucide-react";
import { ProductCard } from "../components/ProductCard";
import { useDeliveryRules, useStore } from "../context/StoreContext";
import { useCatalog } from "../hooks/useCatalog";
import { useDebounced } from "../hooks/useDebounced";
import { inr } from "../lib/format";
import { ErrorBox, Loading } from "../ui/kit";
import type { Category, Product } from "../types/store";

type DietaryFilter = "all" | "veg" | "non-veg";
type SortOption = "relevance" | "price-asc" | "price-desc" | "rating-desc";

/** Category ids from the API are their slugs, so the URL value is used as is (lower-cased). */
function normalizeCategoryParam(raw: string | null): string {
  const normalized = raw?.trim().toLowerCase() ?? "";
  return !normalized || normalized === "all" ? "all" : normalized;
}

/** Everything a product can be found by, lower-cased; built once per catalog load, not per keystroke. */
function searchTextOf(product: Product): string {
  return [product.name, product.brand, product.categoryName, product.sku, product.packSize, product.origin, ...product.tags]
    .join(" ")
    .toLowerCase();
}

/** Products shown at first and added by each "Show more": drawing thousands of cards at once is slow on phones. */
const PAGE_SIZE = 48;

export function CataloguePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { searchQuery, setSearchQuery, selectedCity, openLocationModal } = useStore();
  const { products: PRODUCTS, categories: CATEGORIES, isLoading, isError, refetch } = useCatalog();
  const delivery = useDeliveryRules();

  const initialCategory = normalizeCategoryParam(searchParams.get("category"));
  const urlQ = searchParams.get("q");

  const [selectedCategory, setSelectedCategory] = useState<string>(initialCategory);
  const [dietaryFilter, setDietaryFilter] = useState<DietaryFilter>("all");
  const [sortBy, setSortBy] = useState<SortOption>("relevance");

  const prevUrlQRef = useRef<string | null>(urlQ);
  // filter only once typing pauses; the box itself still updates on every key
  const settledQuery = useDebounced(searchQuery, 200);
  const searchText = useMemo(() => new Map(PRODUCTS.map((p) => [p.id, searchTextOf(p)])), [PRODUCTS]);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  useEffect(() => {
    const incomingQ = searchParams.get("q");
    if (incomingQ !== null && incomingQ !== prevUrlQRef.current) {
      setSearchQuery(incomingQ);
      prevUrlQRef.current = incomingQ;
    } else if (incomingQ === null && prevUrlQRef.current !== null) {
      setSearchQuery("");
      prevUrlQRef.current = null;
    }
  }, [searchParams, setSearchQuery]);

  useEffect(() => {
    if (urlQ !== null) setSearchQuery(urlQ);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    setSelectedCategory(normalizeCategoryParam(searchParams.get("category")));
  }, [searchParams]);

  const categoryProductCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const product of PRODUCTS) {
      counts[product.categoryId] = (counts[product.categoryId] || 0) + 1;
    }
    return counts;
  }, [PRODUCTS]);

  const activeCategoryObj: Category | null = useMemo(() => {
    if (selectedCategory === "all") return null;
    return CATEGORIES.find((c) => c.id === selectedCategory) ?? null;
  }, [selectedCategory, CATEGORIES]);

  const updateUrlParams = (updates: { category?: string; q?: string }) => {
    const nextParams = new URLSearchParams(searchParams);

    if (updates.category !== undefined) {
      if (updates.category === "all") nextParams.delete("category");
      else nextParams.set("category", updates.category);
    }

    if (updates.q !== undefined) {
      const trimmed = updates.q.trim();
      if (!trimmed) nextParams.delete("q");
      else nextParams.set("q", updates.q);
    }

    setSearchParams(nextParams, { replace: true });
  };

  const handleCategorySelect = (categoryId: string) => {
    setSelectedCategory(categoryId);
    updateUrlParams({ category: categoryId });
  };

  const handleSearchInputChange = (value: string) => {
    prevUrlQRef.current = value.trim() ? value : null;
    setSearchQuery(value);
    updateUrlParams({ q: value });
  };

  const handleResetFilters = () => {
    prevUrlQRef.current = null;
    setSelectedCategory("all");
    setDietaryFilter("all");
    setSortBy("relevance");
    setSearchQuery("");
    setSearchParams(new URLSearchParams(), { replace: true });
  };

  const filteredProducts = useMemo(() => {
    const tokens = settledQuery.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const filtered = PRODUCTS.filter((product) => {
      if (selectedCategory !== "all" && product.categoryId !== selectedCategory) {
        return false;
      }
      if (dietaryFilter === "veg" && product.dietaryType !== "veg") {
        return false;
      }
      if (
        dietaryFilter === "non-veg" &&
        product.dietaryType !== "non-veg" &&
        product.dietaryType !== "egg"
      ) {
        return false;
      }
      if (tokens.length && !tokens.every((t) => (searchText.get(product.id) ?? "").includes(t))) {
        return false;
      }
      return true;
    });

    const sorted = [...filtered];
    if (sortBy === "price-asc") {
      sorted.sort((a, b) => a.wholesalePrice - b.wholesalePrice);
    } else if (sortBy === "price-desc") {
      sorted.sort((a, b) => b.wholesalePrice - a.wholesalePrice);
    } else if (sortBy === "rating-desc") {
      sorted.sort((a, b) =>
        b.rating !== a.rating ? b.rating - a.rating : b.reviewCount - a.reviewCount
      );
    } else if (settledQuery.trim()) {
      const qLower = settledQuery.trim().toLowerCase();
      sorted.sort((a, b) => {
        const aExact = a.name.toLowerCase().includes(qLower) ? 1 : 0;
        const bExact = b.name.toLowerCase().includes(qLower) ? 1 : 0;
        return bExact - aExact;
      });
    }

    return sorted;
  }, [PRODUCTS, searchText, selectedCategory, dietaryFilter, settledQuery, sortBy]);

  // back to the first page whenever the filters change
  useEffect(() => setVisibleCount(PAGE_SIZE), [selectedCategory, dietaryFilter, settledQuery, sortBy]);
  const visibleProducts = filteredProducts.slice(0, visibleCount);

  const hasActiveFilters =
    selectedCategory !== "all" ||
    dietaryFilter !== "all" ||
    searchQuery.trim().length > 0;

  return (
    <div className="min-h-screen bg-m3-surface">
      {/* Page Header Surface */}
      <section className="border-b border-m3-outline-variant/50 bg-m3-surface-low">
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-m3-primary-container px-3 py-1 text-xs font-semibold text-m3-on-primary-container">
                <PackageCheck className="h-3.5 w-3.5" />
                B2B Wholesale HoReCa Catalogue
              </div>
              <h1 className="mt-2.5 font-display text-2xl font-extrabold tracking-tight text-m3-on-surface sm:text-3xl">
                {activeCategoryObj
                  ? activeCategoryObj.name
                  : "All Wholesale Kitchen Supplies"}
              </h1>
              <p className="mt-1.5 max-w-2xl text-sm text-m3-on-surface-variant">
                {activeCategoryObj
                  ? activeCategoryObj.description
                  : "Direct mandi-benchmarked rates across graded produce, cold-chain dairy, proteins, edible oils, and food-grade packaging with GST invoices."}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={openLocationModal}
                className="m3-state-layer inline-flex h-9 cursor-pointer items-center gap-2 rounded-full border border-m3-outline-variant bg-m3-surface-lowest px-4 text-xs font-semibold text-m3-on-surface"
              >
                <MapPin className="h-4 w-4 text-m3-primary" />
                <span>
                  {selectedCity ? `Supplying to ${selectedCity}` : "Choose City"}
                </span>
              </button>
              {delivery && delivery.fee > 0 && delivery.freeAbove > 0 && (
                <span className="inline-flex h-9 items-center gap-1.5 rounded-full bg-m3-success-container px-4 text-xs font-semibold text-m3-on-success-container">
                  <Truck className="h-4 w-4" />
                  Free delivery {inr(delivery.freeAbove)}+
                </span>
              )}
            </div>
          </div>

          {/* Mobile M3 Filter Chips */}
          <div className="mt-5 lg:hidden">
            <div
              className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1"
              aria-label="Mobile category filter"
            >
              <button
                type="button"
                onClick={() => handleCategorySelect("all")}
                className={`m3-state-layer inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition ${
                  selectedCategory === "all"
                    ? "border-transparent bg-m3-secondary-container text-m3-on-secondary-container"
                    : "border-m3-outline-variant bg-m3-surface-lowest text-m3-on-surface-variant"
                }`}
              >
                {selectedCategory === "all" && <Check className="h-3.5 w-3.5 text-m3-primary" />}
                All ({PRODUCTS.length})
              </button>
              {CATEGORIES.map((category) => {
                const isActive = selectedCategory === category.id;
                const liveCount = categoryProductCounts[category.id] || 0;
                return (
                  <button
                    key={category.id}
                    type="button"
                    onClick={() => handleCategorySelect(category.id)}
                    className={`m3-state-layer inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition ${
                      isActive
                        ? "border-transparent bg-m3-secondary-container text-m3-on-secondary-container"
                        : "border-m3-outline-variant bg-m3-surface-lowest text-m3-on-surface-variant"
                    }`}
                  >
                    {isActive && <Check className="h-3.5 w-3.5 text-m3-primary" />}
                    {category.shortName}
                    {liveCount > 0 ? ` (${liveCount})` : ""}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Main Content Layout */}
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:gap-8">
          {/* Desktop M3 Navigation Drawer Category Card */}
          <aside
            className="hidden w-64 shrink-0 self-start sticky top-24 lg:block xl:w-72"
            aria-label="Category filters"
          >
            <div className="rounded-[24px] border border-m3-outline-variant/65 bg-m3-surface-lowest p-4 m3-elevation-1">
              <div className="mb-3 flex items-center justify-between border-b border-m3-outline-variant/45 pb-3">
                <h2 className="font-display text-sm font-bold text-m3-on-surface">
                  Supply Categories
                </h2>
                {selectedCategory !== "all" && (
                  <button
                    type="button"
                    onClick={() => handleCategorySelect("all")}
                    className="cursor-pointer text-xs font-semibold text-m3-primary hover:underline"
                  >
                    View all
                  </button>
                )}
              </div>

              <div className="max-h-[calc(100vh-12rem)] space-y-1 overflow-y-auto pr-1">
                <button
                  type="button"
                  onClick={() => handleCategorySelect("all")}
                  className={`m3-state-layer flex w-full cursor-pointer items-center justify-between rounded-full px-3.5 py-2.5 text-left text-xs font-semibold transition ${
                    selectedCategory === "all"
                      ? "bg-m3-secondary-container text-m3-on-secondary-container"
                      : "text-m3-on-surface-variant hover:bg-m3-surface-low hover:text-m3-on-surface"
                  }`}
                >
                  <span>All Wholesale Categories</span>
                  <span className="rounded-full bg-m3-surface-lowest px-2 py-0.5 text-[11px] font-bold text-m3-primary tabular-nums">
                    {PRODUCTS.length}
                  </span>
                </button>

                {CATEGORIES.map((category) => {
                  const isActive = selectedCategory === category.id;
                  const liveCount = categoryProductCounts[category.id] || 0;

                  return (
                    <button
                      key={category.id}
                      type="button"
                      onClick={() => handleCategorySelect(category.id)}
                      className={`m3-state-layer flex w-full cursor-pointer items-center justify-between gap-2 rounded-full px-3 py-2 text-left text-xs transition ${
                        isActive
                          ? "bg-m3-secondary-container font-bold text-m3-on-secondary-container"
                          : "font-medium text-m3-on-surface-variant hover:bg-m3-surface-low hover:text-m3-on-surface"
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-m3-outline-variant/55 bg-m3-surface-lowest">
                          <img
                            src={category.image}
                            alt=""
                            aria-hidden="true"
                            className={`h-full w-full ${
                              category.image.endsWith(".png")
                                ? "object-contain p-0.5"
                                : "object-cover"
                            }`}
                          />
                        </span>
                        <span className="truncate">{category.name}</span>
                      </span>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold tabular-nums ${
                          isActive
                            ? "bg-m3-primary text-m3-on-primary"
                            : "bg-m3-surface-container text-m3-on-surface-variant"
                        }`}
                      >
                        {liveCount > 0 ? liveCount : `${category.skuCount}+`}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </aside>

          {/* Right Column: M3 Toolbar + Product Grid */}
          <div className="min-w-0 flex-1 space-y-5">
            <div className="space-y-3.5 rounded-[24px] border border-m3-outline-variant/65 bg-m3-surface-lowest p-4 m3-elevation-1">
              <div className="flex flex-col gap-3 md:flex-row md:items-center">
                {/* M3 Pill Search */}
                <div className="relative flex-1">
                  <label htmlFor="catalogue-search" className="sr-only">
                    Search SKUs, brands, or ingredients
                  </label>
                  <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-m3-on-surface-variant" />
                  <input
                    id="catalogue-search"
                    type="text"
                    value={searchQuery}
                    onChange={(e) => handleSearchInputChange(e.target.value)}
                    placeholder="Search paneer, mozzarella, fries, oil tins, SKU code..."
                    className="h-11 w-full rounded-full border border-transparent bg-m3-surface-container pl-10 pr-10 text-sm text-m3-on-surface placeholder:text-m3-on-surface-variant/75 transition focus:border-m3-outline-variant focus:bg-m3-surface-lowest focus:outline-none"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => handleSearchInputChange("")}
                      aria-label="Clear search query"
                      className="absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer rounded-full p-1 text-m3-on-surface-variant hover:text-m3-on-surface"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>

                {/* Sort Select */}
                <div className="flex shrink-0 items-center gap-2">
                  <SlidersHorizontal className="h-4 w-4 text-m3-on-surface-variant" />
                  <label htmlFor="catalogue-sort" className="sr-only">
                    Sort products
                  </label>
                  <select
                    id="catalogue-sort"
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as SortOption)}
                    className="h-11 rounded-full border border-m3-outline-variant bg-m3-surface-low px-4 text-xs font-semibold text-m3-on-surface focus:border-m3-primary focus:bg-m3-surface-lowest focus:outline-none"
                  >
                    <option value="relevance">Sort: Relevance</option>
                    <option value="price-asc">Price: Low to High</option>
                    <option value="price-desc">Price: High to Low</option>
                    <option value="rating-desc">Top Rated</option>
                  </select>
                </div>
              </div>

              {/* M3 Segmented Button Row + Counter */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-m3-outline-variant/45 pt-3">
                <div className="flex flex-wrap items-center gap-3">
                  {/* Authentic M3 Segmented Button Group */}
                  <div
                    className="inline-flex items-center overflow-hidden rounded-full border border-m3-outline divide-x divide-m3-outline"
                    role="group"
                    aria-label="Dietary filter"
                  >
                    {(
                      [
                        { id: "all", label: "All" },
                        { id: "veg", label: "Veg" },
                        { id: "non-veg", label: "Non-Veg" },
                      ] as const
                    ).map((option) => {
                      const active = dietaryFilter === option.id;
                      return (
                        <button
                          key={option.id}
                          type="button"
                          onClick={() => setDietaryFilter(option.id)}
                          className={`m3-state-layer inline-flex h-8 cursor-pointer items-center gap-1.5 px-3.5 text-xs font-semibold transition ${
                            active
                              ? "bg-m3-secondary-container text-m3-on-secondary-container"
                              : "bg-transparent text-m3-on-surface hover:bg-m3-surface-low"
                          }`}
                        >
                          {active && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                          {option.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center gap-3 text-xs">
                  <span className="font-medium text-m3-on-surface-variant tabular-nums">
                    Showing <strong className="text-m3-on-surface">{filteredProducts.length}</strong>{" "}
                    of {PRODUCTS.length} featured SKUs
                  </span>

                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="m3-state-layer inline-flex h-7 cursor-pointer items-center gap-1 rounded-full px-2.5 font-semibold text-m3-primary hover:bg-m3-secondary-container/50"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Reset
                    </button>
                  )}
                </div>
              </div>
            </div>

            {isLoading ? (
              <Loading text="Loading products…" />
            ) : isError && PRODUCTS.length === 0 ? (
              <div className="space-y-3">
                <ErrorBox message="We could not load the catalogue right now. Please check your connection and try again." />
                <button
                  type="button"
                  onClick={refetch}
                  className="m3-state-layer inline-flex h-10 cursor-pointer items-center gap-2 rounded-full bg-m3-primary px-6 text-sm font-semibold text-m3-on-primary m3-elevation-1"
                >
                  <RotateCcw className="h-4 w-4" />
                  Try again
                </button>
              </div>
            ) : filteredProducts.length === 0 ? (
              <div className="rounded-[28px] border border-m3-outline-variant/65 bg-m3-surface-lowest px-6 py-12 text-center m3-elevation-1">
                <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-m3-secondary-container text-m3-on-secondary-container">
                  <Sparkles className="h-7 w-7" />
                </div>

                {activeCategoryObj &&
                (categoryProductCounts[activeCategoryObj.id] || 0) === 0 ? (
                  <>
                    <span className="inline-flex items-center rounded-full bg-m3-success-container px-3 py-1 text-xs font-semibold text-m3-on-success-container">
                      {activeCategoryObj.skuCount}+ Regional Hub SKUs Available
                    </span>
                    <h3 className="mt-3 font-display text-xl font-bold text-m3-on-surface">
                      {activeCategoryObj.name} — Hub Rate Card Category
                    </h3>
                    <p className="mx-auto mt-2 max-w-md text-sm text-m3-on-surface-variant">
                      {activeCategoryObj.description} Reset filters to browse all
                      stocked SKUs or{" "}
                      <Link
                        to="/login?redirect=/catalogue"
                        className="font-semibold text-m3-primary underline"
                      >
                        sign in
                      </Link>{" "}
                      for your city&apos;s full rate sheet.
                    </p>
                  </>
                ) : (
                  <>
                    <h3 className="font-display text-xl font-bold text-m3-on-surface">
                      No matching wholesale SKUs found
                    </h3>
                    <p className="mx-auto mt-2 max-w-md text-sm text-m3-on-surface-variant">
                      Try broadening your search keyword or clearing filters to
                      explore all {PRODUCTS.length} stocked items.
                    </p>
                  </>
                )}

                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="m3-state-layer inline-flex h-10 cursor-pointer items-center gap-2 rounded-full bg-m3-primary px-6 text-sm font-semibold text-m3-on-primary m3-elevation-1"
                  >
                    <RotateCcw className="h-4 w-4" />
                    Reset filters
                  </button>
                  <Link
                    to="/quality"
                    className="m3-state-layer inline-flex h-10 items-center gap-2 rounded-full border border-m3-outline bg-transparent px-6 text-sm font-semibold text-m3-primary"
                  >
                    View Food Safety Standards
                  </Link>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 xl:grid-cols-3">
                {visibleProducts.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>
            )}
            {filteredProducts.length > visibleCount && (
              <div className="mt-6 flex flex-col items-center gap-2">
                <span className="text-xs text-m3-on-surface-variant">
                  Showing {visibleCount} of {filteredProducts.length} products
                </span>
                <button
                  type="button"
                  onClick={() => setVisibleCount((n) => n + PAGE_SIZE)}
                  className="m3-state-layer inline-flex h-10 items-center rounded-full border border-m3-outline px-6 text-sm font-semibold text-m3-primary"
                >
                  Show more products
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
