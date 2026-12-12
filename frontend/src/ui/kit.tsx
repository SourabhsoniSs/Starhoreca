import { cloneElement, isValidElement, useCallback, useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { ChevronLeft, ChevronRight, Eye, EyeOff, Loader2, X } from "lucide-react";
import { label, toneFor } from "../lib/format";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");
const hasExplicitWidth = (c?: string) => !!c && /\b(?:w-(?:\S+)|flex-1|grow)\b/.test(c);

type Variant = "primary" | "secondary" | "tonal" | "danger" | "ghost" | "gold";
const VARIANTS: Record<Variant, string> = {
  primary: "bg-m3-primary text-m3-on-primary shadow-xs hover:shadow-md",
  tonal: "bg-m3-secondary-container text-m3-on-secondary-container hover:shadow-xs",
  secondary: "bg-m3-surface-lowest text-m3-primary shadow-xs hover:shadow-sm",
  danger: "bg-m3-error text-m3-on-error shadow-xs",
  ghost: "bg-transparent text-m3-primary",
  gold: "bg-m3-tertiary-container text-m3-on-tertiary-container shadow-2xs",
};

export function Button({
  variant = "primary",
  size = "md",
  loading,
  className,
  children,
  disabled,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: "sm" | "md" | "lg";
  loading?: boolean;
}) {
  return (
    <button
      type="button"
      {...rest}
      disabled={disabled || loading}
      className={cx(
        "m3-state-layer m3-ease inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-full font-semibold tracking-[0.01em] transition-all duration-150 active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-45",
        size === "sm"
          ? "h-8 px-3 text-xs"
          : size === "lg"
            ? "h-11 px-6 text-sm"
            : "h-10 px-4 text-sm",
        VARIANTS[variant],
        className
      )}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  );
}

const fieldBase =
  "rounded-xl bg-m3-surface/80 px-3.5 text-sm text-m3-on-surface placeholder:text-m3-on-surface-variant/65 shadow-[0_1px_2px_rgba(11,31,58,0.06)] transition-all focus:bg-m3-surface-lowest focus:shadow-xs focus:outline-none focus:ring-2 focus:ring-m3-primary/18 disabled:bg-m3-surface-low disabled:text-m3-on-surface-variant/60";

export function Field({
  label: text,
  hint,
  error,
  children,
  className,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
  className?: string;
}) {
  // the error (or hint) is announced with the input by screen readers
  const noteId = useId();
  const note = error || hint;
  const control = isValidElement<Record<string, unknown>>(children)
    ? cloneElement(children, {
        "aria-invalid": error ? true : undefined,
        "aria-describedby": note ? noteId : undefined,
      })
    : children;
  return (
    <label className={cx("block", className)}>
      <span className="mb-1.5 block text-xs font-semibold tracking-wide text-m3-on-surface-variant">{text}</span>
      {control}
      {error ? (
        <span id={noteId} role="alert" className="mt-1.5 block text-[11px] font-medium text-m3-error">
          {error}
        </span>
      ) : (
        hint && <span id={noteId} className="mt-1.5 block text-[11px] text-m3-on-surface-variant">{hint}</span>
      )}
    </label>
  );
}

export const Input = ({ className, ...p }: InputHTMLAttributes<HTMLInputElement>) => (
  <input {...p} className={cx(fieldBase, "h-10", !hasExplicitWidth(className) && "w-full", className)} />
);

/**
 * Whole-number box. The text can be cleared and retyped freely (typing 25 gives 25, not 125);
 * a valid number is passed on as it is typed, and an empty or too-small value is corrected to
 * `min` when the box loses focus.
 */
export function IntInput({
  value,
  onValueChange,
  min = 1,
  ...p
}: Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type" | "min"> & {
  value: number;
  onValueChange: (n: number) => void;
  min?: number;
}) {
  const [text, setText] = useState(String(value));
  // follow outside changes (e.g. a reset), but not while the user's own text already means this value
  useEffect(() => {
    setText((t) => (Math.floor(Number(t)) === value && t !== "" ? t : String(value)));
  }, [value]);
  return (
    <Input
      {...p}
      type="number"
      inputMode="numeric"
      min={min}
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        const n = Math.floor(Number(e.target.value));
        if (e.target.value !== "" && Number.isFinite(n) && n >= min) onValueChange(n);
      }}
      onBlur={(e) => {
        const n = Math.floor(Number(text));
        const v = text !== "" && Number.isFinite(n) && n >= min ? n : min;
        setText(String(v));
        onValueChange(v);
        p.onBlur?.(e);
      }}
    />
  );
}
export function PasswordInput({ className, type: _type, ...p }: InputHTMLAttributes<HTMLInputElement>) {
  const [show, setShow] = useState(false);
  return (
    <div className={cx("relative", !hasExplicitWidth(className) && "w-full")}>
      <input
        {...p}
        type={show ? "text" : "password"}
        className={cx(fieldBase, "h-10 w-full pr-10", className)}
      />
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setShow((v) => !v)}
        aria-label={show ? "Hide password" : "Show password"}
        className="m3-state-layer absolute inset-y-1 right-1 flex w-8 cursor-pointer items-center justify-center rounded-lg text-m3-on-surface-variant hover:text-m3-primary"
      >
        {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}

export const Select = ({ className, ...p }: SelectHTMLAttributes<HTMLSelectElement>) => (
  <select {...p} className={cx(fieldBase, "h-10", !hasExplicitWidth(className) && "w-full", className)} />
);
export const Textarea = ({ className, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement>) => (
  <textarea rows={3} {...p} className={cx(fieldBase, "w-full py-2.5", className)} />
);

export function Checkbox({
  label: text,
  hint,
  className,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  hint?: string;
  className?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label
      className={cx(
        "flex cursor-pointer items-start gap-2.5 rounded-xl bg-m3-surface-low/80 px-3.5 py-2.5 text-sm shadow-2xs transition hover:bg-m3-surface-low hover:shadow-xs",
        disabled && "cursor-not-allowed opacity-60",
        className
      )}
    >
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-m3-primary"
      />
      <span className="min-w-0 leading-snug">
        <span className="block font-medium text-m3-on-surface">{text}</span>
        {hint && <span className="mt-0.5 block text-[11px] text-m3-on-surface-variant">{hint}</span>}
      </span>
    </label>
  );
}

export function Card({
  title,
  subtitle,
  actions,
  toolbar,
  children,
  className,
  padded = true,
  tonal = false,
}: {
  title?: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  toolbar?: ReactNode;
  children: ReactNode;
  className?: string;
  padded?: boolean;
  tonal?: boolean;
}) {
  const showHeader = Boolean(title || subtitle || actions);
  return (
    <section
      className={cx(
        "overflow-hidden rounded-2xl transition-shadow",
        tonal
          ? "bg-m3-surface-low/90 shadow-2xs"
          : "bg-m3-surface-lowest m3-elevation-1",
        className
      )}
    >
      {showHeader && (
        <header
          className={cx(
            "flex flex-wrap items-center gap-3 px-5 pt-4 pb-3",
            title || subtitle ? "justify-between" : "justify-start"
          )}
        >
          {(title || subtitle) && (
            <div className="min-w-0">
              {title && <h2 className="font-display text-sm font-bold tracking-tight text-m3-on-surface">{title}</h2>}
              {subtitle && <p className="mt-0.5 text-xs text-m3-on-surface-variant">{subtitle}</p>}
            </div>
          )}
          {actions && (
            <div className={cx("flex flex-wrap items-center gap-2.5", !title && !subtitle && "w-full")}>
              {actions}
            </div>
          )}
        </header>
      )}
      {toolbar && (
        <div className="bg-m3-surface-low/55 px-5 py-3">
          {toolbar}
        </div>
      )}
      <div className={padded ? (showHeader && !toolbar ? "px-5 pb-5 pt-2" : "p-5") : ""}>{children}</div>
    </section>
  );
}

export function FilterBar({
  left,
  right,
  children,
  className,
}: {
  left?: ReactNode;
  right?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cx("flex w-full flex-wrap items-center justify-between gap-2.5", className)}>
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2.5">{left ?? children}</div>
      {right && <div className="flex shrink-0 flex-wrap items-center gap-2">{right}</div>}
    </div>
  );
}

export function ToolbarField({ label: text, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={cx("inline-flex items-center gap-2 text-xs font-semibold text-m3-on-surface-variant", className)}>
      <span className="shrink-0">{text}</span>
      {children}
    </label>
  );
}

export function RowActions({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("flex items-center justify-end gap-1.5 whitespace-nowrap", className)}>{children}</div>;
}

const TONES = {
  gray: "bg-m3-surface-container text-m3-on-surface-variant",
  blue: "bg-m3-primary-container text-m3-on-primary-container",
  amber: "bg-m3-warning-container text-m3-on-warning-container",
  green: "bg-m3-success-container text-m3-on-success-container",
  red: "bg-m3-error-container text-m3-on-error-container",
  violet: "bg-[#EADDFB] text-[#2B0C4D]",
};

export function Badge({ tone = "gray", children }: { tone?: keyof typeof TONES; children: ReactNode }) {
  return (
    <span className={cx("inline-flex items-center whitespace-nowrap rounded-lg px-2.5 py-0.5 text-[11px] font-semibold tracking-wide", TONES[tone])}>
      {children}
    </span>
  );
}

export const StatusBadge = ({ status }: { status?: string }) => <Badge tone={toneFor(status)}>{label(status)}</Badge>;

export function Stat({ label: text, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: "red" | "green" }) {
  return (
    <div className="rounded-2xl bg-m3-surface-lowest p-4 m3-elevation-1">
      <p className="text-xs font-medium tracking-wide text-m3-on-surface-variant">{text}</p>
      <div
        className={cx(
          "mt-1 font-display text-2xl font-bold tracking-tight tabular-nums",
          tone === "red" ? "text-m3-error" : tone === "green" ? "text-m3-success" : "text-m3-primary"
        )}
      >
        {value}
      </div>
      {sub && <p className="mt-1 text-xs text-m3-on-surface-variant">{sub}</p>}
    </div>
  );
}

/** Open dialogs, newest last: only the top one reacts to Escape and keeps keyboard focus. */
const openModals: symbol[] = [];
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Dialog. Focus moves into it when it opens, Tab stays inside, and focus returns to the button
 * that opened it. `busy` (saving) blocks closing; `dirty` (unsaved input) asks before closing,
 * and then a stray click on the backdrop no longer throws away what was typed.
 */
export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  wide,
  busy,
  dirty,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
  busy?: boolean;
  dirty?: boolean;
}) {
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);
  // latest values for the key handler without re-running the open/close effect
  const latest = useRef({ onClose, busy, dirty });
  latest.current = { onClose, busy, dirty };

  const requestClose = useCallback(() => {
    const { busy: b, dirty: d, onClose: close } = latest.current;
    if (b) return;
    if (d && !window.confirm("Discard the changes you made?")) return;
    close();
  }, []);

  useEffect(() => {
    if (!open) return;
    const me = Symbol("modal");
    openModals.push(me);
    const opener = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    // first field (or button) inside the dialog body, else the panel itself
    const body = panel.current?.querySelector<HTMLElement>("[data-modal-body]");
    (body?.querySelector<HTMLElement>(FOCUSABLE) ?? panel.current)?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (openModals[openModals.length - 1] !== me) return; // a dialog on top handles it
      if (e.key === "Escape") {
        e.stopPropagation();
        requestClose();
      } else if (e.key === "Tab" && panel.current) {
        const items = [...panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null);
        if (!items.length) return;
        const first = items[0]!;
        const last = items[items.length - 1]!;
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      openModals.splice(openModals.indexOf(me), 1);
      if (!openModals.length) document.body.style.overflow = prevOverflow;
      opener?.focus?.();
    };
  }, [open, requestClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <div className="fixed inset-0 bg-[#0B1F3A]/45 backdrop-blur-[2px]" onClick={requestClose} aria-hidden="true" />
      <div
        ref={panel}
        tabIndex={-1}
        className={cx(
          "relative z-10 flex max-h-[92vh] w-full flex-col rounded-t-[28px] bg-m3-surface-lowest outline-none m3-elevation-4 sm:rounded-[28px]",
          wide ? "sm:max-w-3xl" : "sm:max-w-lg"
        )}
      >
        <header className="flex items-center justify-between px-6 pt-5 pb-3">
          <h3 id={titleId} className="font-display text-lg font-bold tracking-tight text-m3-on-surface">{title}</h3>
          <button
            type="button"
            onClick={requestClose}
            disabled={busy}
            className="m3-state-layer inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-m3-on-surface-variant disabled:cursor-not-allowed disabled:opacity-40"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </header>
        <div data-modal-body className="flex-1 overflow-y-auto px-6 py-4">{children}</div>
        {footer && (
          <footer className="flex flex-wrap justify-end gap-2.5 bg-m3-surface-low/70 px-6 py-4 sm:rounded-b-[28px]">
            {footer}
          </footer>
        )}
      </div>
    </div>
  );
}
export interface TableHeadConfig {
  label: ReactNode;
  align?: "left" | "right" | "center";
  className?: string;
}

