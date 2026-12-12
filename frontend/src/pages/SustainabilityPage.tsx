import { Link } from "react-router-dom";
import {
  ArrowRight,
  CheckCircle2,
  Leaf,
  PackageCheck,
  Recycle,
  Sprout,
  Truck,
} from "lucide-react";
import { SUSTAINABILITY_CARDS } from "../data/catalog";

const CRATE_VS_PLASTIC_COMPARISON = [
  {
    aspect: "Produce Transit Packaging",
    traditional: "Single-use thin polybags & crushed corrugated cartons",
    starhoreca: "100% food-grade sanitized returnable HDPE crates",
  },
  {
    aspect: "Post-Harvest Spoilage",
    traditional: "18–24% bruising and moisture damage across 3 mandi hops",
    starhoreca: "18% lower spoilage via direct farm pre-cooling",
  },
  {
    aspect: "Takeaway Container Footprint",
    traditional: "Virgin petroleum plastic boxes entering landfills",
    starhoreca: "FSC-certified sugarcane bagasse & kraft compostables",
  },
  {
    aspect: "Last-Mile Metro Emissions",
    traditional: "Unscheduled diesel light trucks making partial drops",
    starhoreca: "600+ EV cargo vans on consolidated dawn milk-runs",
  },
] as const;

export function SustainabilityPage() {
  return (
    <div className="bg-m3-surface">
      {/* Hero Banner */}
      <section className="border-b border-m3-outline-variant/50 bg-m3-success-container/35">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
          <div className="grid items-center gap-8 lg:grid-cols-12">
            <div className="lg:col-span-7 space-y-5">
              <div className="inline-flex items-center gap-2 rounded-full bg-m3-success-container px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-m3-on-success-container">
                <Leaf className="h-4 w-4" />
                Starhoreca Clean Supply Commitment
              </div>
              <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-m3-on-surface">
                Greener kitchens through{" "}
                <span className="text-m3-success">
                  circular crates &amp; electric fleets
                </span>
              </h1>
              <p className="max-w-2xl text-base leading-relaxed text-m3-on-surface-variant">
                Modern hospitality shouldn&apos;t generate mountains of single-use
                corrugated waste and diesel exhaust. We pair zero-emission EV
                routes with returnable produce crates and fair direct-farm
                procurement.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  to="/catalogue?category=packaging-material"
                  className="m3-state-layer inline-flex h-11 items-center gap-2 rounded-full bg-m3-success px-6 text-sm font-bold text-white m3-elevation-1"
                >
                  Shop Eco &amp; Bagasse Packaging
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  to="/catalogue"
                  className="m3-state-layer inline-flex h-11 items-center gap-2 rounded-full border border-m3-outline bg-m3-surface-lowest px-6 text-sm font-bold text-m3-on-surface"
                >
                  Browse Full Catalogue
                </Link>
              </div>
            </div>

            <div className="lg:col-span-5 grid grid-cols-2 gap-3.5">
              <div className="rounded-2xl border border-m3-outline-variant/60 bg-m3-surface-lowest p-4 m3-elevation-1">
                <Truck className="h-5 w-5 text-m3-success" />
                <p className="mt-2 font-display text-2xl font-extrabold text-m3-on-surface tabular-nums">
                  600+ EVs
                </p>
                <p className="mt-0.5 text-xs text-m3-on-surface-variant">
                  42% electric urban fleet share
                </p>
              </div>
              <div className="rounded-2xl border border-m3-outline-variant/60 bg-m3-surface-lowest p-4 m3-elevation-1">
                <Recycle className="h-5 w-5 text-m3-success" />
                <p className="mt-2 font-display text-2xl font-extrabold text-m3-on-surface tabular-nums">
                  2,800+ T
                </p>
                <p className="mt-0.5 text-xs text-m3-on-surface-variant">
                  CO₂ emissions avoided yearly
                </p>
              </div>
              <div className="rounded-2xl border border-m3-outline-variant/60 bg-m3-surface-lowest p-4 m3-elevation-1">
                <Sprout className="h-5 w-5 text-m3-success" />
                <p className="mt-2 font-display text-2xl font-extrabold text-m3-on-surface tabular-nums">
                  1,800+
                </p>
                <p className="mt-0.5 text-xs text-m3-on-surface-variant">
                  Direct FPO &amp; farm partners
                </p>
              </div>
              <div className="rounded-2xl border border-m3-outline-variant/60 bg-m3-surface-lowest p-4 m3-elevation-1">
                <PackageCheck className="h-5 w-5 text-m3-success" />
                <p className="mt-2 font-display text-2xl font-extrabold text-m3-on-surface tabular-nums">
                  100%
                </p>
                <p className="mt-0.5 text-xs text-m3-on-surface-variant">
                  Reusable produce crate loop
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Sustainability Cards Grid */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
        <div className="max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-wider text-m3-success">
            4 Sustainability Initiatives
          </p>
          <h2 className="mt-1.5 font-display text-2xl sm:text-3xl font-extrabold text-m3-on-surface">
            Measurable environmental impact across every morning drop
          </h2>
        </div>

        <div className="mt-8 grid gap-6 md:grid-cols-2">
          {SUSTAINABILITY_CARDS.map((card) => (
            <article
              key={card.id}
              className="m3-ease flex flex-col overflow-hidden rounded-[24px] border border-m3-outline-variant/65 bg-m3-surface-lowest m3-elevation-1 transition hover:m3-elevation-2"
            >
              <div className="relative h-56 overflow-hidden bg-m3-success-container/30">
                <img
                  src={card.image}
                  alt={card.imageAlt}
                  className="h-full w-full object-cover"
                />
                <span className="absolute left-4 top-4 rounded-full bg-m3-surface-lowest/95 px-3 py-1 text-xs font-bold text-m3-success m3-elevation-1">
                  {card.metric}
                </span>
              </div>

              <div className="flex flex-1 flex-col justify-between p-6">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-m3-success">
                    {card.categoryLabel}
                  </span>
                  <h3 className="mt-1 font-display text-xl font-bold text-m3-on-surface">
                    {card.title}
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-m3-on-surface-variant">
                    {card.description}
                  </p>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-m3-outline-variant/50 pt-4">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-m3-success-container px-3 py-1 text-xs font-semibold text-m3-on-success-container">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {card.impactTag}
                  </span>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Reusable Crates vs Single-Use Plastic */}
      <section className="border-y border-m3-outline-variant/50 bg-m3-surface-low">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-wider text-m3-success">
              Circular Crate &amp; Packaging Economics
            </p>
            <h2 className="mt-1.5 font-display text-2xl sm:text-3xl font-extrabold text-m3-on-surface">
              Reusable crates &amp; bagasse vs single-use mandi waste
            </h2>
          </div>

          <div className="mt-8 overflow-hidden rounded-[24px] border border-m3-outline-variant/65 bg-m3-surface-lowest m3-elevation-1">
            <div className="grid grid-cols-1 md:grid-cols-3 border-b border-m3-outline-variant/50 bg-m3-surface-low px-5 py-3.5 text-xs font-bold uppercase tracking-wider text-m3-on-surface-variant">
              <div>Supply Chain Stage</div>
              <div className="hidden md:block">Conventional Mandi / Plastic</div>
              <div className="hidden md:block text-m3-success">
                Starhoreca Circular Model
              </div>
            </div>

            <div className="divide-y divide-m3-outline-variant/45">
              {CRATE_VS_PLASTIC_COMPARISON.map((row) => (
                <div
                  key={row.aspect}
                  className="grid grid-cols-1 gap-2 px-5 py-4 md:grid-cols-3 md:gap-4"
                >
                  <div className="font-display text-sm font-bold text-m3-on-surface">
                    {row.aspect}
                  </div>
                  <div className="text-xs text-m3-on-surface-variant">
                    <span className="font-semibold text-m3-error md:hidden">
                      Traditional:{" "}
                    </span>
                    {row.traditional}
                  </div>
                  <div className="flex items-start gap-2 text-xs font-semibold text-m3-success">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{row.starhoreca}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Farmer Direct-Sourcing Impact */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
        <div className="rounded-[28px] bg-m3-success-container/60 p-6 sm:p-10">
          <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-8 space-y-3">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-m3-surface-lowest px-3.5 py-1 text-xs font-bold text-m3-success">
                <Sprout className="h-3.5 w-3.5" />
                Fair Farmer Income + Zero Edible Waste
              </span>
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-m3-on-surface">
                Direct FPO contracts lift farm earnings &amp; eliminate surplus
                landfill waste
              </h2>
              <p className="text-sm leading-relaxed text-m3-on-surface-variant">
                By contracting directly with grower collectives across key
                agricultural growing regions, farmers receive transparent digital
                payouts within 48 hours while kitchens get fresher shelf life.
                Any edible off-spec produce at our solar food parks is donated
                daily to partner community feeding kitchens.
              </p>
            </div>

            <div className="lg:col-span-4 flex flex-col gap-3">
              <Link
                to="/catalogue?category=packaging-material"
                className="m3-state-layer inline-flex h-11 items-center justify-center gap-2 rounded-full bg-m3-success px-6 text-sm font-bold text-white m3-elevation-1"
              >
                Switch to Bagasse Packaging
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/quality"
                className="m3-state-layer inline-flex h-11 items-center justify-center gap-2 rounded-full border border-m3-outline bg-m3-surface-lowest px-6 text-sm font-bold text-m3-on-surface"
              >
                Explore Food Safety Standards
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
