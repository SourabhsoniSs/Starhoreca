import { Product } from "../models/Catalog.js";
import { FaqItem, HeroBanner, PartnerTestimonial, ProductSection } from "../models/Content.js";
import { Counter } from "../models/Finance.js";

export const DEFAULT_HERO_BANNERS = [
  {
    badge: "B2B HORECA SUPPLY",
    title: "Kitchen supplies at",
    highlightText: "transparent wholesale rates",
    subtitle:
      "Source 5,000+ graded produce, dairy, oils, and food-grade packaging on one consolidated GST invoice—delivered on schedule.",
    ctaLabel: "Browse Catalogue",
    ctaLink: "/catalogue",
    image: "/images/hero-logistics.jpg",
    alt: "Starhoreca temperature-controlled fleet ready for scheduled kitchen deliveries",
    sortOrder: 0,
    isActive: true,
  },
  {
    badge: "FARM-TO-PASS CONSISTENCY",
    title: "Graded produce &",
    highlightText: "unbroken cold chain",
    subtitle:
      "Every crate is sorted for uniform quality and moisture specs inside food-safety compliant facilities so every plate matches your standard.",
    ctaLabel: "Explore Quality Standards",
    ctaLink: "/quality",
    image: "/images/scenes/hero-kitchen.jpg",
    alt: "Commercial kitchen stocked with graded fresh dairy and produce",
    sortOrder: 1,
    isActive: true,
  },
  {
    badge: "BUILT FOR EVERY KITCHEN",
    title: "One reliable partner for",
    highlightText: "every outlet & branch",
    subtitle:
      "Replace fragmented local vendors with centralized ordering, volume-based pricing slabs, and unified GST billing.",
    ctaLabel: "View All Categories",
    ctaLink: "/catalogue",
    image: "/images/quality-foodpark.jpg",
    alt: "Modern Starhoreca food park and temperature-zoned fulfillment center",
    sortOrder: 2,
    isActive: true,
  },
];

export const DEFAULT_PARTNER_TESTIMONIALS = [
  {
    partnerName: "Chef Kabir Malhotra",
    role: "Culinary Director",
    brandName: "Saffron & Ember Kitchens",
    outletType: "14-Outlet North Indian Brand",
    city: "Delhi NCR",
    quote:
      "Switching our kitchens to Starhoreca cut daily receiving time by 3 hours and trimmed food cost by 11.8%.",
    fullStory:
      "Earlier, every branch manager chased multiple local vendors every morning with handwritten slips and inconsistent yields. With Starhoreca, we lock centralized specs, get graded produce and fresh paneer delivered on schedule, and reconcile one GST invoice at month-end.",
    savingsMetric: "11.8% COGS Saved",
    savingsLabel: "Monthly ingredient cost reduction",
    partnerSince: "Partner since 2022",
    portraitImage: "/images/partners/partner-1.jpg",
    themeBg: "#4E6137",
    avatarInitials: "KM",
    sortOrder: 0,
    isActive: true,
  },
  {
    partnerName: "Ananya Deshmukh",
    role: "Founder",
    brandName: "Bakehouse Atelier",
    outletType: "Artisanal Café & Patisserie",
    city: "Mumbai",
    quote:
      "Zero temperature breaks on our cultured butter, whipping cream, and couverture slabs—every single week.",
    fullStory:
      "In patisserie, even a small temperature swing ruins lamination butter and ganache texture. Starhoreca's chilled fleet hits our kitchens on schedule every day with verified cold-chain handling.",
    savingsMetric: "99.6% Fill Rate",
    savingsLabel: "Across chilled & frozen bakery SKUs",
    partnerSince: "Partner since 2023",
    portraitImage: "/images/partners/partner-4.jpg",
    themeBg: "#6E3F6D",
    avatarInitials: "AD",
    sortOrder: 1,
    isActive: true,
  },
  {
    partnerName: "Rohan Hegde",
    role: "VP Procurement",
    brandName: "Brew & Dough QSR",
    outletType: "28-Store Pizza & Burger Chain",
    city: "Bengaluru",
    quote:
      "Slab pricing on diced mozzarella, fries, and bagasse meal boxes saves us over ₹1.8 Lakh every single month.",
    fullStory:
      "Managing menu add-ons and eco-friendly packaging across 28 outlets used to mean frequent stockouts. Starhoreca's multi-outlet portal enforces approved SKUs and delivers uniform mozzarella melt quality across every oven.",
    savingsMetric: "₹1.8L / month",
    savingsLabel: "Consolidated procurement savings",
    partnerSince: "Partner since 2021",
    portraitImage: "/images/partners/partner-2.jpg",
    themeBg: "#1D2C59",
    avatarInitials: "RH",
    sortOrder: 2,
    isActive: true,
  },
  {
    partnerName: "Farhan Siddiqui",
    role: "Managing Partner",
    brandName: "Nizam Royal Darbar",
    outletType: "Banquets & Heritage Dining",
    city: "Hyderabad",
    quote:
      "Aged 1121 basmati, fresh cuts, and 15L oil tins arrive with spotless FSSAI batch records for large banquets.",
    fullStory:
      "Wedding and corporate catering leaves zero room for grain breakage or late deliveries. Starhoreca handles our scheduled pallets cleanly, and their Net-15 credit line keeps banquet cashflow predictable.",
    savingsMetric: "Zero Stockouts",
    savingsLabel: "Across 180+ annual banquet events",
    partnerSince: "Partner since 2022",
    portraitImage: "/images/partners/partner-3.jpg",
    themeBg: "#B84034",
    avatarInitials: "FS",
    sortOrder: 3,
    isActive: true,
  },
  {
    partnerName: "Meera Joshi",
    role: "Operations Head",
    brandName: "BowlFactory Collective",
    outletType: "Multi-Brand Cloud Kitchen",
    city: "Pune",
    quote:
      "Ready makhani bases and graded hydroponic greens helped us launch two new virtual brands in 10 days flat.",
    fullStory:
      "Instead of adding kitchen prep staff, we leaned on Starhoreca's Menu Add-ons and Sauces shelves to standardize 80% of our prep. Instant digital credit notes on rare weight variances make accounts reconciliation effortless.",
    savingsMetric: "4.5 hrs / day",
    savingsLabel: "Kitchen prep & vendor time saved",
    partnerSince: "Partner since 2024",
    portraitImage: "/images/partners/partner-5.jpg",
    themeBg: "#483E63",
    avatarInitials: "MJ",
    sortOrder: 4,
    isActive: true,
  },
];

