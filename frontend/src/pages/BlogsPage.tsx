import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Search,
  Tag,
  X,
} from "lucide-react";

type BlogCategory =
  | "All Insights"
  | "Cold Chain"
  | "Waste Reduction"
  | "Menu & AOV"
  | "GST & Finance"
  | "Packaging";

interface BlogArticle {
  id: string;
  title: string;
  category: Exclude<BlogCategory, "All Insights">;
  readTime: string;
  publishedAt: string;
  author: string;
  authorRole: string;
  excerpt: string;
  impactStat: string;
  image: string;
  imageAlt: string;
  catalogueLink: string;
  catalogueLabel: string;
  paragraphs: string[];
  checklist: string[];
}

const BLOG_CATEGORIES: readonly BlogCategory[] = [
  "All Insights",
  "Cold Chain",
  "Waste Reduction",
  "Menu & AOV",
  "GST & Finance",
  "Packaging",
];

const BLOG_ARTICLES: BlogArticle[] = [
  {
    id: "cold-chain-receiving-discipline",
    title:
      "Zero-Thaw Discipline: Managing 0–4°C & -18°C Receiving in High-Volume Kitchens",
    category: "Cold Chain",
    readTime: "5 min read",
    publishedAt: "Nov 18, 2026",
    author: "Dr. Meenakshi Nair",
    authorRole: "Head of Food Safety, Starhoreca",
    excerpt:
      "Why a 20-minute ambient wait at your kitchen loading bay ruins mozzarella stretch, whipping cream overrun, and IQF protein shelf life.",
    impactStat: "Up to 2x longer chilled shelf life",
    image: "/images/hero-logistics.jpg",
    imageAlt: "Temperature-controlled Starhoreca fleet unloading chilled crates",
    catalogueLink: "/catalogue?category=fresh-dairy",
    catalogueLabel: "Browse 0–4°C Fresh Dairy",
    paragraphs: [
      "Most food spoilage doesn't happen inside your walk-in chiller—it begins during the 20 to 40 minutes crates sit on a warm receiving ramp while morning staff count invoices. For high-fat dairy like 25% cooking cream, malai paneer, and cultured butter, even brief thermal spikes trigger whey separation and surface condensation.",
      "Establish a strict 'Cold-First Handover' SOP: inspect and shift -18°C IQF items (fries, chicken breasts, frozen croissant dough) straight into the deep freezer within 4 minutes of reefer door opening, followed immediately by 0–4°C dairy and hydroponic greens.",
      "With Starhoreca's pre-sorted split-temperature dispatch and digital temperature verification at handover, multi-outlet brands eliminate guesswork and cut chilled rejection claims by over 70%.",
    ],
    checklist: [
      "Keep an infrared probe thermometer beside your receiving register.",
      "Verify -18°C core integrity before signing off IQF fries and proteins.",
      "Slot newly arrived malai paneer and cream behind yesterday's FEFO stock.",
    ],
  },
  {
    id: "optical-graded-produce-waste",
    title:
      "Cut Kitchen Prep Spoilage by 18% Using Optical-Graded Produce & FEFO Slotting",
    category: "Waste Reduction",
    readTime: "4 min read",
    publishedAt: "Nov 12, 2026",
    author: "Chef Kabir Malhotra",
    authorRole: "Culinary Advisor, Delhi NCR",
    excerpt:
      "Unstandardized mandi sacks hide bruised onions, watery tomatoes, and trim waste. Here is how calibrated produce specs protect gross margins.",
    impactStat: "18% lower prep trim loss",
    image: "/images/quality-farm.jpg",
    imageAlt: "Optical-graded vegetables sorted into clean reusable crates",
    catalogueLink: "/catalogue?category=fruits-vegetables",
    catalogueLabel: "Shop Graded Produce",
    paragraphs: [
      "When kitchens buy ungraded 50 kg mandi sacks, cooks typically discard 12% to 18% to rot, undersized bulbs, or transit crushing inside thin gunny bags. That invisible shrinkage quietly inflates your real cost per kilogram well past wholesale rate cards.",
      "Switching to 50–65mm calibrated red onions and firm Grade-A gravy tomatoes delivered in ventilated HDPE crates gives prep stations predictable peeling speed and higher puree yield per batch.",
      "Pair graded incoming crates with color-coded day-dot stickers and 2-day rolling par levels so your walk-in stays lean without risking weekend dinner stockouts.",
    ],
    checklist: [
      "Measure usable peeled yield once a week instead of only invoice ₹/kg.",
      "Move leafy herbs like coriander and mint into perforated chilled bins.",
      "Schedule consistent par-level replenishments tailored to your prep volume.",
    ],
  },
  {
    id: "menu-addons-higher-aov",
    title:
      "Engineering High-Margin Sides & Menu Add-ons That Lift Delivery AOV by 22%",
    category: "Menu & AOV",
    readTime: "6 min read",
    publishedAt: "Nov 04, 2026",
    author: "Rohan Hegde",
    authorRole: "QSR Procurement Strategist",
    excerpt:
      "How cloud kitchens and cafés pair coated 9mm fries, steamed momos, and peri-peri fries bowls with zero extra prep headcount.",
    impactStat: "+22% average aggregator ticket",
    image: "/images/scenes/hero-kitchen.jpg",
    imageAlt: "Commercial kitchen line preparing high-margin menu add-on sides",
    catalogueLink: "/catalogue?category=menu-add-ons",
    catalogueLabel: "Explore Menu Add-ons",
    paragraphs: [
      "Aggregator commissions and packaging fixed costs punish single-entree delivery tickets. The fastest lever to expand kitchen contribution margin is attaching a crisp, travel-proof side or starter that cooks in under 3 minutes from frozen.",
      "Coated 9mm French fries hold crunch inside vented kraft boxes for 35 minutes of rider transit, while 50-piece Darjeeling veg momo trays and IQF herb chicken bites require zero marination labor during peak Friday dinner rushes.",
      "Bundle these add-ons into 'Meal Upgrades' or ₹99–₹149 checkout nudges—unlocking slab-tier wholesale pricing on Starhoreca while boosting customer repeat rate.",
    ],
    checklist: [
      "Audit your top 5 main dishes and pair each with a 1-click frozen side.",
      "Use coated fries & peri-peri sprinklers to preserve crispness on delivery.",
      "Buy 5+ pack slabs to unlock Best Rate wholesale pricing.",
    ],
  },
  {
    id: "gst-itc-optimization-horeca",
    title:
      "The CFO's Guide to 100% GST Input Tax Credit Reconciliation on Kitchen Procurement",
    category: "GST & Finance",
    readTime: "5 min read",
    publishedAt: "Oct 27, 2026",
    author: "Siddharth Verma, CA",
    authorRole: "HoReCa Finance & Tax Consultant",
    excerpt:
      "Stop losing working capital to fragmented cash mandi slips. Consolidate dairy, oils, sauces, and packaging onto clean HSN-coded GST invoices.",
    impactStat: "100% ITC invoice traceability",
    image: "/images/quality-foodpark.jpg",
    imageAlt: "Automated Starhoreca fulfillment center generating GST-compliant dispatches",
    catalogueLink: "/catalogue?category=edible-oils",
    catalogueLabel: "Browse Bulk Pantry & Oils",
    paragraphs: [
      "Restaurants operating under standard 5% GST vs ITC-eligible models (hotels above tariff thresholds, banquet caterers, corporate canteens, and B2B commissaries) lose substantial cash whenever local vendors deliver on hand-written kacha bills.",
      "Even for 5% non-ITC outlets, clean HSN-wise digital purchase records simplify vendor audits, eliminate cash leakage at branch level, and make Net-15 working capital credit lines easy to underwrite.",
      "Replacing 20+ fragmented cash suppliers with a single consolidated B2B GST invoice per delivery reduces month-end accounting close from 6 days to under 2 hours.",
    ],
    checklist: [
      "Verify outlet GSTIN mapping in your Starhoreca partner profile.",
      "Reconcile weight variances via automated digital Credit Notes within 24h.",
      "Separate 12–18% GST packaging & equipment invoices cleanly for asset records.",
    ],
  },
  {
    id: "dairy-cheese-stretch-consistency",
    title:
      "Why Moisture & Stretch Specs in Mozzarella and Paneer Make or Break Repeat Orders",
    category: "Cold Chain",
    readTime: "4 min read",
    publishedAt: "Oct 19, 2026",
    author: "Ananya Deshmukh",
    authorRole: "Founder, Bakehouse Atelier",
    excerpt:
      "How 100% pure diced mozzarella and non-crumble malai paneer stop oily pizza pooling and broken makhani gravies.",
    impactStat: "99.6% melt & yield consistency",
    image: "/images/scenes/hero-kitchen.jpg",
    imageAlt: "Fresh culinary dairy and stretch-tested mozzarella prep station",
    catalogueLink: "/catalogue?category=butter-cheese-more",
    catalogueLabel: "Shop Butter & Cheese",
    paragraphs: [
      "Nothing damages pizzeria ratings faster than analogue cheese blends that oil-off inside delivery boxes or rubberize within 10 minutes. Similarly, high-moisture loose paneer crumbles in tandoor skewers and turns chewy during reheating.",
      "Specifying 100% pure milk-fat diced mozzarella and vacuum-packed high-yield malai paneer ensures uniform browning, clean stretch, and reliable portion costing across every shift.",
      "Store diced mozzarella frozen until 12 hours before service, thaw gently at +4°C in covered GN pans, and keep paneer sealed until prep to retain tender mouthfeel.",
    ],
    checklist: [
      "Standardize gram portion scoops per pizza size and kebab skewer.",
      "Thaw diced mozzarella in +4°C chiller rather than at room temperature.",
      "Maintain 1–2 safety backup packs in chilled storage for peak demand.",
    ],
  },
  {
    id: "eco-packaging-bagasse-switch",
    title:
      "Transitioning Cloud Kitchens from Plastic to Bagasse Without Leaking Gravies",
    category: "Packaging",
    readTime: "5 min read",
    publishedAt: "Oct 08, 2026",
    author: "Nikhil Bansal",
    authorRole: "Packaging Engineering Lead",
    excerpt:
      "Selecting the right GSM sugarcane bagasse 3-CP thalis, vented kraft bowls, and snap-lock lids for hot Indian curries.",
    impactStat: "Zero plastic surcharge & spill-free transit",
    image: "/images/categories/packaging.jpg",
    imageAlt: "Compostable sugarcane bagasse trays and kraft paper takeaway boxes",
    catalogueLink: "/catalogue?category=packaging-material",
    catalogueLabel: "Explore Eco Packaging",
    paragraphs: [
      "Diners increasingly penalize brands that pack steaming curries in flimsy single-use plastic, yet operators rightly worry about soggy lids and spilled dal makhani on two-wheeler deliveries.",
      "High-density pressed sugarcane bagasse trays paired with moisture-barrier kraft meal boxes handle 95°C hot food cleanly while eliminating condensation sogginess on crispy starters.",
      "Order sample packs across 750 ml kraft bowls and 3-compartment bagasse thalis in one wholesale PO so your dine-in and delivery teams test lid snap-fit before bulk rollout.",
    ],
    checklist: [
      "Match hot liquid gravies with tight-lock rim lids or inner food-grade seals.",
      "Use vented kraft boxes for fries, momos, and fried chicken bites.",
      "Showcase 'Plastic-Free Eco Packaging' on your delivery aggregator menu.",
    ],
  },
];

