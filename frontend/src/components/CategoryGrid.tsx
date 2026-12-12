import { Link } from "react-router-dom";
import { useAutoSlideScroll } from "../hooks/useAutoSlideScroll";
import { useCatalog } from "../hooks/useCatalog";
import type { Category } from "../types/store";

export function CategoryGrid() {
  const { categories: CATEGORIES } = useCatalog();
  const { scrollRef, pauseHandlers } = useAutoSlideScroll(CATEGORIES.length, 2400);

  if (CATEGORIES.length === 0) {
    return null;
  }

  return (
    <section
      aria-labelledby="our-categories-heading"
      className="bg-m3-surface py-3.5 sm:py-10"
      {...pauseHandlers}
    >
      <div className="mx-auto max-w-7xl px-3 sm:px-6 lg:px-8">
        <div className="rounded-[24px] border border-m3-outline-variant/55 bg-m3-surface-low px-3.5 py-4 sm:rounded-[28px] sm:px-8 sm:py-8">
          <div className="mb-3 flex items-center justify-between gap-2 sm:mb-6">
            <h2
              id="our-categories-heading"
              className="font-display text-xs font-bold uppercase tracking-[0.16em] text-m3-primary sm:text-sm sm:tracking-[0.2em]"
            >
              OUR CATEGORIES
            </h2>

            <Link
              to="/catalogue"
              className="m3-state-layer inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-full bg-m3-secondary-container px-3.5 text-xs font-semibold text-m3-on-secondary-container transition hover:shadow-xs"
            >
              See more
            </Link>
          </div>

          <div
            ref={scrollRef}
            className="no-scrollbar flex snap-x snap-mandatory gap-2.5 overflow-x-auto scroll-smooth pb-1.5 sm:gap-4"
          >
            {CATEGORIES.map((cat: Category) => {
              const isCutout = cat.image.endsWith(".png");
              return (
                <Link
                  key={cat.id}
                  to={`/catalogue?category=${encodeURIComponent(cat.slug)}`}
                  aria-label={`Browse ${cat.name}`}
                  className="m3-state-layer m3-ease group flex w-[104px] shrink-0 snap-start flex-col items-center rounded-2xl border border-m3-outline-variant/60 bg-m3-surface-lowest p-2 text-center m3-elevation-1 transition-all duration-200 hover:-translate-y-0.5 hover:border-m3-primary/35 hover:m3-elevation-2 sm:w-[132px] sm:p-3 md:w-[144px] lg:w-[152px]"
                >
                  <div className="flex h-16 w-full items-center justify-center overflow-hidden rounded-xl bg-m3-surface-low sm:h-20">
                    <img
                      src={cat.image}
                      alt={cat.name}
                      loading="lazy"
                      className={`m3-ease h-full w-full transition-transform duration-300 group-hover:scale-105 ${
                        isCutout ? "object-contain p-1.5 sm:p-2" : "object-cover"
                      }`}
                    />
                  </div>

                  <span className="mt-1.5 line-clamp-2 min-h-[2rem] text-[11px] font-semibold leading-tight text-m3-on-surface transition-colors group-hover:text-m3-primary sm:mt-2.5 sm:min-h-[2.25rem] sm:text-xs sm:leading-snug">
                    <span className="sm:hidden">{cat.shortName || cat.name}</span>
                    <span className="hidden sm:inline">{cat.name}</span>
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