export const DEFAULT_FAQS = [
  {
    category: "About us",
    question: "What is Starhoreca and who can order from the platform?",
    answer:
      "Starhoreca is a B2B wholesale supply platform built for the HoReCa industry—restaurants, hotels, cloud kitchens, cafés, bakeries, and institutional caterers. Any registered food business can source 5,000+ SKUs directly.",
    sortOrder: 0,
    isActive: true,
  },
  {
    category: "About us",
    question: "How does Starhoreca ensure consistent fresh and cold-chain quality?",
    answer:
      "We procure produce directly from partner farms, process and grade crates inside food-safety certified facilities, and dispatch via temperature-controlled vehicles (+4°C chilled and -18°C frozen) right to your receiving bay.",
    sortOrder: 1,
    isActive: true,
  },
  {
    category: "About us",
    question: "Which cities do you currently service?",
    answer:
      "Starhoreca operates across 130+ cities with localized fulfillment hubs, uniform scheduled deliveries, and transparent hub pricing.",
    sortOrder: 2,
    isActive: true,
  },
  {
    category: "Order related",
    question: "How does delivery work for orders?",
    answer:
      "All orders follow the same reliable, scheduled delivery system with selectable time slots at checkout. There are no separate wholesale or express delivery tiers—every customer receives the same dependable fulfillment.",
    sortOrder: 3,
    isActive: true,
  },
  {
    category: "Order related",
    question: "Is there a minimum order value or bulk slab discount?",
    answer:
      "You can order as little as 1 pack/carton per SKU. Orders above the free-delivery threshold qualify for complimentary delivery, and buying multi-pack quantities automatically unlocks the lower Best Rate tier shown on each product.",
    sortOrder: 4,
    isActive: true,
  },
  {
    category: "Order related",
    question: "Can I repeat yesterday's kitchen order or manage multiple outlets?",
    answer:
      "Yes. Once logged in, you can review past purchase orders, reorder in a click, and manage multiple outlet delivery addresses under one business account.",
    sortOrder: 5,
    isActive: true,
  },
  {
    category: "Refund related",
    question: "What happens if produce quality or frozen temperature is below standard?",
    answer:
      "You can inspect crates at handover or raise a return/quality request inside your account within the return window with a photo. Verified quality issues receive prompt credit or replacement.",
    sortOrder: 6,
    isActive: true,
  },
  {
    category: "Refund related",
    question: "How are short-weight items or missing SKUs reconciled?",
    answer:
      "Items are weighed digitally at dispatch and verified at handover. Any approved variance is issued as an itemized credit note or refund.",
    sortOrder: 7,
    isActive: true,
  },
  {
    category: "Account related",
    question: "What documents are required to activate a B2B Customer account?",
    answer:
      "You need your business mobile number, outlet address, and business verification details such as GSTIN or FSSAI registration.",
    sortOrder: 8,
    isActive: true,
  },
  {
    category: "Account related",
    question: "How do I update my outlet delivery slot or receiving contact?",
    answer:
      "You can update outlet delivery addresses, receiving contacts, and preferred delivery slots during checkout or anytime from your Account Profile.",
    sortOrder: 9,
    isActive: true,
  },
  {
    category: "Payment related",
    question: "Which payment methods are accepted on Starhoreca?",
    answer:
      "We accept Business UPI, NEFT/RTGS, NetBanking, Cash/UPI on Delivery, and approved B2B credit terms.",
    sortOrder: 10,
    isActive: true,
  },
  {
    category: "Payment related",
    question: "Do I receive compliant GST tax invoices for Input Tax Credit (ITC)?",
    answer:
      "Yes. Every dispatched order generates an HSN-coded, GST-compliant B2B tax invoice mapped to your business GSTIN.",
    sortOrder: 11,
    isActive: true,
  },
];