export function BlogsPage() {
  const [selectedCategory, setSelectedCategory] =
    useState<BlogCategory>("All Insights");
  const [searchTerm, setSearchTerm] = useState("");
  const [activeArticle, setActiveArticle] = useState<BlogArticle | null>(null);

  useEffect(() => {
    if (!activeArticle) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setActiveArticle(null);
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [activeArticle]);

  const filteredArticles = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return BLOG_ARTICLES.filter((article) => {
      if (
        selectedCategory !== "All Insights" &&
        article.category !== selectedCategory
      ) {
        return false;
      }
      if (!q) {
        return true;
      }
      return (
        article.title.toLowerCase().includes(q) ||
        article.excerpt.toLowerCase().includes(q) ||
        article.category.toLowerCase().includes(q) ||
        article.author.toLowerCase().includes(q)
      );
    });
  }, [selectedCategory, searchTerm]);

  const featuredArticle = filteredArticles[0] ?? null;
  const remainingArticles = filteredArticles.slice(1);

  return (
    <div className="min-h-screen bg-m3-surface">
      {/* Header */}
      <section className="border-b border-m3-outline-variant/50 bg-m3-surface-low">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-m3-primary-container px-3 py-1 text-xs font-bold uppercase tracking-wider text-m3-on-primary-container">
                <BookOpen className="h-3.5 w-3.5" />
                HoReCa Insights &amp; Kitchen Playbooks
              </div>
              <h1 className="mt-2.5 font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-m3-on-surface">
                Smarter culinary procurement &amp; kitchen operations
              </h1>
              <p className="mt-2 text-sm sm:text-base text-m3-on-surface-variant">
                Field-tested guides on cold-chain receiving, produce yield, menu
                add-on margins, GST ITC compliance, and sustainable packaging.
              </p>
            </div>

            <div className="relative w-full lg:w-80">
              <label htmlFor="blog-search" className="sr-only">
                Search kitchen insights
              </label>
              <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-m3-on-surface-variant" />
              <input
                id="blog-search"
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search playbooks (e.g. GST, cold chain)..."
                className="h-11 w-full rounded-full border border-transparent bg-m3-surface-container pl-10 pr-8 text-sm text-m3-on-surface placeholder:text-m3-on-surface-variant/75 focus:border-m3-outline-variant focus:bg-m3-surface-lowest focus:outline-none"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm("")}
                  aria-label="Clear blog search"
                  className="absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer text-m3-on-surface-variant hover:text-m3-on-surface"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          {/* M3 Filter Chips */}
          <div className="no-scrollbar mt-6 flex items-center gap-2 overflow-x-auto pb-1">
            {BLOG_CATEGORIES.map((category) => (
              <button
                key={category}
                type="button"
                onClick={() => setSelectedCategory(category)}
                className={`m3-state-layer inline-flex h-8 shrink-0 cursor-pointer items-center rounded-lg border px-3.5 text-xs font-semibold transition ${
                  selectedCategory === category
                    ? "border-transparent bg-m3-secondary-container text-m3-on-secondary-container"
                    : "border-m3-outline-variant bg-m3-surface-lowest text-m3-on-surface-variant hover:text-m3-on-surface"
                }`}
              >
                {category}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Articles Section */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        {filteredArticles.length === 0 ? (
          <div className="rounded-[28px] border border-m3-outline-variant/65 bg-m3-surface-lowest p-10 text-center m3-elevation-1">
            <h2 className="font-display text-lg font-bold text-m3-on-surface">
              No insights matched your search
            </h2>
            <p className="mt-1 text-sm text-m3-on-surface-variant">
              Try resetting the topic filter or searching for another kitchen
              operations topic.
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedCategory("All Insights");
                setSearchTerm("");
              }}
              className="m3-state-layer mt-4 h-10 cursor-pointer rounded-full bg-m3-primary px-6 text-xs font-bold text-m3-on-primary"
            >
              Show All Articles
            </button>
          </div>
        ) : (
          <div className="space-y-8">
            {/* Featured Lead Article */}
            {featuredArticle && (
              <article className="grid overflow-hidden rounded-[28px] border border-m3-outline-variant/65 bg-m3-surface-lowest m3-elevation-1 lg:grid-cols-12">
                <div className="relative h-64 lg:h-auto lg:col-span-5 bg-m3-surface-low">
                  <img
                    src={featuredArticle.image}
                    alt={featuredArticle.imageAlt}
                    className="h-full w-full object-cover"
                  />
                  <span className="absolute left-4 top-4 rounded-full bg-m3-primary px-3 py-1 text-[11px] font-bold text-m3-on-primary">
                    Featured Guide
                  </span>
                </div>

                <div className="flex flex-col justify-between p-6 sm:p-8 lg:col-span-7">
                  <div>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-m3-on-surface-variant">
                      <span className="inline-flex items-center gap-1 rounded-full bg-m3-tertiary-container px-2.5 py-0.5 font-bold text-m3-on-tertiary-container">
                        <Tag className="h-3 w-3" />
                        {featuredArticle.category}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" />
                        {featuredArticle.readTime}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5" />
                        {featuredArticle.publishedAt}
                      </span>
                    </div>

                    <h2 className="mt-3 font-display text-2xl sm:text-3xl font-extrabold leading-snug text-m3-on-surface">
                      {featuredArticle.title}
                    </h2>
                    <p className="mt-3 text-sm leading-relaxed text-m3-on-surface-variant">
                      {featuredArticle.excerpt}
                    </p>

                    <div className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-m3-success-container px-3.5 py-1.5 text-xs font-semibold text-m3-on-success-container">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Impact: {featuredArticle.impactStat}
                    </div>
                  </div>

                  <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-m3-outline-variant/50 pt-5">
                    <div>
                      <p className="text-xs font-bold text-m3-on-surface">
                        {featuredArticle.author}
                      </p>
                      <p className="text-[11px] text-m3-on-surface-variant">
                        {featuredArticle.authorRole}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => setActiveArticle(featuredArticle)}
                      className="m3-state-layer inline-flex h-10 cursor-pointer items-center gap-2 rounded-full bg-m3-primary px-5 text-xs font-bold text-m3-on-primary"
                    >
                      Read Playbook
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            )}

            {/* Remaining Grid */}
            {remainingArticles.length > 0 && (
              <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                {remainingArticles.map((article) => (
                  <article
                    key={article.id}
                    className="m3-ease flex flex-col overflow-hidden rounded-[24px] border border-m3-outline-variant/65 bg-m3-surface-lowest m3-elevation-1 transition hover:m3-elevation-2"
                  >
                    <div className="relative h-48 overflow-hidden bg-m3-surface-low">
                      <img
                        src={article.image}
                        alt={article.imageAlt}
                        className="h-full w-full object-cover"
                      />
                      <span className="absolute left-3.5 top-3.5 rounded-full bg-m3-surface-lowest/95 px-2.5 py-1 text-[11px] font-bold text-m3-primary m3-elevation-1">
                        {article.category}
                      </span>
                    </div>

                    <div className="flex flex-1 flex-col justify-between p-5">
                      <div>
                        <div className="flex items-center gap-3 text-[11px] text-m3-on-surface-variant">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            {article.readTime}
                          </span>
                          <span>•</span>
                          <span>{article.publishedAt}</span>
                        </div>

                        <h3 className="mt-2 font-display text-lg font-bold leading-snug text-m3-on-surface">
                          {article.title}
                        </h3>
                        <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-m3-on-surface-variant">
                          {article.excerpt}
                        </p>
                      </div>

                      <div className="mt-5 flex items-center justify-between border-t border-m3-outline-variant/50 pt-4">
                        <span className="text-[11px] font-semibold text-m3-success">
                          {article.impactStat}
                        </span>
                        <button
                          type="button"
                          onClick={() => setActiveArticle(article)}
                          className="inline-flex cursor-pointer items-center gap-1 text-xs font-bold text-m3-primary hover:underline"
                        >
                          Read Article
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* M3 Article Reader Dialog */}
      {activeArticle && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="article-modal-title"
        >
          <div
            className="fixed inset-0 bg-[#0B1F3A]/45 backdrop-blur-[2px]"
            onClick={() => setActiveArticle(null)}
            aria-hidden="true"
          />

          <article className="relative z-10 flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-[28px] border border-m3-outline-variant/60 bg-m3-surface-lowest m3-elevation-4 sm:rounded-[28px]">
            <header className="flex items-start justify-between gap-4 border-b border-m3-outline-variant/50 bg-m3-surface-low px-6 py-4">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-m3-on-surface-variant">
                  <span className="rounded-full bg-m3-primary-container px-2.5 py-0.5 font-bold text-m3-on-primary-container">
                    {activeArticle.category}
                  </span>
                  <span>{activeArticle.readTime}</span>
                  <span>•</span>
                  <span>{activeArticle.publishedAt}</span>
                </div>
                <h2
                  id="article-modal-title"
                  className="mt-1.5 font-display text-lg sm:text-xl font-extrabold text-m3-on-surface"
                >
                  {activeArticle.title}
                </h2>
              </div>

              <button
                type="button"
                onClick={() => setActiveArticle(null)}
                aria-label="Close article reader"
                className="m3-state-layer flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-m3-on-surface-variant"
              >
                <X className="h-5 w-5" />
              </button>
            </header>

            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
              <div className="overflow-hidden rounded-2xl border border-m3-outline-variant/50 h-48 bg-m3-surface-low">
                <img
                  src={activeArticle.image}
                  alt={activeArticle.imageAlt}
                  className="h-full w-full object-cover"
                />
              </div>

              <div className="flex items-center justify-between rounded-2xl bg-m3-surface-low px-4 py-3 text-xs">
                <div>
                  <span className="font-bold text-m3-on-surface">
                    {activeArticle.author}
                  </span>{" "}
                  <span className="text-m3-on-surface-variant">
                    — {activeArticle.authorRole}
                  </span>
                </div>
                <span className="font-bold text-m3-success">
                  {activeArticle.impactStat}
                </span>
              </div>

              <div className="space-y-3.5 text-sm leading-relaxed text-m3-on-surface-variant">
                {activeArticle.paragraphs.map((paragraph, idx) => (
                  <p key={idx}>{paragraph}</p>
                ))}
              </div>

              <div className="rounded-2xl bg-m3-success-container p-4 space-y-2.5 text-m3-on-success-container">
                <h3 className="font-display text-sm font-bold">
                  Kitchen Operator Checklist
                </h3>
                <ul className="space-y-2">
                  {activeArticle.checklist.map((item) => (
                    <li
                      key={item}
                      className="flex items-start gap-2 text-xs font-medium"
                    >
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-m3-outline-variant/50 bg-m3-surface-low px-6 py-4">
              <button
                type="button"
                onClick={() => setActiveArticle(null)}
                className="m3-state-layer h-10 cursor-pointer rounded-full border border-m3-outline px-5 text-xs font-bold text-m3-primary"
              >
                Close Reader
              </button>
              <Link
                to={activeArticle.catalogueLink}
                onClick={() => setActiveArticle(null)}
                className="m3-state-layer inline-flex h-10 items-center gap-2 rounded-full bg-m3-primary px-5 text-xs font-bold text-m3-on-primary"
              >
                {activeArticle.catalogueLabel}
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </footer>
          </article>
        </div>
      )}
    </div>
  );
}