export type TableHeadCell = ReactNode | TableHeadConfig;

const isTableHeadConfig = (h: TableHeadCell): h is TableHeadConfig =>
  typeof h === "object" && h !== null && !isValidElement(h) && "label" in h;

export function Table({
  head,
  children,
  empty,
  emptyText = "Nothing here yet.",
}: {
  head: TableHeadCell[];
  children: ReactNode;
  empty?: boolean;
  emptyText?: string;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="bg-m3-surface-low text-xs font-semibold tracking-wide text-m3-on-surface-variant">
          <tr>
            {head.map((h, i) => {
              const cfg = isTableHeadConfig(h) ? h : null;
              const content: ReactNode = cfg ? cfg.label : (h as ReactNode);
              const align = cfg?.align ?? "left";
              const extra = cfg?.className;
              return (
                <th
                  key={i}
                  className={cx(
                    "whitespace-nowrap px-4 py-3 first:pl-5 last:pr-5",
                    align === "right" ? "text-right" : align === "center" ? "text-center" : "text-left",
                    extra
                  )}
                >
                  {content}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody className="text-m3-on-surface [&>tr:nth-child(even)]:bg-m3-surface-low/30 [&>tr]:transition-colors [&>tr:hover]:bg-m3-surface-low/75">
          {children}
        </tbody>
      </table>
      {empty && <p className="py-14 text-center text-sm text-m3-on-surface-variant">{emptyText}</p>}
    </div>
  );
}

export const Td = ({
  children,
  className,
  align = "left",
}: {
  children?: ReactNode;
  className?: string;
  align?: "left" | "right" | "center";
}) => (
  <td
    className={cx(
      "px-4 py-3.5 align-middle first:pl-5 last:pr-5",
      align === "right" ? "text-right" : align === "center" ? "text-center" : "text-left",
      className
    )}
  >
    {children}
  </td>
);

export function Pager({ page, pages, onChange }: { page: number; pages: number; onChange: (p: number) => void }) {
  if (pages <= 1) return null;
  return (
    <div className="flex items-center justify-between gap-3 bg-m3-surface-low/45 px-5 py-3 text-xs font-medium text-m3-on-surface-variant">
      <span className="tabular-nums">
        Page {page} of {pages}
      </span>
      <div className="flex items-center gap-2">
        <Button size="sm" variant="tonal" disabled={page <= 1} onClick={() => onChange(page - 1)} aria-label="Previous page">
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <Button size="sm" variant="tonal" disabled={page >= pages} onClick={() => onChange(page + 1)} aria-label="Next page">
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}

export function Loading({ text = "Loading…" }: { text?: string }) {
  return (
    <div className="flex items-center justify-center gap-2.5 py-16 text-sm font-medium text-m3-on-surface-variant">
      <Loader2 className="h-5 w-5 animate-spin text-m3-primary" /> {text}
    </div>
  );
}

export function ErrorBox({ message, className }: { message: string; className?: string }) {
  return (
    <div className={cx("rounded-2xl bg-m3-error-container px-4 py-3 text-sm font-medium text-m3-on-error-container", className)}>
      {message}
    </div>
  );
}

export function PageHeader({ title, sub, actions }: { title: string; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <h1 className="font-display text-2xl font-bold tracking-tight text-m3-on-surface">{title}</h1>
        {sub && <p className="mt-1 text-sm text-m3-on-surface-variant">{sub}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2.5">{actions}</div>}
    </div>
  );
}

export function Tabs<T extends string>({ value, onChange, items, className }: { value: T; onChange: (v: T) => void; items: { value: T; label: ReactNode }[]; className?: string }) {
  return (
    <div
      role="tablist"
      className={cx("no-scrollbar mb-5 flex gap-1.5 overflow-x-auto rounded-2xl bg-m3-surface-low/90 p-1.5 shadow-2xs", className)}
    >
      {items.map((it) => {
        const active = value === it.value;
        return (
          <button
            key={it.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(it.value)}
            className={cx(
              "m3-state-layer relative shrink-0 cursor-pointer whitespace-nowrap rounded-xl px-4 py-2 text-sm font-semibold transition-all",
              active
                ? "bg-m3-surface-lowest text-m3-primary shadow-xs"
                : "text-m3-on-surface-variant hover:text-m3-on-surface"
            )}
          >
            {it.label}
          </button>
        );
      })}
    </div>
  );
}
