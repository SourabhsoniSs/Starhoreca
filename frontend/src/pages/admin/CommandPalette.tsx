import { useEffect, useMemo, useRef, useState } from "react";
import { useDebounced } from "../../hooks/useDebounced";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Boxes, ClipboardList, Factory, Loader2, Package, Search, Truck, Users, type LucideIcon } from "lucide-react";
import { useGlobalSearchQuery, type SearchResult } from "../../store/opsApi";

const TYPE_ICON: Record<SearchResult["type"], LucideIcon> = {
  order: ClipboardList,
  customer: Users,
  product: Package,
  supplier: Factory,
  purchase: Truck,
};
const TYPE_LABEL: Record<SearchResult["type"], string> = {
  order: "Order",
  customer: "Customer",
  product: "Product",
  supplier: "Supplier",
  purchase: "Purchase order",
};

export interface PaletteLink {
  to: string;
  label: string;
}

/** Ctrl/Cmd+K search across orders, customers, products, suppliers and POs, plus jump-to-page. */
export function CommandPalette({ open, onClose, pages }: { open: boolean; onClose: () => void; pages: PaletteLink[] }) {
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState("");
  const debounced = useDebounced(q.trim(), 200);
  const [active, setActive] = useState(0);

  useEffect(() => {
    if (open) {
      setQ("");
      setActive(0);
      setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [open]);

  const { data, isFetching } = useGlobalSearchQuery(debounced, { skip: !open || debounced.length < 2 });

  const items = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const pageHits = pages
      .filter((p) => !needle || p.label.toLowerCase().includes(needle))
      .slice(0, needle ? 4 : 8)
      .map((p) => ({ key: `page:${p.to}`, title: p.label, sub: "Go to page", url: p.to, icon: ArrowRight }));
    const results = debounced.length >= 2 && debounced === q.trim() ? data?.results ?? [] : [];
    return [
      ...results.map((r) => ({ key: `${r.type}:${r.id}`, title: r.title, sub: `${TYPE_LABEL[r.type]} · ${r.sub}`, url: r.url, icon: TYPE_ICON[r.type] ?? Boxes })),
      ...pageHits,
    ];
  }, [q, debounced, data, pages]);

  useEffect(() => setActive(0), [items.length]);

  if (!open) return null;

  const go = (url: string) => {
    onClose();
    navigate(url);
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center p-4 pt-[12vh]" role="dialog" aria-modal="true" aria-label="Search">
      <div className="fixed inset-0 bg-[#0B1F3A]/45 backdrop-blur-[2px]" onClick={onClose} aria-hidden="true" />
      <div className="relative z-10 w-full max-w-xl overflow-hidden rounded-[28px] bg-m3-surface-lowest m3-elevation-4">
        <div className="flex items-center gap-3 bg-m3-surface-low px-5">
          <Search className="h-4 w-4 text-m3-on-surface-variant" />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") onClose();
              else if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(items.length - 1, a + 1)); }
              else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
              else if (e.key === "Enter" && items[active]) go(items[active].url);
            }}
            placeholder="Search orders, customers, products, suppliers… or jump to a page"
            className="h-13 flex-1 bg-transparent text-sm text-m3-on-surface outline-none placeholder:text-m3-on-surface-variant/75"
            aria-label="Search"
          />
          {isFetching && <Loader2 className="h-4 w-4 animate-spin text-m3-primary" />}
        </div>
        <ul className="max-h-[55vh] space-y-0.5 overflow-y-auto p-2" role="listbox">
          {items.map((it, i) => {
            const Icon = it.icon;
            return (
              <li key={it.key} role="option" aria-selected={i === active}>
                <button
                  type="button"
                  onMouseEnter={() => setActive(i)}
                  onClick={() => go(it.url)}
                  className={`flex w-full cursor-pointer items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left text-sm transition ${
                    i === active
                      ? "bg-m3-secondary-container text-m3-on-secondary-container"
                      : "text-m3-on-surface hover:bg-m3-surface-low"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0 text-m3-on-surface-variant" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{it.title}</span>
                    <span className="block truncate text-xs text-m3-on-surface-variant">{it.sub}</span>
                  </span>
                </button>
              </li>
            );
          })}
          {q.trim().length >= 2 && !isFetching && debounced === q.trim() && !items.length && (
            <li className="px-4 py-8 text-center text-sm text-m3-on-surface-variant">Nothing found</li>
          )}
        </ul>
        <p className="bg-m3-surface-low px-5 py-2.5 text-[11px] text-m3-on-surface-variant">
          ↑↓ to move · Enter to open · Esc to close
        </p>
      </div>
    </div>
  );
}
