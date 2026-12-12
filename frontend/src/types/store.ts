export type DietaryType = "veg" | "non-veg" | "egg" | "none";

/** Single-vendor store: only customers sign up from the storefront. */
export type AuthTab = "customer";

export type AuthMode = "login" | "signup";

export type FaqCategory = string;

export interface CityOption {
  id: string;
  name: string;
  state: string;
  hubCount: number;
  deliveryEta: string;
  popularAreas: string[];
}

export interface TrustMetric {
  id: string;
  value: string;
  label: string;
  sublabel: string;
  iconKey: "map-pin" | "store" | "package-check" | "award";
}

export interface Category {
  _id?: string;
  id: string;
  slug: string;
  name: string;
  shortName: string;
  description: string;
  iconName: string;
  image: string;
  accentBg: string;
  accentText: string;
  badge?: string;
  skuCount: number;
  featured?: boolean;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  brand: string;
  categoryId: string;
  categoryName: string;
  packSize: string;
  unitLabel: string;
  wholesalePrice: number;
  mrp: number;
  bestRatePrice?: number;
  bestRateNote: string;
  minOrderQty: number;
  rating: number;
  reviewCount: number;
  dietaryType: DietaryType;
  badge?: string;
  deliveryTag: "Standard" | "Cold Chain" | "Next Day" | "Express 24h";
  shelfLife: string;
  origin: string;
  image: string;
  imageMode: "cutout" | "photo";
  imageTint: string;
  imageAlt: string;
  inStock: boolean;
  tags: string[];
  /* present when loaded from the API */
  _id?: string;
  description?: string;
  slabs?: { minQty: number; price: number }[];
  gstRate?: number;
  maxOrderQty?: number;
  stockLeft?: number;
  priceSource?: "base" | "slab" | "discount" | "customer";
}

export interface ShelfSection {
  id: string;
  _id?: string;
  categoryId: string;
  title: string;
  subtitle: string;
  badge?: string;
  includeCategoryProducts?: boolean;
  productIds: string[];
  sortOrder?: number;
  isActive?: boolean;
}

export interface HeroBanner {
  id: string;
  _id?: string;
  badge?: string;
  title?: string;
  highlightText?: string;
  subtitle?: string;
  ctaLabel?: string;
  ctaLink?: string;
  image: string;
  alt?: string;
  sortOrder?: number;
  isActive?: boolean;
}

export interface QualityPillar {
  id: string;
  stepNumber: string;
  title: string;
  subtitle: string;
  description: string;
  image: string;
  imageAlt: string;
  highlights: string[];
  metricValue: string;
  metricLabel: string;
}

export interface NetworkNode {
  id: string;
  side: "supplier" | "customer";
  label: string;
  sublabel: string;
  iconKey: string;
  metric: string;
}

export interface SustainabilityCard {
  id: string;
  categoryLabel: string;
  title: string;
  metric: string;
  description: string;
  image: string;
  imageAlt: string;
  impactTag: string;
}

export interface PartnerTestimonial {
  id: string;
  _id?: string;
  partnerName: string;
  role?: string;
  brandName: string;
  outletType?: string;
  city?: string;
  quote: string;
  fullStory?: string;
  savingsMetric?: string;
  savingsLabel?: string;
  partnerSince?: string;
  portraitImage?: string;
  themeBg: string;
  themeAccent?: string;
  themeBorder?: string;
  avatarInitials: string;
  sortOrder?: number;
  isActive?: boolean;
}

export interface FaqItem {
  id: string;
  _id?: string;
  category: FaqCategory;
  question: string;
  answer: string;
  sortOrder?: number;
  isActive?: boolean;
}

export interface CartItem {
  product: Product;
  quantity: number;
}

export interface StoreUser {
  name: string;
  businessName: string;
  role: AuthTab;
}

export interface AuthModalState {
  isOpen: boolean;
  tab: AuthTab;
  mode: AuthMode;
}
