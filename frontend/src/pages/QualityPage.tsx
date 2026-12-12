import { Link } from "react-router-dom";
import {
  ArrowRight,
  Award,
  CheckCircle2,
  PackageCheck,
  ScanLine,
  ShieldCheck,
  Thermometer,
  ThermometerSnowflake,
} from "lucide-react";
import { QUALITY_PILLARS } from "../data/catalog";

const TEMPERATURE_ZONES = [
  {
    id: "zone-frozen",
    zoneName: "Deep Frozen IQF",
    range: "-18°C to -22°C",
    skus: "Fries, IQF chicken, seafood, croissant doughs",
    compliance: "99.9% zero-thaw SLA",
    accentBg: "bg-[#EFF6FF]",
    accentBorder: "border-[#BFDBFE]",
    accentText: "text-[#1E40AF]",
  },
  {
    id: "zone-chilled",
    zoneName: "Fresh Dairy & Produce",
    range: "0°C to +4°C",
    skus: "Malai paneer, cooking cream, curd, hydroponic greens",
    compliance: "60s IoT thermal logging",
    accentBg: "bg-[#F0FDF4]",
    accentBorder: "border-[#BBF7D0]",
    accentText: "text-[#166534]",
  },
  {
    id: "zone-confection",
    zoneName: "Climate Controlled",
    range: "+16°C to +18°C",
    skus: "55% couverture slabs, spices, specialty sauces",
    compliance: "45–55% RH humidity lock",
    accentBg: "bg-[#F4F7FB]",
    accentBorder: "border-[#DCE3EE]",
    accentText: "text-[#0B1F3A]",
  },
  {
    id: "zone-ambient",
    zoneName: "Dry Staples & Oils",
    range: "+20°C to +25°C",
    skus: "1121 basmati, 15 L sunflower tins, eco packaging",
    compliance: "FEFO automated slotting",
    accentBg: "bg-[#FFFBEB]",
    accentBorder: "border-[#FDE68A]",
    accentText: "text-[#92400E]",
  },
] as const;

const TRACEABILITY_STEPS = [
  {
    step: "01",
    title: "Harvest Lot & MRL Screen",
    detail:
      "Every farm lot receives a harvest ID at collection centres and passes rapid pesticide-residue & Brix checks.",
  },
  {
    step: "02",
    title: "Ozone Wash & Optical Grading",
    detail:
      "Automated food-park lines sort produce by caliber and moisture while applying food-safe sanitation.",
  },
  {
    step: "03",
    title: "FEFO Thermal Warehouse",
    detail:
      "Veg and non-veg zones stay physically isolated with automated First-Expired-First-Out dispatch rotation.",
  },
  {
    step: "04",
    title: "Digital Handover Sign-Off",
    detail:
      "Reefer telemetry and crate QR codes travel to your kitchen door, backed by a 12-hour instant credit guarantee.",
  },
] as const;