let initPromise: Promise<void> | null = null;

const runOnce = async () => {
  // Atomic flag ensures defaults are inserted at most once even if admin later deletes all items.
  const marker = await Counter.findOneAndUpdate(
    { _id: "content:defaults:v1" },
    { $setOnInsert: { seq: 1 } },
    { upsert: true, returnDocument: "before" }
  ).lean();

  if (marker) return;

  const [bannerCount, testimonialCount, faqCount] = await Promise.all([
    HeroBanner.countDocuments(),
    PartnerTestimonial.countDocuments(),
    FaqItem.countDocuments(),
  ]);

  await Promise.all([
    bannerCount === 0 ? HeroBanner.insertMany(DEFAULT_HERO_BANNERS) : Promise.resolve(),
    testimonialCount === 0 ? PartnerTestimonial.insertMany(DEFAULT_PARTNER_TESTIMONIALS) : Promise.resolve(),
    faqCount === 0 ? FaqItem.insertMany(DEFAULT_FAQS) : Promise.resolve(),
  ]);
};

export const ensureDefaultContent = () => {
  if (!initPromise) {
    initPromise = runOnce().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
};

export const DEFAULT_PRODUCT_SECTION_SPECS = [
  {
    title: "Your Menu Add-ons",
    subtitle: "Chef-ready starters, crispy sides & dough balls engineered to increase order value",
    categorySlug: "menu-add-ons",
    productSlugs: [
      "prod-addon-fries",
      "prod-addon-momos",
      "prod-addon-nuggets",
      "prod-addon-pizzabase",
      "prod-addon-paneer-tikka",
    ],
    includeCategoryProducts: true,
    sortOrder: 0,
  },
  {
    title: "Fresh Dairy",
    subtitle: "0–4°C unbroken cold-chain paneer, milk, curd & cooking cream delivered on schedule",
    categorySlug: "fresh-dairy",
    productSlugs: [
      "prod-dairy-paneer",
      "prod-dairy-milk",
      "prod-dairy-curd",
      "prod-dairy-cream",
      "prod-dairy-khoya",
    ],
    includeCategoryProducts: true,
    sortOrder: 1,
  },
  {
    title: "Butter, Cheese & More",
    subtitle: "Melt-tested mozzarella, catering butter blocks, cheddar slices & artisanal cheeses",
    categorySlug: "butter-cheese-more",
    productSlugs: [
      "prod-cheese-butter",
      "prod-cheese-mozzarella",
      "prod-cheese-cheddar",
      "prod-cheese-creamcheese",
      "prod-cheese-parmesan",
    ],
    includeCategoryProducts: true,
    sortOrder: 2,
  },
];

let sectionsInitPromise: Promise<void> | null = null;

const runSectionsOnce = async () => {
  const marker = await Counter.findOneAndUpdate(
    { _id: "content:sections:v1" },
    { $setOnInsert: { seq: 1 } },
    { upsert: true, returnDocument: "before" }
  ).lean();

  if (marker) return;
  if ((await ProductSection.countDocuments()) > 0) return;

  const allSlugs = DEFAULT_PRODUCT_SECTION_SPECS.flatMap((s) => s.productSlugs);
  const found = await Product.find({ slug: { $in: allSlugs } })
    .select("_id slug")
    .lean();
  const idBySlug = new Map(found.map((p) => [p.slug, p._id]));

  await ProductSection.insertMany(
    DEFAULT_PRODUCT_SECTION_SPECS.map((s) => ({
      title: s.title,
      subtitle: s.subtitle,
      categorySlug: s.categorySlug,
      products: s.productSlugs.map((slug) => idBySlug.get(slug)).filter(Boolean),
      includeCategoryProducts: s.includeCategoryProducts,
      sortOrder: s.sortOrder,
      isActive: true,
    }))
  );
};

export const ensureDefaultSections = () => {
  if (!sectionsInitPromise) {
    sectionsInitPromise = runSectionsOnce().catch((err) => {
      sectionsInitPromise = null;
      throw err;
    });
  }
  return sectionsInitPromise;
};
