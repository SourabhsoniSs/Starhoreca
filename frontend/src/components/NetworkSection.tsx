const SELLER_BRANDS = [
  { name: "Amul", category: "Dairy & Cheese", tone: "text-m3-primary" },
  { name: "Milky Mist", category: "Paneer & Curd", tone: "text-[#1E40AF]" },
  { name: "McCain", category: "Menu Add-ons", tone: "text-m3-tertiary" },
  { name: "Veeba", category: "Sauces & Dips", tone: "text-m3-primary" },
  { name: "Farm Direct", category: "Fresh Produce", tone: "text-m3-success" },
] as const;

const PARTNER_CHANNELS = [
  { name: "Fine Dining", subtitle: "Fresh & Imported" },
  { name: "QSR Chains", subtitle: "Multi-Outlet SKUs" },
  { name: "Cloud Kitchens", subtitle: "Daily Prep Packs" },
  { name: "Hotels & Resorts", subtitle: "Banquet Volumes" },
  { name: "Cafés & Bakeries", subtitle: "Dairy & Chocolate" },
] as const;

const FLOW_NODE_YS = [34, 117, 200, 283, 366];

export function NetworkSection() {
  return (
    <section
      aria-labelledby="network-section-heading"
      className="bg-m3-surface py-14 sm:py-18"
    >
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10">
        <div className="mx-auto max-w-2xl text-center">
          <h2
            id="network-section-heading"
            className="font-display text-2xl font-bold tracking-tight text-m3-primary sm:text-4xl"
          >
            Building a wide network of
          </h2>
          <p className="mt-2 text-sm font-medium tracking-wide text-m3-on-surface-variant sm:text-base">
            &mdash; Trusted brands &amp; kitchens &mdash;
          </p>
        </div>

        <div className="mt-10 sm:mt-14">
          <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-[minmax(260px,360px)_1fr_220px_1fr_minmax(260px,360px)] lg:gap-0">
            {/* Left: Supplier Brands */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:flex lg:h-[400px] lg:flex-col lg:justify-between lg:gap-0">
              {SELLER_BRANDS.map((brand) => (
                <div
                  key={brand.name}
                  className="m3-ease flex h-[68px] w-full items-center justify-between gap-3 rounded-2xl border border-m3-outline-variant/65 bg-m3-surface-lowest px-5 m3-elevation-1 transition hover:border-m3-primary/35 hover:m3-elevation-2"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-m3-primary" aria-hidden="true" />
                    <span className={`text-sm font-bold tracking-tight sm:text-base ${brand.tone}`}>
                      {brand.name}
                    </span>
                  </div>
                  <span className="rounded-lg bg-m3-surface-low px-2.5 py-1 text-xs font-medium text-m3-on-surface-variant">
                    {brand.category}
                  </span>
                </div>
              ))}
            </div>

            {/* Left Connector SVG (Desktop) */}
            <svg
              aria-hidden="true"
              viewBox="0 0 120 400"
              preserveAspectRatio="none"
              className="pointer-events-none hidden h-[400px] w-full lg:block"
            >
              {FLOW_NODE_YS.map((y, idx) => (
                <path
                  key={`left-branch-${idx}`}
                  d={`M 0 ${y} C 60 ${y}, 60 200, 120 200`}
                  fill="none"
                  stroke="#C4C6D0"
                  strokeWidth="2"
                  vectorEffect="non-scaling-stroke"
                  strokeLinecap="round"
                />
              ))}
            </svg>

            {/* Center M3 Elevated Hub Card */}
            <div className="flex items-center justify-center py-2 lg:h-[400px] lg:py-0">
              <div className="flex h-40 w-52 flex-col items-center justify-center rounded-[28px] border border-m3-outline-variant/65 bg-m3-surface-lowest px-5 py-4 text-center m3-elevation-2 ring-8 ring-m3-surface-low">
                <img
                  src="/images/starhoreca-logo.jpeg"
                  alt="Starhoreca Hub"
                  className="h-16 w-auto object-contain"
                />
                <span className="mt-2 rounded-full bg-m3-secondary-container px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-m3-on-secondary-container">
                  Supply Hub
                </span>
              </div>
            </div>

            {/* Right Connector SVG (Desktop) */}
            <svg
              aria-hidden="true"
              viewBox="0 0 120 400"
              preserveAspectRatio="none"
              className="pointer-events-none hidden h-[400px] w-full lg:block"
            >
              {FLOW_NODE_YS.map((y, idx) => (
                <path
                  key={`right-branch-${idx}`}
                  d={`M 0 200 C 60 200, 60 ${y}, 120 ${y}`}
                  fill="none"
                  stroke="#C59B38"
                  strokeWidth="2"
                  vectorEffect="non-scaling-stroke"
                  strokeLinecap="round"
                />
              ))}
            </svg>

            {/* Right: Hospitality Channels */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:flex lg:h-[400px] lg:flex-col lg:justify-between lg:gap-0">
              {PARTNER_CHANNELS.map((channel) => (
                <div
                  key={channel.name}
                  className="m3-ease flex h-[68px] w-full items-center justify-between gap-3 rounded-2xl border border-m3-outline-variant/65 bg-m3-surface-lowest px-5 m3-elevation-1 transition hover:border-m3-tertiary/50 hover:m3-elevation-2"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#C59B38]" aria-hidden="true" />
                    <span className="text-sm font-bold text-m3-primary sm:text-base">
                      {channel.name}
                    </span>
                  </div>
                  <span className="rounded-lg bg-m3-tertiary-container/60 px-2.5 py-1 text-xs font-medium text-m3-on-tertiary-container">
                    {channel.subtitle}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