export function QualityPage() {
  return (
    <div className="bg-m3-surface">
      {/* Hero */}
      <section className="border-b border-m3-outline-variant/50 bg-m3-surface-low">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
          <div className="grid items-center gap-8 lg:grid-cols-12">
            <div className="lg:col-span-7 space-y-5">
              <div className="inline-flex items-center gap-2 rounded-full bg-m3-primary-container px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-m3-on-primary-container">
                <ShieldCheck className="h-4 w-4" />
                ISO 22000 • HACCP • FSSAI Certified Chain
              </div>
              <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-m3-on-surface">
                Farm-to-pass quality with{" "}
                <span className="text-m3-primary">zero cold-chain breaks</span>
              </h1>
              <p className="max-w-2xl text-base leading-relaxed text-m3-on-surface-variant">
                From 1,800+ partner farms to temperature-zoned food parks and
                dual-chamber reefer trucks, every ingredient arrives at your
                receiving bay chef-graded, lab-checked, and batch-traceable.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  to="/catalogue?category=fruits-vegetables"
                  className="m3-state-layer inline-flex h-11 items-center gap-2 rounded-full bg-m3-primary px-6 text-sm font-bold text-m3-on-primary m3-elevation-1"
                >
                  Browse Fresh Produce &amp; Dairy
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  to="/catalogue"
                  className="m3-state-layer inline-flex h-11 items-center gap-2 rounded-full border border-m3-outline bg-m3-surface-lowest px-6 text-sm font-bold text-m3-primary"
                >
                  Explore Full Catalogue
                </Link>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="grid grid-cols-2 gap-3.5">
                <div className="rounded-2xl border border-m3-outline-variant/65 bg-m3-surface-lowest p-4 m3-elevation-1">
                  <p className="font-display text-2xl sm:text-3xl font-extrabold text-m3-primary tabular-nums">
                    48-Point
                  </p>
                  <p className="mt-1 text-xs font-semibold text-m3-on-surface">
                    Incoming QC Audit
                  </p>
                  <p className="mt-0.5 text-[11px] text-m3-on-surface-variant">
                    Size, Brix, moisture &amp; temp
                  </p>
                </div>
                <div className="rounded-2xl border border-m3-outline-variant/65 bg-m3-surface-lowest p-4 m3-elevation-1">
                  <p className="font-display text-2xl sm:text-3xl font-extrabold text-m3-success tabular-nums">
                    99.6%
                  </p>
                  <p className="mt-1 text-xs font-semibold text-m3-on-surface">
                    Order Fill Rate
                  </p>
                  <p className="mt-0.5 text-[11px] text-m3-on-surface-variant">
                    FEFO slotted fulfillment
                  </p>
                </div>
                <div className="rounded-2xl border border-m3-outline-variant/65 bg-m3-surface-lowest p-4 m3-elevation-1">
                  <p className="font-display text-2xl sm:text-3xl font-extrabold text-m3-on-surface tabular-nums">
                    0–4°C
                  </p>
                  <p className="mt-1 text-xs font-semibold text-m3-on-surface">
                    Chilled Integrity
                  </p>
                  <p className="mt-0.5 text-[11px] text-m3-on-surface-variant">
                    Dairy, greens &amp; fresh cuts
                  </p>
                </div>
                <div className="rounded-2xl border border-m3-outline-variant/65 bg-m3-surface-lowest p-4 m3-elevation-1">
                  <p className="font-display text-2xl sm:text-3xl font-extrabold text-[#1E40AF] tabular-nums">
                    -18°C
                  </p>
                  <p className="mt-1 text-xs font-semibold text-m3-on-surface">
                    Locked IQF Transit
                  </p>
                  <p className="mt-0.5 text-[11px] text-m3-on-surface-variant">
                    Zero freezer burn or thaw
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4 Quality Pillars Detailed Grid */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
        <div className="max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-wider text-m3-primary">
            The 4-Stage Quality Architecture
          </p>
          <h2 className="mt-1.5 font-display text-2xl sm:text-3xl font-extrabold text-m3-on-surface">
            Built to protect kitchen consistency at scale
          </h2>
        </div>

        <div className="mt-8 grid gap-6 md:grid-cols-2">
          {QUALITY_PILLARS.map((pillar) => (
            <article
              key={pillar.id}
              className="m3-ease flex flex-col overflow-hidden rounded-[24px] border border-m3-outline-variant/65 bg-m3-surface-lowest m3-elevation-1 transition hover:m3-elevation-2"
            >
              <div className="relative h-56 overflow-hidden bg-m3-surface-low">
                <img
                  src={pillar.image}
                  alt={pillar.imageAlt}
                  className="h-full w-full object-cover"
                />
                <div className="absolute left-4 top-4 inline-flex items-center gap-2 rounded-full bg-m3-surface-lowest/95 px-3 py-1 text-xs font-bold text-m3-on-surface m3-elevation-1">
                  <span className="text-m3-primary">{pillar.stepNumber}</span>
                  <span>{pillar.metricValue}</span>
                  <span className="font-medium text-m3-on-surface-variant">
                    {pillar.metricLabel}
                  </span>
                </div>
              </div>

              <div className="flex flex-1 flex-col p-6">
                <p className="text-xs font-semibold uppercase tracking-wide text-m3-primary">
                  {pillar.subtitle}
                </p>
                <h3 className="mt-1 font-display text-xl font-bold text-m3-on-surface">
                  {pillar.title}
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-m3-on-surface-variant">
                  {pillar.description}
                </p>

                <ul className="mt-4 space-y-2 border-t border-m3-outline-variant/50 pt-4">
                  {pillar.highlights.map((item) => (
                    <li
                      key={item}
                      className="flex items-start gap-2 text-xs font-medium text-m3-on-surface"
                    >
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-m3-success" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* ISO 22000 / HACCP Cold-Chain Telemetry */}
      <section className="border-y border-m3-outline-variant/50 bg-m3-surface-low">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#1E40AF]">
                <ThermometerSnowflake className="h-4 w-4" />
                ISO 22000 &amp; HACCP Cold-Chain Telemetry
              </div>
              <h2 className="mt-1.5 font-display text-2xl sm:text-3xl font-extrabold text-m3-on-surface">
                Four segregated thermal zones across every hub
              </h2>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-m3-outline-variant/65 bg-m3-surface-lowest px-3.5 py-1.5 text-xs font-semibold text-m3-on-surface">
              <Thermometer className="h-4 w-4 text-m3-primary" />
              Live IoT sensors audited every 60 seconds
            </span>
          </div>

          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {TEMPERATURE_ZONES.map((zone) => (
              <div
                key={zone.id}
                className="rounded-2xl border border-m3-outline-variant/65 bg-m3-surface-lowest p-5 m3-elevation-1"
              >
                <span
                  className={`inline-block rounded-full ${zone.accentBg} px-3 py-1 text-xs font-bold ${zone.accentText} tabular-nums`}
                >
                  {zone.range}
                </span>
                <h3 className="mt-3 font-display text-base font-bold text-m3-on-surface">
                  {zone.zoneName}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-m3-on-surface-variant">
                  {zone.skus}
                </p>
                <div className="mt-4 border-t border-m3-outline-variant/50 pt-3 text-[11px] font-semibold text-m3-on-surface">
                  {zone.compliance}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Farm-to-Kitchen Traceability */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
        <div className="rounded-[28px] border border-m3-outline-variant/65 bg-m3-surface-lowest p-6 sm:p-10 m3-elevation-1">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-m3-primary">
                <ScanLine className="h-4 w-4" />
                Digital Lot Traceability
              </div>
              <h2 className="mt-1 font-display text-2xl font-extrabold text-m3-on-surface">
                Every carton traced from harvest lot to receiving dock
              </h2>
            </div>
            <div className="inline-flex items-center gap-2 rounded-full bg-m3-success-container px-4 py-2 text-xs font-bold text-m3-on-success-container">
              <Award className="h-4 w-4" />
              12-Hour Instant Credit Guarantee on QC Claims
            </div>
          </div>

          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {TRACEABILITY_STEPS.map((item) => (
              <div
                key={item.step}
                className="rounded-2xl border border-m3-outline-variant/50 bg-m3-surface-low p-5"
              >
                <span className="font-display text-2xl font-extrabold text-m3-primary">
                  {item.step}
                </span>
                <h3 className="mt-2 font-display text-sm font-bold text-m3-on-surface">
                  {item.title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-m3-on-surface-variant">
                  {item.detail}
                </p>
              </div>
            ))}
          </div>

          {/* CTA strip */}
          <div className="mt-8 flex flex-col gap-4 rounded-2xl bg-m3-secondary-container/50 p-6 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="font-display text-lg font-bold text-m3-on-surface">
                Ready to inspect Starhoreca quality in your kitchen?
              </h3>
              <p className="mt-1 text-xs sm:text-sm text-m3-on-surface-variant">
                Order fresh dairy, graded produce, or IQF proteins with zero
                minimum carton lock-in.
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <Link
                to="/catalogue?category=fresh-dairy"
                className="m3-state-layer inline-flex h-10 items-center gap-1.5 rounded-full bg-m3-primary px-5 text-xs font-bold text-m3-on-primary"
              >
                <PackageCheck className="h-4 w-4" />
                Shop Fresh Dairy
              </Link>
              <Link
                to="/catalogue?category=fruits-vegetables"
                className="m3-state-layer inline-flex h-10 items-center gap-1.5 rounded-full border border-m3-outline bg-m3-surface-lowest px-5 text-xs font-bold text-m3-primary"
              >
                Shop Graded Produce
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
