import { useEffect, useState, type ReactNode } from "react";
import {
  CheckCircle2,
  Mail,
  Phone,
  ShieldCheck,
  Smartphone,
  X,
} from "lucide-react";
import { Link } from "react-router-dom";
import { useGetStoreSettingsQuery } from "../store/shopApi";
import type { SocialLinks } from "../types/api";

const KNOW_MORE_LINKS = [
  { label: "Browse Catalogue", to: "/catalogue" },
  { label: "Quality", to: "/quality" },
  { label: "Sustainability", to: "/sustainability" },
  { label: "Blogs", to: "/blogs" },
  { label: "API Status", to: "/status" },
] as const;

const DEFAULT_SOCIAL_LINKS: SocialLinks = {
  linkedin: "https://www.linkedin.com",
  instagram: "https://www.instagram.com",
  youtube: "https://www.youtube.com",
  facebook: "",
  x: "",
};

function normalizeExternalUrl(raw?: string): string {
  const value = raw?.trim() ?? "";
  if (!value) return "";
  if (/^https?:\/\//i.test(value)) return value;
  return `https://${value}`;
}

interface SocialPlatform {
  key: keyof SocialLinks;
  label: string;
  icon: ReactNode;
}

const SOCIAL_PLATFORMS: SocialPlatform[] = [
  {
    key: "linkedin",
    label: "Follow on LinkedIn",
    icon: (
      <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
        <path d="M6.94 8.5H3.56V19.5H6.94V8.5ZM5.25 3.5C4.14 3.5 3.25 4.39 3.25 5.5C3.25 6.6 4.14 7.5 5.25 7.5C6.35 7.5 7.25 6.6 7.25 5.5C7.25 4.39 6.35 3.5 5.25 3.5ZM20.44 13.02C20.44 9.88 18.76 8.21 16.16 8.21C14.37 8.21 13.48 9.2 13.02 9.93V8.5H9.65C9.7 9.48 9.65 19.5 9.65 19.5H13.02V13.36C13.02 13.02 13.05 12.69 13.15 12.45C13.42 11.78 14.03 11.09 15.07 11.09C16.41 11.09 17.06 12.11 17.06 13.6V19.5H20.44V13.02Z" />
      </svg>
    ),
  },
  {
    key: "instagram",
    label: "Follow on Instagram",
    icon: (
      <svg
        viewBox="0 0 24 24"
        className="h-4 w-4 fill-none stroke-current"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
        <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
        <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
      </svg>
    ),
  },
  {
    key: "youtube",
    label: "Follow on YouTube",
    icon: (
      <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
        <path d="M21.58 7.19C21.35 6.33 20.67 5.65 19.81 5.42C18.25 5 12 5 12 5C12 5 5.75 5 4.19 5.42C3.33 5.65 2.65 6.33 2.42 7.19C2 8.75 2 12 2 12C2 12 2 15.25 2.42 16.81C2.65 17.67 3.33 18.35 4.19 18.58C5.75 19 12 19 12 19C12 19 18.25 19 19.81 18.58C20.67 18.35 21.35 17.67 21.58 16.81C22 15.25 22 12 22 12C22 12 22 8.75 21.58 7.19ZM10 15V9L15.2 12L10 15Z" />
      </svg>
    ),
  },
  {
    key: "facebook",
    label: "Follow on Facebook",
    icon: (
      <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
        <path d="M13.5 21v-8.2h2.75l.41-3.2H13.5V7.56c0-.93.26-1.56 1.59-1.56h1.7V3.14c-.3-.04-1.31-.13-2.49-.13-2.46 0-4.15 1.5-4.15 4.26V9.6H7.37v3.2h2.78V21h3.35Z" />
      </svg>
    ),
  },
  {
    key: "x",
    label: "Follow on X",
    icon: (
      <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
        <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
      </svg>
    ),
  },
];

interface ResolvedSocial extends SocialPlatform {
  href: string;
}

function SocialLinksRow({ items }: { items: ResolvedSocial[] }) {
  return (
    <div className="flex flex-wrap items-center gap-2.5">
      {items.map((social) => (
        <a
          key={social.key}
          href={social.href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={social.label}
          className="m3-state-layer flex h-10 w-10 items-center justify-center rounded-full bg-m3-surface-container-high text-m3-on-surface transition hover:bg-m3-secondary-container hover:text-m3-on-secondary-container"
        >
          {social.icon}
        </a>
      ))}
    </div>
  );
}

export function Footer() {
  const settingsQ = useGetStoreSettingsQuery(undefined, {
    refetchOnFocus: true,
    refetchOnMountOrArgChange: true,
  });
  const settings = settingsQ.data;

  const companyName =
    settings?.legalName?.trim() ||
    settings?.businessName?.trim() ||
    "Starhoreca Supply Pvt. Ltd.";
  const companyAddress =
    settings?.address?.trim() ||
    "Ground Floor, Tower B, Plot 42, Udyog Vihar Phase IV, Gurugram, Haryana – 122015, India";
  const gstin = settings?.gstin?.trim() || "06AABCS8421L1Z8";
  const fssai = settings?.fssai?.trim() || "10021064002397";
  const phone = settings?.phone?.trim() || "+91 124 489 7200";
  const email = settings?.email?.trim() || "support@starhoreca.in";

  const socialMap = settings?.socialLinks ?? DEFAULT_SOCIAL_LINKS;
  const activeSocials: ResolvedSocial[] = SOCIAL_PLATFORMS.map((platform) => ({
    ...platform,
    href: normalizeExternalUrl(socialMap[platform.key]),
  })).filter((item) => Boolean(item.href));

  const [appModalStore, setAppModalStore] = useState<
    "Google Play" | "App Store" | null
  >(null);

  useEffect(() => {
    if (!appModalStore) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setAppModalStore(null);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [appModalStore]);

  return (
    <footer className="border-t border-m3-outline-variant/55 bg-m3-surface-low text-m3-on-surface-variant">
      {/* Compact Mobile Footer (logo + contact + social links) */}
      <div className="mx-auto max-w-7xl px-4 py-5 md:hidden">
        <div className="flex flex-col items-center gap-3.5 text-center">
          <Link
            to="/"
            className="inline-flex items-center rounded-2xl border border-m3-outline-variant/65 bg-m3-surface-lowest px-3 py-1.5 m3-elevation-1"
            aria-label="Starhoreca home"
          >
            <img
              src="/images/starhoreca-logo.jpeg"
              alt={companyName}
              className="h-8 w-auto object-contain"
            />
          </Link>

          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs">
            {phone && (
              <a
                href={`tel:${phone.replace(/\s+/g, "")}`}
                className="inline-flex items-center gap-1.5 rounded-full px-2 py-1 font-semibold text-m3-primary transition hover:bg-m3-surface-container"
              >
                <Phone className="h-3.5 w-3.5 text-m3-tertiary" aria-hidden="true" />
                <span className="tabular-nums">{phone}</span>
              </a>
            )}
            {email && (
              <a
                href={`mailto:${email}`}
                className="inline-flex items-center gap-1.5 rounded-full px-2 py-1 font-semibold text-m3-primary transition hover:bg-m3-surface-container"
              >
                <Mail className="h-3.5 w-3.5 text-m3-tertiary" aria-hidden="true" />
                <span>{email}</span>
              </a>
            )}
          </div>

          {activeSocials.length > 0 && (
            <div className="flex items-center gap-2">
              <span className="mr-1 text-[11px] font-semibold uppercase tracking-wider text-m3-on-surface-variant">
                Follow us
              </span>
              <SocialLinksRow items={activeSocials} />
            </div>
          )}
        </div>

        <div className="mt-4 border-t border-m3-outline-variant/45 pt-3 text-center text-[11px] text-m3-on-surface-variant">
          Copyright &copy; 2026 {companyName}. All Rights Reserved.
        </div>
      </div>

      {/* Full Multi-Column Material Design 3 Website Footer (Desktop md+) */}
      <div className="mx-auto hidden max-w-7xl px-6 pb-8 pt-12 md:block lg:px-8 lg:pt-14">
        <div className="grid grid-cols-12 gap-8 lg:gap-10">
          {/* Column 1: Company Info */}
          <div className="col-span-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-m3-on-surface">
              Company
            </h3>
            <p className="mt-4 font-display text-sm font-bold text-m3-on-surface">
              {companyName}
            </p>
            <p className="mt-1.5 whitespace-pre-line text-xs leading-relaxed text-m3-on-surface-variant">
              {companyAddress}
            </p>
            {gstin && (
              <p className="mt-2.5 text-[11px] font-semibold text-m3-on-surface-variant">
                GSTIN: {gstin}
              </p>
            )}

            <div className="mt-4 space-y-2 text-xs">
              {phone && (
                <a
                  href={`tel:${phone.replace(/\s+/g, "")}`}
                  className="flex w-fit items-center gap-2 font-semibold text-m3-primary transition hover:text-m3-tertiary"
                >
                  <Phone className="h-3.5 w-3.5 text-m3-tertiary" aria-hidden="true" />
                  <span className="tabular-nums">{phone}</span>
                </a>
              )}
              {email && (
                <a
                  href={`mailto:${email}`}
                  className="flex w-fit items-center gap-2 font-semibold text-m3-primary transition hover:text-m3-tertiary"
                >
                  <Mail className="h-3.5 w-3.5 text-m3-tertiary" aria-hidden="true" />
                  <span>{email}</span>
                </a>
              )}
            </div>
          </div>

          {/* Column 2: Know More Links */}
          <div className="col-span-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-m3-on-surface">
              Know More
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              {KNOW_MORE_LINKS.map((item) => (
                <li key={item.to}>
                  <Link
                    to={item.to}
                    className="inline-block font-medium text-m3-on-surface-variant transition-colors hover:text-m3-primary"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 3: Follow Us On */}
          <div className="col-span-2">
            {activeSocials.length > 0 && (
              <>
                <h3 className="text-xs font-bold uppercase tracking-wider text-m3-on-surface">
                  Follow us on
                </h3>
                <div className="mt-4">
                  <SocialLinksRow items={activeSocials} />
                </div>
              </>
            )}
          </div>

          {/* Column 4: Official Brand Logo & App Badges */}
          <div className="col-span-3 flex flex-col items-end">
            <Link
              to="/"
              className="inline-flex items-center rounded-2xl border border-m3-outline-variant/65 bg-m3-surface-lowest px-3.5 py-2 m3-elevation-1"
              aria-label="Starhoreca home"
            >
              <img
                src="/images/starhoreca-logo.jpeg"
                alt={companyName}
                className="h-10 w-auto object-contain"
              />
            </Link>

            <p className="mt-3 text-right text-xs text-m3-on-surface-variant">
              Order wholesale supplies anytime from your kitchen mobile app
            </p>

            <div className="mt-3.5 flex flex-wrap justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setAppModalStore("Google Play")}
                aria-label="Get Starhoreca on Google Play"
                className="m3-state-layer inline-flex cursor-pointer items-center gap-2 rounded-2xl bg-m3-on-surface px-3.5 py-2 text-left text-white m3-elevation-1 transition hover:brightness-110"
              >
                <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" aria-hidden="true">
                  <path d="M3.6 2.3C3.2 2.7 3 3.3 3 4.1V19.9C3 20.7 3.2 21.3 3.6 21.7L3.7 21.8L12.6 12.9V12.7V12.5L3.7 3.6L3.6 2.3Z" fill="#32BBFF" />
                  <path d="M15.6 15.9L12.6 12.9V12.7V12.5L15.6 9.5L15.7 9.6L19.2 11.6C20.2 12.2 20.2 13.1 19.2 13.7L15.7 15.7L15.6 15.9Z" fill="#FFCE00" />
                  <path d="M15.7 15.7L12.6 12.7L3.6 21.7C3.9 22.1 4.5 22.1 5.2 21.7L15.7 15.7Z" fill="#F04E4E" />
                  <path d="M15.7 9.6L5.2 3.6C4.5 3.2 3.9 3.2 3.6 3.6L12.6 12.7L15.7 9.6Z" fill="#00E676" />
                </svg>
                <div className="leading-none">
                  <span className="block text-[9px] font-medium uppercase tracking-wide text-white/80">
                    Get it on
                  </span>
                  <span className="mt-0.5 block text-xs font-bold text-white">
                    Google Play
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setAppModalStore("App Store")}
                aria-label="Download Starhoreca on the App Store"
                className="m3-state-layer inline-flex cursor-pointer items-center gap-2 rounded-2xl bg-m3-on-surface px-3.5 py-2 text-left text-white m3-elevation-1 transition hover:brightness-110"
              >
                <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0 fill-current" aria-hidden="true">
                  <path d="M18.71 19.5C17.88 20.74 17 21.95 15.66 21.97C14.32 22 13.89 21.18 12.37 21.18C10.84 21.18 10.37 21.95 9.1 22C7.79 22.05 6.8 20.68 5.96 19.47C4.25 17 2.94 12.45 4.7 9.39C5.57 7.87 7.13 6.91 8.82 6.88C10.1 6.86 11.32 7.75 12.1 7.75C12.89 7.75 14.37 6.68 15.92 6.84C16.57 6.87 18.39 7.1 19.56 8.82C19.47 8.88 17.39 10.1 17.41 12.63C17.44 15.65 20.06 16.66 20.09 16.67C20.06 16.74 19.67 18.11 18.71 19.5ZM13 3.5C13.73 2.67 14.94 2.04 15.94 2C16.07 3.17 15.6 4.35 14.9 5.19C14.21 6.04 13.07 6.7 11.95 6.61C11.8 5.46 12.36 4.26 13 3.5Z" />
                </svg>
                <div className="leading-none">
                  <span className="block text-[9px] font-medium text-white/80">
                    Download on the
                  </span>
                  <span className="mt-0.5 block text-xs font-bold text-white">
                    App Store
                  </span>
                </div>
              </button>
            </div>
          </div>
        </div>

        {/* Bottom Legal / FSSAI Bar */}
        <div className="mt-10 flex items-center justify-between border-t border-m3-outline-variant/50 pt-6 text-xs text-m3-on-surface-variant">
          {fssai ? (
            <div className="inline-flex w-fit items-center gap-2 rounded-full bg-m3-success-container px-3.5 py-1 font-semibold text-m3-on-success-container">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              <span>FSSAI License No. {fssai}</span>
            </div>
          ) : (
            <div />
          )}

          <p>Copyright &copy; 2026 {companyName}. All Rights Reserved.</p>
        </div>
      </div>

      {/* M3 App Store Dialog */}
      {appModalStore && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="app-download-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F3A]/45 p-4 backdrop-blur-[2px]"
          onClick={() => setAppModalStore(null)}
        >
          <div
            className="w-full max-w-md rounded-[28px] border border-m3-outline-variant/60 bg-m3-surface-lowest p-6 m3-elevation-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-m3-primary text-m3-tertiary-container">
                  <Smartphone className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-m3-tertiary">
                    {appModalStore}
                  </p>
                  <h3
                    id="app-download-title"
                    className="font-display text-lg font-bold text-m3-on-surface"
                  >
                    Starhoreca Kitchen Mobile App
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAppModalStore(null)}
                aria-label="Close app download dialog"
                className="m3-state-layer flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-m3-on-surface-variant"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <p className="mt-4 text-sm leading-relaxed text-m3-on-surface-variant">
              Chef &amp; manager ordering on iOS and Android lets your kitchen team
              repeat daily par-level POs in 2 taps, track reefer vans live, and
              download GST invoices on the go.
            </p>

            <ul className="mt-4 space-y-2 rounded-2xl bg-m3-surface-low p-4 text-xs text-m3-on-surface">
              <li className="flex items-center gap-2 font-medium">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-m3-success" aria-hidden="true" />
                1-tap clone for yesterday&rsquo;s 6 AM kitchen order
              </li>
              <li className="flex items-center gap-2 font-medium">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-m3-success" aria-hidden="true" />
                Photo quality claim &amp; instant digital credit notes
              </li>
              <li className="flex items-center gap-2 font-medium">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-m3-success" aria-hidden="true" />
                Multi-outlet approval &amp; Net-15 credit ledger
              </li>
            </ul>

            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setAppModalStore(null)}
                className="m3-state-layer h-10 cursor-pointer rounded-full border border-m3-outline px-5 text-xs font-semibold text-m3-primary"
              >
                Close
              </button>
              <Link
                to="/catalogue"
                onClick={() => setAppModalStore(null)}
                className="m3-state-layer inline-flex h-10 items-center rounded-full bg-m3-primary px-5 text-xs font-semibold text-m3-on-primary"
              >
                Order on Web Catalogue
              </Link>
            </div>
          </div>
        </div>
      )}
    </footer>
  );
}
