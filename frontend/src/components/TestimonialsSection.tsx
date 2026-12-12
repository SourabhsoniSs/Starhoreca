import {
  Building2,
  Calendar,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Play,
  X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { partnerInitials } from "../lib/format";
import { useGetTestimonialsQuery } from "../store/shopApi";
import type { PartnerTestimonial } from "../types/store";

const NO_TESTIMONIALS: PartnerTestimonial[] = [];

const computeInitials = (item: PartnerTestimonial) =>
  partnerInitials(item.partnerName, item.brandName, item.avatarInitials);

export function TestimonialsSection() {
  const testimonialsQ = useGetTestimonialsQuery(undefined, {
    refetchOnFocus: true,
    refetchOnMountOrArgChange: true,
  });
  // only real testimonials from the admin panel; sample quotes must never pass as customer reviews
  const items: PartnerTestimonial[] = testimonialsQ.data ?? NO_TESTIMONIALS;

  const scrollRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const lastTriggerRef = useRef<HTMLButtonElement | null>(null);

  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);
  const [activeStory, setActiveStory] = useState<PartnerTestimonial | null>(null);

  const syncScrollButtons = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    syncScrollButtons();
    const el = scrollRef.current;
    if (!el) return;

    const observer =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => syncScrollButtons())
        : null;

    observer?.observe(el);
    window.addEventListener("resize", syncScrollButtons);

    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", syncScrollButtons);
    };
  }, [syncScrollButtons, items.length]);

  const closeModal = useCallback(() => {
    setActiveStory(null);
    window.setTimeout(() => {
      lastTriggerRef.current?.focus();
    }, 0);
  }, []);

  useEffect(() => {
    if (!activeStory) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeModal();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [activeStory, closeModal]);

  const handleScroll = (direction: -1 | 1) => {
    const el = scrollRef.current;
    if (!el) return;
    const step = Math.max(260, Math.round(el.clientWidth * 0.72));
    el.scrollBy({ left: direction * step, behavior: "smooth" });
  };

  if (items.length === 0) {
    return null;
  }

  return (
    <section
      className="py-8 sm:py-12"
      aria-labelledby="partner-testimonials-heading"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="relative rounded-[28px] border border-m3-outline-variant/50 bg-m3-surface-low px-5 py-10 sm:px-10 sm:py-14">
          <div className="mx-auto max-w-2xl text-center">
            <h2
              id="partner-testimonials-heading"
              className="font-display text-2xl font-bold tracking-tight text-m3-on-surface sm:text-3xl lg:text-4xl"
            >
              What our partners say about us
            </h2>
          </div>

          {/* Horizontal Row + M3 Floating Icon Buttons */}
          <div className="relative mt-8 sm:mt-10">
            <button
              type="button"
              onClick={() => handleScroll(-1)}
              disabled={!canScrollLeft}
              aria-label="Scroll partner stories left"
              className="absolute -left-2 top-1/2 z-20 hidden h-11 w-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-m3-outline-variant/70 bg-m3-surface-lowest text-m3-on-surface m3-elevation-2 transition-all hover:bg-m3-secondary-container disabled:pointer-events-none disabled:opacity-0 md:flex"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={() => handleScroll(1)}
              disabled={!canScrollRight}
              aria-label="Scroll partner stories right"
              className="absolute -right-2 top-1/2 z-20 hidden h-11 w-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-m3-outline-variant/70 bg-m3-surface-lowest text-m3-on-surface m3-elevation-2 transition-all hover:bg-m3-secondary-container disabled:pointer-events-none disabled:opacity-0 md:flex"
            >
              <ChevronRight className="h-5 w-5" />
            </button>

            <div
              ref={scrollRef}
              onScroll={syncScrollButtons}
              className="no-scrollbar flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-smooth px-1 pb-2"
            >
              {items.map((item) => {
                const nameParts = item.partnerName.replace(/^Chef\s+/i, "").split(" ");
                const firstName = nameParts[0] ?? item.partnerName;
                const lastName = nameParts.slice(1).join(" ");
                const initials = computeInitials(item);
                const metaLine = [item.role, item.city].filter(Boolean).join(" • ");
                const key = item.id || item._id || item.partnerName;

                return (
                  <button
                    key={key}
                    type="button"
                    onClick={(e) => {
                      lastTriggerRef.current = e.currentTarget;
                      setActiveStory(item);
                    }}
                    style={{ backgroundColor: item.themeBg || "#0B1F3A" }}
                    aria-label={`Read partner story from ${item.partnerName} of ${item.brandName}`}
                    className="m3-state-layer m3-ease group relative flex h-[340px] w-[245px] shrink-0 snap-start cursor-pointer flex-col justify-between overflow-hidden rounded-[24px] p-5 text-left text-white m3-elevation-2 transition-all duration-200 hover:-translate-y-1 hover:m3-elevation-3 sm:w-[258px]"
                  >
                    <div className="relative z-10">
                      <div className="flex items-center gap-2.5">
                        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-[10px] font-extrabold text-m3-primary">
                          {initials}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-white">
                            {item.brandName}
                          </p>
                          {metaLine && (
                            <p className="truncate text-[10px] text-white/80">
                              {metaLine}
                            </p>
                          )}
                        </div>
                      </div>

                      <p className="mt-4 line-clamp-3 text-sm font-medium leading-snug text-white">
                        &ldquo;{item.quote}&rdquo;
                      </p>
                    </div>

                    <div className="relative z-0 mt-auto flex items-end justify-between pt-4">
                      <div className="pointer-events-none select-none pb-1 pr-2">
                        <span className="block text-xl font-bold leading-none text-white/35">
                          {firstName}
                        </span>
                        {lastName && (
                          <span className="block text-xl font-bold leading-tight text-white/35">
                            {lastName}
                          </span>
                        )}
                      </div>

                      <div className="relative flex h-32 w-28 shrink-0 items-center justify-center overflow-hidden rounded-t-2xl border-2 border-white/25 bg-white/10 m3-elevation-2">
                        {item.portraitImage ? (
                          <img
                            src={item.portraitImage}
                            alt={item.partnerName}
                            loading="lazy"
                            className="m3-ease h-full w-full object-cover object-top transition-transform duration-300 group-hover:scale-105"
                          />
                        ) : (
                          <span className="font-display text-2xl font-extrabold text-white/85">
                            {initials}
                          </span>
                        )}
                        <span
                          className="m3-ease absolute bottom-2 right-2 flex h-8 w-8 items-center justify-center rounded-full bg-m3-tertiary-container text-m3-on-tertiary-container m3-elevation-1 transition-transform group-hover:scale-110"
                          aria-hidden="true"
                        >
                          <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Mobile Scroll Controls */}
            <div className="mt-4 flex items-center justify-center gap-2 md:hidden">
              <button
                type="button"
                onClick={() => handleScroll(-1)}
                disabled={!canScrollLeft}
                aria-label="Scroll partner stories left"
                className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-m3-outline-variant bg-m3-surface-lowest text-m3-on-surface m3-elevation-1 disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => handleScroll(1)}
                disabled={!canScrollRight}
                aria-label="Scroll partner stories right"
                className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-m3-outline-variant bg-m3-surface-lowest text-m3-on-surface m3-elevation-1 disabled:opacity-40"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* M3 Partner Story Dialog */}
      {activeStory && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F3A]/45 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="partner-story-modal-title"
          onClick={closeModal}
        >
          <div
            className="relative w-full max-w-lg overflow-hidden rounded-[28px] border border-m3-outline-variant/50 bg-m3-surface-lowest m3-elevation-4"
            onClick={(event) => event.stopPropagation()}
          >
            <div
              className="px-6 py-5 text-white"
              style={{ backgroundColor: activeStory.themeBg || "#0B1F3A" }}
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  {activeStory.portraitImage ? (
                    <img
                      src={activeStory.portraitImage}
                      alt={activeStory.partnerName}
                      className="h-14 w-14 shrink-0 rounded-full border-2 border-white/60 object-cover object-top m3-elevation-1"
                    />
                  ) : (
                    <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border-2 border-white/60 bg-white/15 font-display text-lg font-extrabold text-white">
                      {computeInitials(activeStory)}
                    </span>
                  )}
                  <div>
                    <span className="inline-block rounded-full bg-white/95 px-2.5 py-0.5 text-[11px] font-bold text-m3-primary">
                      {activeStory.brandName}
                    </span>
                    <h3
                      id="partner-story-modal-title"
                      className="mt-1 font-display text-lg font-bold text-white"
                    >
                      {activeStory.partnerName}
                    </h3>
                    {activeStory.role && (
                      <p className="text-xs text-white/85">{activeStory.role}</p>
                    )}
                  </div>
                </div>

                <button
                  ref={closeButtonRef}
                  type="button"
                  onClick={closeModal}
                  aria-label="Close partner story"
                  className="m3-state-layer flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white/90 text-m3-on-surface"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="p-6">
              {(activeStory.outletType || activeStory.city || activeStory.partnerSince) && (
                <div className="mb-5 flex flex-wrap gap-2 text-xs font-medium text-m3-on-surface-variant">
                  {activeStory.outletType && (
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-m3-outline-variant/65 bg-m3-surface-low px-3 py-1">
                      <Building2 className="h-3.5 w-3.5 text-m3-primary" />
                      <span>{activeStory.outletType}</span>
                    </span>
                  )}
                  {activeStory.city && (
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-m3-outline-variant/65 bg-m3-surface-low px-3 py-1">
                      <MapPin className="h-3.5 w-3.5 text-m3-primary" />
                      <span>{activeStory.city}</span>
                    </span>
                  )}
                  {activeStory.partnerSince && (
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-m3-outline-variant/65 bg-m3-surface-low px-3 py-1">
                      <Calendar className="h-3.5 w-3.5 text-m3-primary" />
                      <span>{activeStory.partnerSince}</span>
                    </span>
                  )}
                </div>
              )}

              {(activeStory.savingsMetric || activeStory.savingsLabel) && (
                <div className="mb-5 flex items-center justify-between gap-4 rounded-2xl border border-m3-outline-variant/60 bg-m3-surface-low p-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-m3-on-surface-variant">
                      Partner Result
                    </p>
                    {activeStory.savingsLabel && (
                      <p className="mt-0.5 text-sm font-medium text-m3-on-surface">
                        {activeStory.savingsLabel}
                      </p>
                    )}
                  </div>
                  {activeStory.savingsMetric && (
                    <div className="shrink-0 rounded-xl bg-m3-primary px-3.5 py-2 text-sm font-bold text-m3-tertiary-container">
                      {activeStory.savingsMetric}
                    </div>
                  )}
                </div>
              )}

              <blockquote className="border-l-2 border-[#C59B38] pl-4 text-sm font-semibold italic text-m3-on-surface">
                &ldquo;{activeStory.quote}&rdquo;
              </blockquote>

              {activeStory.fullStory && (
                <p className="mt-4 text-sm leading-relaxed text-m3-on-surface-variant">
                  {activeStory.fullStory}
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
