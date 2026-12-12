import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Check,
  ChevronDown,
  Grid2x2,
  LogOut,
  MapPin,
  Menu,
  Minus,
  Phone,
  Plus,
  Search,
  ShoppingCart,
  User,
  X,
} from "lucide-react";
import { useStore } from "../context/StoreContext";
import { CITIES } from "../data/catalog";
import { useCatalog } from "../hooks/useCatalog";
import { useGetStoreSettingsQuery } from "../store/shopApi";
import type { Category, Product } from "../types/store";

interface SearchAutocompleteProps {
  idPrefix: string;
  onNavigate?: () => void;
}

function SearchAutocomplete({ idPrefix, onNavigate }: SearchAutocompleteProps) {
  const {
    searchQuery,
    setSearchQuery,
    addToCart,
    updateQuantity,
    getItemQuantity,
  } = useStore();
  const { products: PRODUCTS, categories: CATEGORIES } = useCatalog();
  const navigate = useNavigate();
  const location = useLocation();
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const trimmedQuery = searchQuery.trim();
  const normalizedQuery = trimmedQuery.toLowerCase();

  const matchingCategories = useMemo<Category[]>(() => {
    if (!normalizedQuery) return [];
    return CATEGORIES.filter(
      (cat) =>
        cat.name.toLowerCase().includes(normalizedQuery) ||
        cat.shortName.toLowerCase().includes(normalizedQuery) ||
        cat.description.toLowerCase().includes(normalizedQuery)
    ).slice(0, 3);
  }, [normalizedQuery, CATEGORIES]);

  const matchingProducts = useMemo<Product[]>(() => {
    if (!normalizedQuery) return [];
    return PRODUCTS.filter(
      (prod) =>
        prod.name.toLowerCase().includes(normalizedQuery) ||
        prod.brand.toLowerCase().includes(normalizedQuery) ||
        prod.categoryName.toLowerCase().includes(normalizedQuery) ||
        prod.sku.toLowerCase().includes(normalizedQuery) ||
        prod.tags.some((tag) => tag.toLowerCase().includes(normalizedQuery))
    ).slice(0, 5);
  }, [normalizedQuery, PRODUCTS]);

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsOpen(false);
    navigate(trimmedQuery ? `/catalogue?q=${encodeURIComponent(trimmedQuery)}` : "/catalogue");
    onNavigate?.();
  };

  const handleCategoryPick = (category: Category) => {
    setSearchQuery("");
    setIsOpen(false);
    navigate(`/catalogue?category=${encodeURIComponent(category.slug)}`);
    onNavigate?.();
  };

  const handleProductPick = (product: Product) => {
    setSearchQuery(product.name);
    setIsOpen(false);
    navigate(`/catalogue?q=${encodeURIComponent(product.name)}`);
    onNavigate?.();
  };

  const handleInputKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      setIsOpen(false);
    }
  };

  const showDropdown = isOpen && trimmedQuery.length > 0;
  const listboxId = `${idPrefix}-search-results`;

  return (
    <div ref={containerRef} className="relative w-full">
      <form onSubmit={handleSubmit} role="search" className="relative w-full">
        <Search
          className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-m3-on-surface-variant"
          aria-hidden="true"
        />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => {
            setSearchQuery(e.target.value);
            setIsOpen(true);
          }}
          onFocus={() => setIsOpen(true)}
          onKeyDown={handleInputKeyDown}
          placeholder="Search paneer, mozzarella, oils, SKU..."
          aria-label="Search wholesale items or categories"
          aria-expanded={showDropdown}
          aria-controls={showDropdown ? listboxId : undefined}
          autoComplete="off"
          className="h-10 sm:h-11 w-full rounded-full border border-transparent bg-m3-surface-container pl-10 pr-10 text-sm text-m3-on-surface placeholder:text-m3-on-surface-variant/75 transition-all focus:border-m3-outline-variant focus:bg-m3-surface-lowest focus:outline-none focus:ring-2 focus:ring-m3-primary/15 focus:m3-elevation-1"
        />
        {searchQuery.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setSearchQuery("");
              setIsOpen(false);
              if (location.pathname === "/catalogue") {
                const params = new URLSearchParams(location.search);
                if (params.has("q")) {
                  params.delete("q");
                  const qs = params.toString();
                  navigate(qs ? `/catalogue?${qs}` : "/catalogue", { replace: true });
                }
              }
            }}
            aria-label="Clear search query"
            className="m3-state-layer absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-m3-on-surface-variant"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </form>

      {showDropdown && (
        <div
          id={listboxId}
          role="region"
          aria-label="Search suggestions"
          className="absolute left-0 right-0 top-full z-50 mt-2 overflow-hidden rounded-[24px] border border-m3-outline-variant/65 bg-m3-surface-lowest m3-elevation-3"
        >
          {matchingCategories.length === 0 && matchingProducts.length === 0 ? (
            <div className="px-5 py-5 text-center">
              <p className="text-sm font-medium text-m3-on-surface">
                No matches for &ldquo;{trimmedQuery}&rdquo;
              </p>
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  navigate(`/catalogue?q=${encodeURIComponent(trimmedQuery)}`);
                  onNavigate?.();
                }}
                className="mt-2 inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-m3-primary underline decoration-m3-tertiary underline-offset-4"
              >
                Browse full catalogue &rarr;
              </button>
            </div>
          ) : (
            <div className="max-h-96 divide-y divide-m3-outline-variant/40 overflow-y-auto">
              {matchingCategories.length > 0 && (
                <div className="p-2.5">
                  <p className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-m3-on-surface-variant">
                    Categories
                  </p>
                  {matchingCategories.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => handleCategoryPick(cat)}
                      className="m3-state-layer flex w-full cursor-pointer items-center justify-between rounded-full px-3 py-2 text-left text-sm"
                    >
                      <span className="flex items-center gap-2.5">
                        <img
                          src={cat.image}
                          alt=""
                          aria-hidden="true"
                          className="h-6 w-6 rounded-md border border-m3-outline-variant/60 bg-m3-surface-lowest object-contain p-0.5"
                        />
                        <span className="font-semibold text-m3-on-surface">{cat.name}</span>
                      </span>
                      <span className="rounded-lg bg-m3-surface-container px-2 py-0.5 text-[11px] font-medium text-m3-on-surface-variant">
                        {cat.skuCount}+ SKUs
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {matchingProducts.length > 0 && (
                <div className="p-2.5">
                  <p className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-m3-on-surface-variant">
                    Wholesale SKUs (Quick Add)
                  </p>
                  {matchingProducts.map((product) => {
                    const qty = getItemQuantity(product.id);
                    return (
                      <div
                        key={product.id}
                        className="flex items-center justify-between gap-2 rounded-2xl px-2.5 py-2 transition hover:bg-m3-surface-low"
                      >
                        <button
                          type="button"
                          onClick={() => handleProductPick(product)}
                          className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left"
                        >
                          <img
                            src={product.image}
                            alt=""
                            aria-hidden="true"
                            className={`h-9 w-9 shrink-0 rounded-xl border border-m3-outline-variant/50 bg-m3-surface-lowest ${
                              product.imageMode === "cutout"
                                ? "object-contain p-0.5"
                                : "object-cover"
                            }`}
                          />
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-m3-on-surface">
                              {product.name}
                            </p>
                            <p className="truncate text-[11px] text-m3-on-surface-variant">
                              {product.packSize} &bull;{" "}
                              <strong className="text-m3-primary tabular-nums">
                                &#8377;{product.wholesalePrice}
                              </strong>
                            </p>
                          </div>
                        </button>

                        {qty === 0 ? (
                          <button
                            type="button"
                            onClick={() => addToCart(product, 1)}
                            aria-label={`Quick add ${product.name}`}
                            className="m3-state-layer h-8 shrink-0 cursor-pointer rounded-full bg-m3-secondary-container px-3 text-[11px] font-bold text-m3-on-secondary-container"
                          >
                            ADD
                          </button>
                        ) : (
                          <div className="inline-flex h-8 shrink-0 items-center overflow-hidden rounded-full bg-m3-primary text-m3-on-primary">
                            <button
                              type="button"
                              onClick={() => updateQuantity(product.id, qty - 1)}
                              aria-label={`Decrease ${product.name}`}
                              className="cursor-pointer px-2 py-1 hover:bg-white/10"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className="px-1.5 text-[11px] font-bold tabular-nums">{qty}</span>
                            <button
                              type="button"
                              onClick={() => updateQuantity(product.id, qty + 1)}
                              aria-label={`Increase ${product.name}`}
                              className="cursor-pointer px-2 py-1 hover:bg-white/10"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  navigate(`/catalogue?q=${encodeURIComponent(trimmedQuery)}`);
                  onNavigate?.();
                }}
                className="m3-state-layer flex w-full cursor-pointer items-center justify-between bg-m3-surface-low px-5 py-3 text-xs font-semibold text-m3-primary"
              >
                <span>View all results for &ldquo;{trimmedQuery}&rdquo;</span>
                <ArrowRight className="h-3.5 w-3.5 text-m3-tertiary" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function Navbar() {
  const {
    selectedCity,
    hasSelectedCity,
    selectCity,
    openLocationModal,
    cartCount,
    cartSubtotal,
    openCart,
    user,
    account,
    logoutUser,
  } = useStore();

  const verificationStatus = account?.verification?.status ?? "pending";
  const isUnverified = Boolean(user && verificationStatus !== "verified");
  const isKycAlert = verificationStatus === "rejected" || verificationStatus === "suspended";
  const kycBadgeLabel =
    verificationStatus === "rejected"
      ? "KYC Rejected"
      : verificationStatus === "suspended"
        ? "Suspended"
        : "Pending KYC";

  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState<boolean>(false);
  const [isCityPopoverOpen, setIsCityPopoverOpen] = useState<boolean>(false);
  const [isMegaMenuOpen, setIsMegaMenuOpen] = useState<boolean>(false);

  const cityPopoverRef = useRef<HTMLDivElement>(null);
  const megaMenuRef = useRef<HTMLDivElement>(null);

  const closeMobileMenu = () => setIsMobileMenuOpen(false);

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      const target = event.target as Node;
      if (cityPopoverRef.current && !cityPopoverRef.current.contains(target)) {
        setIsCityPopoverOpen(false);
      }
      if (megaMenuRef.current && !megaMenuRef.current.contains(target)) {
        setIsMegaMenuOpen(false);
      }
    }
    function handleEscape(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape") {
        setIsCityPopoverOpen(false);
        setIsMegaMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    window.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      window.removeEventListener("keydown", handleEscape);
    };
  }, []);

  const { categories } = useCatalog();
  const settingsQ = useGetStoreSettingsQuery(undefined, { refetchOnFocus: true });
  const phone = settingsQ.data?.phone?.trim() || "+91 124 489 7200";
  const topCategories = useMemo(() => categories.slice(0, 12), [categories]);

  return (
    <header className="sticky top-0 z-40 border-b border-m3-outline-variant/50 bg-m3-surface-lowest/95 backdrop-blur-md m3-elevation-1">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-14 items-center justify-between gap-2 sm:h-16 sm:gap-3 lg:h-[72px] lg:gap-4">
          {/* Left: Brand Logo + City Assist Chip */}
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <Link
              to="/"
              onClick={closeMobileMenu}
              aria-label="Starhoreca Home"
              className="flex shrink-0 items-center rounded-xl py-1"
            >
              <img
                src="/images/starhoreca-logo.jpeg"
                alt="Starhoreca — HoReCa Supplier"
                className="h-9 w-auto object-contain sm:h-11 lg:h-12"
              />
            </Link>

            <div className="hidden h-7 w-px bg-m3-outline-variant/60 sm:block" aria-hidden="true" />

            {/* M3 City Selector Assist Chip */}
            <div ref={cityPopoverRef} className="relative min-w-0">
              <button
                type="button"
                onClick={() => setIsCityPopoverOpen((prev) => !prev)}
                aria-expanded={isCityPopoverOpen}
                aria-label={
                  hasSelectedCity
                    ? `Delivery city: ${selectedCity}. Change location`
                    : "Select delivery city"
                }
                className="m3-state-layer flex max-w-full cursor-pointer items-center gap-1.5 rounded-full border border-m3-outline-variant/75 bg-m3-surface-low px-2.5 py-1.5 text-left sm:px-3"
              >
                <MapPin className="h-4 w-4 shrink-0 text-m3-tertiary" aria-hidden="true" />
                <span className="flex min-w-0 items-center gap-1 text-xs font-semibold leading-tight text-m3-on-surface sm:text-sm">
                  <span className="max-w-[70px] truncate sm:max-w-[130px]">
                    {selectedCity ?? "Select City"}
                  </span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 shrink-0 text-m3-on-surface-variant transition-transform ${
                      isCityPopoverOpen ? "rotate-180" : ""
                    }`}
                    aria-hidden="true"
                  />
                </span>
              </button>

              {isCityPopoverOpen && (
                <div
                  role="dialog"
                  aria-label="Quick city selector"
                  className="absolute left-0 top-full z-50 mt-2 w-72 rounded-[24px] border border-m3-outline-variant/65 bg-m3-surface-lowest p-4 m3-elevation-3 sm:w-80"
                >
                  <div className="flex items-center justify-between border-b border-m3-outline-variant/45 pb-2.5">
                    <p className="text-xs font-bold tracking-wide text-m3-primary">
                      Select Supply Hub
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setIsCityPopoverOpen(false);
                        openLocationModal();
                      }}
                      className="cursor-pointer text-[11px] font-semibold text-m3-tertiary hover:underline"
                    >
                      Check pincode &rarr;
                    </button>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2">
                    {CITIES.slice(0, 8).map((city) => {
                      const isSelected = selectedCity === city.name;
                      return (
                        <button
                          key={city.id}
                          type="button"
                          onClick={() => {
                            selectCity(city.name);
                            setIsCityPopoverOpen(false);
                          }}
                          className={`m3-state-layer flex cursor-pointer items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-semibold transition ${
                            isSelected
                              ? "bg-m3-secondary-container text-m3-on-secondary-container"
                              : "border border-m3-outline-variant/70 bg-m3-surface-low text-m3-on-surface"
                          }`}
                        >
                          <span className="truncate">{city.name}</span>
                          {isSelected && <Check className="h-3.5 w-3.5 shrink-0 text-m3-primary" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Center Nav: Catalogue Mega-Menu Pill (Desktop) */}
          <nav aria-label="Primary navigation" className="hidden items-center gap-3 lg:flex">
            <div ref={megaMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setIsMegaMenuOpen((prev) => !prev)}
                aria-expanded={isMegaMenuOpen}
                className={`m3-state-layer inline-flex h-10 cursor-pointer items-center gap-2 whitespace-nowrap rounded-full px-4 text-sm font-semibold transition ${
                  isMegaMenuOpen
                    ? "bg-m3-secondary-container text-m3-on-secondary-container"
                    : "text-m3-on-surface-variant hover:text-m3-on-surface"
                }`}
              >
                <Grid2x2 className="h-4 w-4 text-m3-tertiary" aria-hidden="true" />
                <span>Catalogue</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform ${
                    isMegaMenuOpen ? "rotate-180" : ""
                  }`}
                  aria-hidden="true"
                />
              </button>

              {isMegaMenuOpen && (
                <div className="absolute left-0 top-full z-50 mt-2 w-[560px] rounded-[24px] border border-m3-outline-variant/65 bg-m3-surface-lowest p-5 m3-elevation-3">
                  <div className="mb-3.5 flex items-center justify-between border-b border-m3-outline-variant/45 pb-3">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-m3-primary">
                        HoReCa Supply Categories
                      </p>
                      <p className="text-[11px] text-m3-on-surface-variant">
                        Browse wholesale rates &amp; bulk packs by department
                      </p>
                    </div>
                    <Link
                      to="/catalogue"
                      onClick={() => setIsMegaMenuOpen(false)}
                      className="m3-state-layer inline-flex h-8 items-center gap-1.5 rounded-full bg-m3-primary px-3.5 text-xs font-semibold text-m3-on-primary"
                    >
                      All Categories
                      <ArrowRight className="h-3.5 w-3.5 text-m3-tertiary-container" />
                    </Link>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    {topCategories.map((cat) => (
                      <Link
                        key={cat.id}
                        to={`/catalogue?category=${encodeURIComponent(cat.slug)}`}
                        onClick={() => setIsMegaMenuOpen(false)}
                        className="m3-state-layer flex items-center gap-2.5 rounded-2xl p-2 transition hover:bg-m3-surface-low"
                      >
                        <img
                          src={cat.image}
                          alt=""
                          aria-hidden="true"
                          className={`h-8 w-8 shrink-0 rounded-lg border border-m3-outline-variant/50 bg-m3-surface-lowest ${
                            cat.image.endsWith(".png")
                              ? "object-contain p-0.5"
                              : "object-cover"
                          }`}
                        />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-m3-on-surface">
                            {cat.shortName}
                          </p>
                          <p className="text-[10px] text-m3-on-surface-variant">
                            {cat.skuCount}+ SKUs
                          </p>
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </nav>

          {/* M3 Pill Search Bar (Tablet & Desktop) */}
          <div className="hidden min-w-0 flex-1 max-w-xs md:block xl:max-w-sm">
            <SearchAutocomplete idPrefix="desktop" />
          </div>

          {/* Right Actions: Phone Assist Chip + Cart Tonal Pill + Filled Account CTA */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <a
              href={`tel:${phone.replace(/\s+/g, "")}`}
              aria-label={`Call ${phone}`}
              className="m3-state-layer inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full border border-m3-outline-variant/75 bg-m3-surface-low px-3 text-xs font-semibold text-m3-primary tabular-nums sm:h-10 sm:px-3.5"
            >
              <Phone className="h-3.5 w-3.5 text-m3-tertiary" aria-hidden="true" />
              <span className="hidden sm:inline">{phone}</span>
            </a>

            <button
              type="button"
              onClick={openCart}
              aria-label={`Open wholesale cart (${cartCount} ${
                cartCount === 1 ? "item" : "items"
              })`}
              className="m3-state-layer relative inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-m3-secondary-container px-3 text-xs font-bold text-m3-on-secondary-container sm:h-10 sm:gap-2 sm:px-3.5"
            >
              <ShoppingCart className="h-4 w-4 text-m3-on-secondary-container" aria-hidden="true" />
              {cartCount > 0 ? (
                <>
                  <span className="hidden xl:inline tabular-nums">
                    &#8377;{cartSubtotal.toLocaleString("en-IN")}
                  </span>
                  <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-m3-tertiary-container px-1.5 text-[11px] font-bold text-m3-on-tertiary-container tabular-nums">
                    {cartCount}
                  </span>
                </>
              ) : (
                <span className="hidden xl:inline">Cart</span>
              )}
            </button>

            {user ? (
              <div className="hidden items-center gap-1.5 rounded-full bg-m3-surface-container py-1 pl-1.5 pr-1.5 sm:flex">
                <span className="relative flex h-8 w-8 items-center justify-center rounded-full bg-m3-primary text-m3-tertiary-container">
                  <User className="h-4 w-4" aria-hidden="true" />
                  {isUnverified && (
                    <span
                      title={kycBadgeLabel}
                      className={`absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-m3-surface-container ${
                        isKycAlert ? "bg-m3-error" : "bg-m3-warning"
                      }`}
                    />
                  )}
                </span>
                <Link
                  to="/account"
                  className="max-w-[125px] px-1 leading-tight hover:underline"
                  title={isUnverified ? `My account (${kycBadgeLabel})` : "My account"}
                >
                  <p className="truncate text-xs font-bold text-m3-on-surface">{user.name}</p>
                  <p
                    className={`truncate text-[10px] font-semibold uppercase tracking-wide ${
                      isUnverified
                        ? isKycAlert
                          ? "text-m3-error"
                          : "text-m3-warning"
                        : "text-m3-tertiary"
                    }`}
                  >
                    {isUnverified ? kycBadgeLabel : "My Account"}
                  </p>
                </Link>
                <button
                  type="button"
                  onClick={logoutUser}
                  aria-label="Logout"
                  title="Logout"
                  className="m3-state-layer inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-m3-on-surface-variant"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            ) : (
              <div className="hidden items-center gap-1.5 sm:flex">
                <Link
                  to="/register"
                  className="m3-state-layer hidden h-10 items-center justify-center whitespace-nowrap rounded-full bg-m3-secondary-container px-4 text-sm font-semibold text-m3-on-secondary-container md:inline-flex"
                >
                  Register
                </Link>
                <Link
                  to="/login"
                  className="m3-state-layer inline-flex h-10 items-center justify-center whitespace-nowrap rounded-full bg-m3-primary px-5 text-sm font-semibold text-m3-on-primary shadow-xs"
                >
                  Sign in
                </Link>
              </div>
            )}

            <button
              type="button"
              onClick={() => setIsMobileMenuOpen((prev) => !prev)}
              aria-expanded={isMobileMenuOpen}
              aria-controls="mobile-navigation-panel"
              aria-label={
                isMobileMenuOpen ? "Close navigation menu" : "Open navigation menu"
              }
              className="m3-state-layer inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-m3-on-surface sm:h-10 sm:w-10 lg:hidden"
            >
              {isMobileMenuOpen ? (
                <X className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Menu className="h-5 w-5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile Pill Search Bar */}
        <div className="pb-2.5 md:hidden">
          <SearchAutocomplete idPrefix="mobile" onNavigate={closeMobileMenu} />
        </div>
      </div>

      {/* Responsive M3 Mobile Sheet Drawer */}
      {isMobileMenuOpen && (
        <div
          id="mobile-navigation-panel"
          className="rounded-b-[28px] border-t border-m3-outline-variant/50 bg-m3-surface-low px-4 py-4 m3-elevation-3 lg:hidden"
        >
          <nav aria-label="Mobile navigation" className="flex flex-col space-y-1">
            <NavLink
              to="/catalogue"
              onClick={closeMobileMenu}
              className={({ isActive }) =>
                `m3-state-layer rounded-full px-4 py-3 text-sm font-semibold ${
                  isActive
                    ? "bg-m3-secondary-container text-m3-on-secondary-container"
                    : "text-m3-on-surface hover:bg-m3-surface-container"
                }`
              }
            >
              Browse Full Catalogue
            </NavLink>
            <a
              href={`tel:${phone.replace(/\s+/g, "")}`}
              onClick={closeMobileMenu}
              className="m3-state-layer inline-flex items-center gap-2.5 rounded-full px-4 py-3 text-sm font-semibold text-m3-primary tabular-nums"
            >
              <Phone className="h-4 w-4 text-m3-tertiary" aria-hidden="true" />
              <span>{phone}</span>
            </a>
          </nav>

          <div className="mt-4 flex flex-col gap-2 border-t border-m3-outline-variant/50 pt-4">
            {user ? (
              <div className="flex items-center justify-between gap-2 rounded-2xl bg-m3-surface-lowest p-3 m3-elevation-1">
                <Link to="/account" onClick={closeMobileMenu} className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-sm font-bold text-m3-on-surface">
                      {user.name} &middot; My Account
                    </p>
                    {isUnverified && (
                      <span
                        className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                          isKycAlert
                            ? "bg-m3-error-container text-m3-on-error-container"
                            : "bg-m3-warning-container text-m3-on-warning-container"
                        }`}
                      >
                        {kycBadgeLabel}
                      </span>
                    )}
                  </div>
                  <p className="truncate text-xs text-m3-on-surface-variant">
                    {user.businessName}
                  </p>
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    logoutUser();
                    closeMobileMenu();
                  }}
                  className="m3-state-layer inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-m3-outline px-3.5 text-xs font-semibold text-m3-on-surface"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  Logout
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5">
                <Link
                  to="/login"
                  onClick={closeMobileMenu}
                  className="m3-state-layer inline-flex h-10 items-center justify-center rounded-full bg-m3-primary px-4 text-sm font-semibold text-m3-on-primary"
                >
                  Partner Login
                </Link>
                <Link
                  to="/register"
                  onClick={closeMobileMenu}
                  className="m3-state-layer inline-flex h-10 items-center justify-center rounded-full border border-m3-outline bg-m3-surface-lowest px-4 text-sm font-semibold text-m3-primary"
                >
                  Register
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
