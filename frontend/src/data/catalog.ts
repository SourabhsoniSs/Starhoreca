import type {
  CityOption,
  FaqCategory,
  HeroBanner,
  QualityPillar,
  SustainabilityCard,
  TrustMetric,
} from "../types/store";

export const CITIES: CityOption[] = [
  {
    id: "delhi-ncr",
    name: "Delhi NCR",
    state: "Delhi, Gurugram & Noida",
    hubCount: 6,
    deliveryEta: "Standard scheduled delivery",
    popularAreas: ["Connaught Place", "CyberHub", "Sector 18 Noida", "Hauz Khas"],
  },
  {
    id: "mumbai",
    name: "Mumbai",
    state: "Maharashtra",
    hubCount: 5,
    deliveryEta: "Standard scheduled delivery",
    popularAreas: ["Bandra Kurla", "Lower Parel", "Andheri West", "Powai"],
  },
  {
    id: "bengaluru",
    name: "Bengaluru",
    state: "Karnataka",
    hubCount: 4,
    deliveryEta: "Standard scheduled delivery",
    popularAreas: ["Indiranagar", "Koramangala", "Whitefield", "HSR Layout"],
  },
  {
    id: "hyderabad",
    name: "Hyderabad",
    state: "Telangana",
    hubCount: 3,
    deliveryEta: "Standard scheduled delivery",
    popularAreas: ["Jubilee Hills", "HITEC City", "Banjara Hills", "Gachibowli"],
  },
  {
    id: "pune",
    name: "Pune",
    state: "Maharashtra",
    hubCount: 3,
    deliveryEta: "Standard scheduled delivery",
    popularAreas: ["Koregaon Park", "Baner", "Viman Nagar", "Kothrud"],
  },
  {
    id: "chennai",
    name: "Chennai",
    state: "Tamil Nadu",
    hubCount: 3,
    deliveryEta: "Standard scheduled delivery",
    popularAreas: ["T. Nagar", "Velachery", "Anna Nagar", "OMR"],
  },
  {
    id: "kolkata",
    name: "Kolkata",
    state: "West Bengal",
    hubCount: 2,
    deliveryEta: "Standard scheduled delivery",
    popularAreas: ["Park Street", "Salt Lake", "New Town", "Ballygunge"],
  },
  {
    id: "ahmedabad",
    name: "Ahmedabad",
    state: "Gujarat",
    hubCount: 2,
    deliveryEta: "Standard scheduled delivery",
    popularAreas: ["SG Highway", "Prahlad Nagar", "Navrangpura", "Sindhu Bhavan"],
  },
  {
    id: "jaipur",
    name: "Jaipur",
    state: "Rajasthan",
    hubCount: 2,
    deliveryEta: "Standard scheduled delivery",
    popularAreas: ["MI Road", "Vaishali Nagar", "Malviya Nagar", "C-Scheme"],
  },
  {
    id: "chandigarh",
    name: "Chandigarh",
    state: "Chandigarh Tricity",
    hubCount: 2,
    deliveryEta: "Standard scheduled delivery",
    popularAreas: ["Sector 17", "Sector 26", "Mohali Phase 7", "Panchkula"],
  },
];

export const TRUST_METRICS: TrustMetric[] = [
  {
    id: "cities",
    value: "130+",
    label: "Cities we're active in",
    sublabel: "Pan-India temperature-controlled hubs",
    iconKey: "map-pin",
  },
  {
    id: "partners",
    value: "1 Lakh+",
    label: "Partners trust us",
    sublabel: "Restaurants, hotels & cloud kitchens",
    iconKey: "store",
  },
  {
    id: "orders",
    value: "1.1 Crore+",
    label: "Orders delivered",
    sublabel: "99.2% on-time scheduled deliveries",
    iconKey: "package-check",
  },
  {
    id: "brands",
    value: "1000+",
    label: "Seller brands listed",
    sublabel: "Direct farms, creameries & FMCG mills",
    iconKey: "award",
  },
];

