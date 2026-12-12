import { useCallback, useEffect, useRef, useState, type TouchEvent } from "react";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import { Link } from "react-router-dom";
import { DEFAULT_HERO_BANNERS } from "../data/catalog";
import { useGetBannersQuery } from "../store/shopApi";
import type { HeroBanner } from "../types/store";

const AUTO_SLIDE_MS = 5000;

function hasBannerCopy(banner: HeroBanner): boolean {
  return Boolean(
    banner.badge?.trim() ||
      banner.title?.trim() ||
      banner.highlightText?.trim() ||
      banner.subtitle?.trim() ||
      banner.ctaLabel?.trim()
  );
}

function BannerAction({
  href,
  children,
  className,
}: {
  href?: string;
  children: React.ReactNode;
  className?: string;
}) {
  if (!href) return <span className={className}>{children}</span>;
  if (/^https?:\/\//i.test(href)) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
        {children}
      </a>
    );
  }
  return (
    <Link to={href} className={className}>
      {children}
    </Link>
  );
}

/**
 * Full-bleed Material 3 hero carousel: background photography slides cleanly
 * behind fixed, high-contrast floating copy with a soft neutral contrast scrim.
 */
export function HeroSection() {
  const bannersQ = useGetBannersQuery(undefined, {
    refetchOnFocus: true,
    refetchOnMountOrArgChange: true,
  });
  const slides: HeroBanner[] = bannersQ.isSuccess
    ? bannersQ.data
    : DEFAULT_HERO_BANNERS;

  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const touchStartX = useRef<number | null>(null);

  const count = slides.length;
  const safeIndex = count > 0 ? activeIndex % count : 0;
  const heroCopy = slides.find(hasBannerCopy) ?? null;

  const goNext = useCallback(() => {
    if (count <= 1) return;
    setActiveIndex((prev) => (prev + 1) % count);
  }, [count]);

  const goPrev = useCallback(() => {
    if (count <= 1) return;
    setActiveIndex((prev) => (prev - 1 + count) % count);
  }, [count]);

  useEffect(() => {
    if (count <= 1 || isPaused) return;
    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reducedMotion) return;

    const timer = window.setInterval(goNext, AUTO_SLIDE_MS);
    return () => window.clearInterval(timer);
  }, [count, isPaused, goNext]);

  const handleTouchStart = (e: TouchEvent<HTMLElement>) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: TouchEvent<HTMLElement>) => {
    if (touchStartX.current === null) return;
    const endX = e.changedTouches[0]?.clientX;
    if (typeof endX === "number") {
      const delta = endX - touchStartX.current;
      if (delta > 45) goPrev();
      else if (delta < -45) goNext();
    }
    touchStartX.current = null;
  };

  if (count === 0) {
    return null;
  }

  return (
    <section
      aria-label="Featured promotions"
      aria-roledescription="carousel"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocus={() => setIsPaused(true)}
      onBlur={() => setIsPaused(false)}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className="relative w-full overflow-hidden bg-neutral-900"
    >
      <div className="relative h-[35svh] min-h-[210px] max-h-[300px] w-full md:h-[calc(100svh-65px)] md:min-h-[460px] md:max-h-none lg:h-[calc(100svh-73px)]">
        {/* Sliding background images */}
        <div
          className="m3-ease flex h-full w-full transition-transform duration-500"
          style={{ transform: `translateX(-${safeIndex * 100}%)` }}
        >
          {slides.map((banner, idx) => {
            const isActive = idx === safeIndex;
            const imageEl = (
              <img
                src={banner.image}
                alt={banner.alt || banner.title || `Hero banner ${idx + 1}`}
                loading={idx === 0 ? "eager" : "lazy"}
                decoding="async"
                fetchPriority={idx === 0 ? "high" : "auto"}
                className="h-full w-full object-cover object-center"
              />
            );

            return (
              <div
                key={banner.id || banner._id || idx}
                role="group"
                aria-roledescription="slide"
                aria-label={`Slide ${idx + 1} of ${count}`}
                aria-hidden={!isActive}
                className="relative h-full w-full shrink-0 overflow-hidden"
              >
                {!heroCopy && banner.ctaLink ? (
                  <BannerAction href={banner.ctaLink} className="block h-full w-full">
                    {imageEl}
                  </BannerAction>
                ) : (
                  imageEl
                )}
              </div>
            );
          })}
        </div>

        {/* Soft neutral readability scrim (no blue tint) + fixed floating copy */}
        {heroCopy && (
          <>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-[5] bg-gradient-to-r from-black/55 via-black/25 to-transparent"
            />
            <div className="pointer-events-none absolute inset-0 z-10 mx-auto flex h-full max-w-7xl items-center px-12 pb-6 sm:px-14 md:pb-0 lg:px-16">
              <div className="max-w-xl text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.65)]">
                {heroCopy.badge && (
                  <p className="inline-flex items-center rounded-full border border-white/25 bg-black/35 px-3 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-m3-tertiary-container backdrop-blur-xs sm:px-3.5 sm:py-1 sm:text-xs">
                    {heroCopy.badge}
                  </p>
                )}

                {(heroCopy.title || heroCopy.highlightText) && (
                  <h1
                    id="hero-heading"
                    className="mt-1.5 font-display text-lg font-extrabold leading-tight tracking-tight text-white sm:mt-3 sm:text-3xl md:text-4xl lg:text-5xl lg:leading-[1.1]"
                  >
                    {heroCopy.title}{" "}
                    {heroCopy.highlightText && (
                      <span className="text-m3-tertiary-container">
                        {heroCopy.highlightText}
                      </span>
                    )}
                  </h1>
                )}

                {heroCopy.subtitle && (
                  <p className="mt-1.5 line-clamp-2 text-xs leading-snug text-white/95 sm:mt-3 sm:line-clamp-none sm:text-base lg:text-lg">
                    {heroCopy.subtitle}
                  </p>
                )}

                {heroCopy.ctaLabel && (
                  <div className="pointer-events-auto mt-3 sm:mt-6">
                    <BannerAction
                      href={heroCopy.ctaLink || "/catalogue"}
                      className="m3-state-layer inline-flex h-9 items-center gap-2 rounded-full bg-m3-tertiary-container px-4 text-xs font-bold text-m3-on-tertiary-container m3-elevation-2 transition hover:brightness-95 sm:h-12 sm:px-6 sm:text-sm"
                    >
                      <span>{heroCopy.ctaLabel}</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </BannerAction>
                  </div>
                )}
              </div>
            </div>
          </>
        )}

        {count > 1 && (
          <>
            <button
              type="button"
              onClick={goPrev}
              aria-label="Previous banner"
              className="absolute left-2.5 top-1/2 z-20 flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-m3-surface-lowest/85 text-m3-on-surface backdrop-blur-sm m3-elevation-2 transition hover:bg-m3-surface-lowest sm:left-5 sm:h-11 sm:w-11"
            >
              <ChevronLeft className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={goNext}
              aria-label="Next banner"
              className="absolute right-2.5 top-1/2 z-20 flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-m3-surface-lowest/85 text-m3-on-surface backdrop-blur-sm m3-elevation-2 transition hover:bg-m3-surface-lowest sm:right-5 sm:h-11 sm:w-11"
            >
              <ChevronRight className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true" />
            </button>

            <div
              className="absolute bottom-3 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-black/35 px-3 py-1.5 backdrop-blur-md md:bottom-6 md:gap-2"
              role="tablist"
              aria-label="Choose banner slide"
            >
              {slides.map((banner, idx) => {
                const isSelected = idx === safeIndex;
                return (
                  <button
                    key={banner.id || banner._id || idx}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    aria-label={`Go to banner ${idx + 1}`}
                    onClick={() => setActiveIndex(idx)}
                    className={`m3-ease h-2 cursor-pointer rounded-full transition-all md:h-2.5 ${
                      isSelected
                        ? "w-6 bg-m3-tertiary-container md:w-8"
                        : "w-2 bg-white/60 hover:bg-white/90 md:w-2.5"
                    }`}
                  />
                );
              })}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
