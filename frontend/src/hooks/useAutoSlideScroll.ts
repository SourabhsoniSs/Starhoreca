import { useEffect, useRef, useState } from "react";

/**
 * Provides a horizontal scroll ref with smooth right-to-left auto-sliding
 * that pauses on hover, touch, or focus and respects reduced motion.
 */
export function useAutoSlideScroll(itemCount: number, intervalMs: number) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [isPaused, setIsPaused] = useState(false);

  useEffect(() => {
    if (isPaused || itemCount === 0) return;
    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reducedMotion) return;

    const timer = window.setInterval(() => {
      const el = scrollRef.current;
      if (!el || el.scrollWidth <= el.clientWidth + 4) return;
      if (el.scrollLeft + el.clientWidth >= el.scrollWidth - 8) {
        el.scrollTo({ left: 0, behavior: "smooth" });
      } else {
        const step = Math.max(168, Math.round(el.clientWidth * 0.45));
        el.scrollBy({ left: step, behavior: "smooth" });
      }
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [isPaused, itemCount, intervalMs]);

  const pauseHandlers = {
    onMouseEnter: () => setIsPaused(true),
    onMouseLeave: () => setIsPaused(false),
    onTouchStart: () => setIsPaused(true),
    onTouchEnd: () => setIsPaused(false),
    onFocus: () => setIsPaused(true),
    onBlur: () => setIsPaused(false),
  };

  return { scrollRef, pauseHandlers };
}