export const DEFAULT_HERO_BANNERS: HeroBanner[] = [
  {
    id: "hero-wholesale-supply",
    badge: "B2B HORECA SUPPLY",
    title: "Kitchen supplies at",
    highlightText: "transparent wholesale rates",
    subtitle:
      "Source 5,000+ graded produce, dairy, oils, and food-grade packaging on one consolidated GST invoice—delivered on schedule.",
    ctaLabel: "Browse Catalogue",
    ctaLink: "/catalogue",
    image: "/images/hero-logistics.jpg",
    alt: "Starhoreca temperature-controlled delivery fleet ready for scheduled kitchen deliveries",
    sortOrder: 0,
    isActive: true,
  },
  {
    id: "hero-chef-quality",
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
    id: "hero-multi-outlet",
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

export const QUALITY_PILLARS: QualityPillar[] = [
  {
    id: "farm-collection",
    stepNumber: "01",
    title: "Farm collection centres",
    subtitle: "Direct harvest sourcing from verified growers",
    description:
      "We partner directly with certified farms and agricultural collectives to source fresh produce right at harvest—reducing transit time, handling damage, and unnecessary middlemen.",
    image: "/images/quality-farm.jpg",
    imageAlt:
      "Freshly harvested vegetables being sorted and crate-graded at a farm collection centre",
    highlights: [
      "Quality and residue screening conducted at collection",
      "Uniform culinary-grade sizing and visual sorting",
      "Pre-cooled field crates dispatched straight to processing",
    ],
    metricValue: "1,800+",
    metricLabel: "Partner Farms",
  },
  {
    id: "food-park",
    stepNumber: "02",
    title: "State-of-the-art food park",
    subtitle: "Hygienic sorting, washing & portioning",
    description:
      "Automated food-grade washing lines, controlled prep zones, and hygienic packaging stations turn freshly sourced ingredients into consistent, kitchen-ready packs.",
    image: "/images/quality-foodpark.jpg",
    imageAlt:
      "Modern food park processing facility with stainless steel grading lines",
    highlights: [
      "Food safety audited processing and packing floors",
      "Batch-level traceability on every packed carton",
      "Protective packaging built to preserve natural freshness",
    ],
    metricValue: "48-Point",
    metricLabel: "QC Checklist",
  },
  {
    id: "compliant-warehouse",
    stepNumber: "03",
    title: "Food safety compliant warehouse",
    subtitle: "Multi-temperature zoned fulfillment hubs",
    description:
      "Dry pantry staples, temperature-sensitive ingredients, chilled dairy, and frozen stock are stored in dedicated, physically separated zones with continuous temperature and humidity monitoring.",
    image: "/images/hero-logistics.jpg",
    imageAlt:
      "Temperature-zoned warehouse dock loading sealed wholesale crates",
    highlights: [
      "Strict First-Expired-First-Out (FEFO) stock rotation",
      "Complete digital batch logs and food safety records",
      "Dedicated, segregated storage bays for every category",
    ],
    metricValue: "99.6%",
    metricLabel: "Order Fill Rate",
  },
  {
    id: "frozen-supply-chain",
    stepNumber: "04",
    title: "Frozen supply chain",
    subtitle: "Unbroken cold-chain transit to your kitchen",
    description:
      "Insulated refrigerated vehicles and temperature-controlled packaging maintain steady chilled and frozen integrity all the way from our warehouse to your receiving door.",
    image: "/images/quality-foodpark.jpg",
    imageAlt:
      "Temperature-verified frozen and chilled supplies handled safely for commercial kitchens",
    highlights: [
      "Continuous temperature monitoring throughout transit",
      "Condition and temperature verification at kitchen handover",
      "Protected texture and quality on every frozen item",
    ],
    metricValue: "-18°C",
    metricLabel: "Locked Cold Integrity",
  },
];

export const SUSTAINABILITY_CARDS: SustainabilityCard[] = [
  {
    id: "sustain-ev-fleet",
    categoryLabel: "CLEAN LOGISTICS",
    title: "Electric Last-Mile Delivery Fleet",
    metric: "42% EV Share",
    description:
      "Over 600 zero-tailpipe-emission electric cargo vans handle dense urban cloud-kitchen and café routes every morning, cutting fleet carbon intensity.",
    image: "/images/hero-logistics.jpg",
    imageAlt: "Starhoreca electric delivery van operating in an urban restaurant corridor",
    impactTag: "2,800+ Tons CO₂ Saved",
  },
  {
    id: "sustain-eco-packaging",
    categoryLabel: "CIRCULAR PACKAGING",
    title: "Compostable & Returnable Crates",
    metric: "100% Reusable Crates",
    description:
      "We replace single-use corrugated cartons with sanitized returnable plastic crates for produce and supply FSC-certified bagasse takeaway boxes.",
    image: "/images/categories/packaging.jpg",
    imageAlt: "Eco-friendly sugarcane bagasse and kraft takeaway meal containers",
    impactTag: "Zero Single-Use Produce Bags",
  },
  {
    id: "sustain-farm-direct",
    categoryLabel: "FAIR FARMER INCOME",
    title: "Direct Farm-to-Kitchen Traceability",
    metric: "1,800+ Partner Farms",
    description:
      "Direct harvest procurement with automated optical grading eliminates 3 layers of intermediaries, lifting farm-gate earnings while cutting transit spoilage.",
    image: "/images/quality-farm.jpg",
    imageAlt: "Direct farm produce inspection at Starhoreca rural collection hub",
    impactTag: "18% Less Food Spoilage",
  },
  {
    id: "sustain-solar-parks",
    categoryLabel: "GREEN COLD CHAIN",
    title: "Solar-Powered Food Parks & Zero Waste",
    metric: "60% Renewable Power",
    description:
      "Rooftop solar arrays power daytime chillers at flagship food parks, while surplus edible-grade produce is routed to community feeding kitchens.",
    image: "/images/quality-foodpark.jpg",
    imageAlt: "Solar-assisted modern Starhoreca food park warehouse",
    impactTag: "100% Surplus Recovery",
  },
];

export const FAQ_CATEGORIES: readonly FaqCategory[] = [
  "About us",
  "Order related",
  "Refund related",
  "Account related",
  "Payment related",
];

