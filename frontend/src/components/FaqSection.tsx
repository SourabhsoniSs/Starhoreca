import { Check, ChevronDown } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { FAQ_CATEGORIES } from "../data/catalog";
import { useGetFaqsQuery } from "../store/shopApi";
import type { FaqCategory, FaqItem } from "../types/store";

const NO_FAQS: FaqItem[] = [];

export function FaqSection() {
  const faqsQ = useGetFaqsQuery(undefined, {
    refetchOnFocus: true,
    refetchOnMountOrArgChange: true,
  });
  // only the FAQs managed in the admin panel; the section stays hidden until they load
  const items: FaqItem[] = faqsQ.data ?? NO_FAQS;

  const categories = useMemo<FaqCategory[]>(() => {
    const present = Array.from(new Set(items.map((i) => i.category).filter(Boolean)));
    const standardOrder = FAQ_CATEGORIES.filter((c) => present.includes(c));
    const custom = present.filter((c) => !FAQ_CATEGORIES.includes(c));
    return [...standardOrder, ...custom];
  }, [items]);

  const [activeCategory, setActiveCategory] = useState<FaqCategory>(
    categories[0] ?? "About us"
  );
  const [openFaqId, setOpenFaqId] = useState<string | null>(null);

  useEffect(() => {
    if (categories.length > 0 && !categories.includes(activeCategory)) {
      setActiveCategory(categories[0]);
      setOpenFaqId(null);
    }
  }, [categories, activeCategory]);

  const filteredItems = useMemo(
    () => items.filter((item) => item.category === activeCategory),
    [items, activeCategory]
  );

  const handleSelectCategory = (category: FaqCategory) => {
    setActiveCategory(category);
    setOpenFaqId(null);
  };

  const toggleItem = (id: string) => {
    setOpenFaqId((prev) => (prev === id ? null : id));
  };

  if (items.length === 0) {
    return null;
  }

  return (
    <section
      className="bg-m3-surface py-12 sm:py-16"
      aria-labelledby="faq-section-heading"
    >
      <div className="mx-auto max-w-4xl px-4 sm:px-6">
        <div className="text-center">
          <h2
            id="faq-section-heading"
            className="font-display text-2xl font-extrabold tracking-tight text-m3-on-surface sm:text-3xl lg:text-4xl"
          >
            Frequently asked questions
          </h2>
        </div>

        {/* M3 Filter Chips Row */}
        <div
          className="mt-7 flex flex-wrap items-center justify-center gap-2"
          role="tablist"
          aria-label="FAQ categories"
        >
          {categories.map((category) => {
            const isActive = category === activeCategory;
            return (
              <button
                key={category}
                type="button"
                role="tab"
                id={`faq-tab-${category.replace(/\s+/g, "-").toLowerCase()}`}
                aria-selected={isActive}
                aria-controls="faq-tabpanel"
                onClick={() => handleSelectCategory(category)}
                className={`m3-state-layer inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border px-3.5 text-xs font-semibold transition-all sm:text-sm ${
                  isActive
                    ? "border-transparent bg-m3-secondary-container text-m3-on-secondary-container m3-elevation-1"
                    : "border-m3-outline-variant bg-m3-surface-lowest text-m3-on-surface-variant hover:text-m3-on-surface"
                }`}
              >
                {isActive && <Check className="h-3.5 w-3.5 text-m3-primary" aria-hidden="true" />}
                {category}
              </button>
            );
          })}
        </div>

        {/* M3 Outlined Accordion Card Container */}
        <div
          id="faq-tabpanel"
          role="tabpanel"
          aria-labelledby={`faq-tab-${activeCategory
            .replace(/\s+/g, "-")
            .toLowerCase()}`}
          className="mt-8 divide-y divide-m3-outline-variant/50 overflow-hidden rounded-[24px] border border-m3-outline-variant/65 bg-m3-surface-lowest m3-elevation-1"
        >
          {filteredItems.map((item) => {
            const itemId = item.id || item._id || item.question;
            const isOpen = openFaqId === itemId;
            const triggerId = `faq-trigger-${itemId}`;
            const panelId = `faq-panel-${itemId}`;

            return (
              <div key={itemId}>
                <button
                  type="button"
                  id={triggerId}
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  onClick={() => toggleItem(itemId)}
                  className="m3-state-layer flex w-full cursor-pointer items-center justify-between gap-4 px-5 py-5 text-left transition-colors sm:px-6"
                >
                  <span className="text-sm font-semibold text-m3-on-surface sm:text-base">
                    {item.question}
                  </span>
                  <ChevronDown
                    className={`m3-ease h-5 w-5 shrink-0 transition-transform duration-200 ${
                      isOpen ? "rotate-180 text-m3-primary" : "rotate-0 text-m3-on-surface-variant"
                    }`}
                    aria-hidden="true"
                  />
                </button>

                <div
                  id={panelId}
                  role="region"
                  aria-labelledby={triggerId}
                  aria-hidden={!isOpen}
                  className={`m3-ease grid transition-[grid-template-rows] duration-250 ${
                    isOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
                  }`}
                >
                  <div className="overflow-hidden">
                    <p className="px-5 pb-5 pr-8 text-sm leading-relaxed text-m3-on-surface-variant sm:px-6">
                      {item.answer}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
