import { useRef, useState, type KeyboardEvent } from "react";
import {
  CircleCheck,
  Factory,
  Snowflake,
  Sprout,
  Warehouse,
} from "lucide-react";
import { QUALITY_PILLARS } from "../data/catalog";
import type { QualityPillar } from "../types/store";

function renderPillarIcon(id: string, isActive: boolean) {
  const iconClass = `h-5 w-5 shrink-0 transition-colors ${
    isActive
      ? "text-m3-tertiary-container"
      : "text-m3-on-surface-variant group-hover:text-m3-primary"
  }`;

  switch (id) {
    case "farm-collection":
      return <Sprout className={iconClass} aria-hidden="true" />;
    case "food-park":
      return <Factory className={iconClass} aria-hidden="true" />;
    case "compliant-warehouse":
      return <Warehouse className={iconClass} aria-hidden="true" />;
    case "frozen-supply-chain":
      return <Snowflake className={iconClass} aria-hidden="true" />;
    default:
      return <Sprout className={iconClass} aria-hidden="true" />;
  }
}

export function QualityShowcase() {
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const activePillar: QualityPillar =
    QUALITY_PILLARS[activeIndex] ?? QUALITY_PILLARS[0];

  const handleTabKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    index: number
  ) => {
    const count = QUALITY_PILLARS.length;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      const nextIndex = (index + 1) % count;
      setActiveIndex(nextIndex);
      tabRefs.current[nextIndex]?.focus();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      const prevIndex = (index - 1 + count) % count;
      setActiveIndex(prevIndex);
      tabRefs.current[prevIndex]?.focus();
    }
  };

  return (
    <section
      aria-labelledby="quality-showcase-heading"
      className="bg-m3-surface py-14 sm:py-20"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-xl text-center">
          <h2
            id="quality-showcase-heading"
            className="font-display text-2xl font-bold tracking-tight text-m3-primary sm:text-4xl"
          >
            Quality at every step
          </h2>
          <p className="mt-2 text-sm font-medium tracking-wide text-m3-on-surface-variant sm:text-base">
            &mdash; Built on trust &mdash;
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 items-center gap-10 lg:mt-14 lg:grid-cols-12 lg:gap-12">
          {/* M3 Vertical Tonal Navigation List Tabs */}
          <div
            role="tablist"
            aria-label="Quality assurance stages"
            aria-orientation="vertical"
            className="flex flex-col space-y-2.5 lg:col-span-5"
          >
            {QUALITY_PILLARS.map((pillar, index) => {
              const isActive = index === activeIndex;
              const tabId = `quality-tab-${pillar.id}`;
              const panelId = `quality-panel-${pillar.id}`;

              return (
                <button
                  key={pillar.id}
                  ref={(el) => {
                    tabRefs.current[index] = el;
                  }}
                  id={tabId}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  aria-controls={panelId}
                  onClick={() => setActiveIndex(index)}
                  onKeyDown={(e) => handleTabKeyDown(e, index)}
                  className={`m3-state-layer m3-ease group w-full cursor-pointer rounded-2xl border text-left transition-all duration-200 ${
                    isActive
                      ? "border-m3-outline-variant/60 bg-m3-secondary-container p-5 m3-elevation-1"
                      : "border-transparent bg-transparent px-5 py-4 hover:bg-m3-surface-low"
                  }`}
                >
                  <div className="flex items-start gap-3.5">
                    <span
                      className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors ${
                        isActive
                          ? "bg-m3-primary text-m3-tertiary-container m3-elevation-1"
                          : "bg-m3-surface-container text-m3-on-surface-variant group-hover:bg-m3-surface-lowest"
                      }`}
                    >
                      {renderPillarIcon(pillar.id, isActive)}
                    </span>

                    <div className="min-w-0 flex-1">
                      <span
                        className={`text-base font-bold transition-colors ${
                          isActive
                            ? "text-m3-on-secondary-container"
                            : "text-m3-on-surface-variant group-hover:text-m3-on-surface"
                        }`}
                      >
                        {pillar.title}
                      </span>

                      {isActive && (
                        <p className="mt-1.5 text-sm leading-relaxed text-m3-on-secondary-container/85">
                          {pillar.description}
                        </p>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right Column: M3 Elevated Media Container + Floating Checklist Card */}
          <div
            role="tabpanel"
            id={`quality-panel-${activePillar.id}`}
            aria-labelledby={`quality-tab-${activePillar.id}`}
            className="relative pb-6 sm:pb-10 lg:col-span-7 lg:pl-6"
          >
            <div className="relative overflow-hidden rounded-[28px] border border-m3-outline-variant/65 bg-m3-surface-container m3-elevation-2">
              <img
                src={activePillar.image}
                alt={activePillar.imageAlt}
                className="h-[280px] w-full object-cover sm:h-[360px] lg:h-[390px]"
              />
            </div>

            <div className="relative z-10 mx-3 -mt-12 rounded-[24px] border border-m3-outline-variant/65 bg-m3-surface-lowest p-5 m3-elevation-3 sm:absolute sm:bottom-0 sm:left-0 sm:mx-0 sm:mt-0 sm:w-[320px] sm:-rotate-1">
              <span
                aria-hidden="true"
                className="absolute -top-2 left-1/2 h-4 w-4 -translate-x-1/2 rounded-full bg-m3-tertiary-container ring-4 ring-m3-surface-lowest m3-elevation-1"
              />

              <ul className="space-y-2.5 pt-1">
                {activePillar.highlights.map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <CircleCheck
                      className="mt-0.5 h-4 w-4 shrink-0 text-m3-success"
                      aria-hidden="true"
                    />
                    <span className="text-xs font-medium leading-snug text-m3-on-surface sm:text-[13px]">
                      {item}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
