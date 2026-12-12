import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Building,
  Check,
  Clock,
  MapPin,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { useStore } from "../context/StoreContext";
import { CITIES } from "../data/catalog";
import type { CityOption } from "../types/store";

const PINCODE_PREFIX_TO_CITY_ID: Array<{ prefixes: string[]; cityId: string }> = [
  { prefixes: ["110", "122", "201", "121"], cityId: "delhi-ncr" },
  { prefixes: ["400", "401", "410"], cityId: "mumbai" },
  { prefixes: ["560", "562"], cityId: "bengaluru" },
  { prefixes: ["500", "501"], cityId: "hyderabad" },
  { prefixes: ["411", "412"], cityId: "pune" },
  { prefixes: ["600", "602", "603"], cityId: "chennai" },
  { prefixes: ["700", "711"], cityId: "kolkata" },
  { prefixes: ["380", "382"], cityId: "ahmedabad" },
  { prefixes: ["302", "303"], cityId: "jaipur" },
  { prefixes: ["160", "134", "140"], cityId: "chandigarh" },
];

interface PincodeCheckResult {
  matchedCity: CityOption | null;
  message: string;
  isServiceable: boolean;
}

function resolvePincodeOrArea(rawInput: string): PincodeCheckResult {
  const query = rawInput.trim();
  if (!query) {
    return {
      matchedCity: null,
      message: "Enter a 6-digit pincode or restaurant hub name.",
      isServiceable: false,
    };
  }

  const digitsOnly = query.replace(/\s+/g, "");
  if (/^\d+$/.test(digitsOnly)) {
    if (digitsOnly.length !== 6) {
      return {
        matchedCity: null,
        message: "Please enter a valid 6-digit Indian pincode (e.g. 110001).",
        isServiceable: false,
      };
    }

    const prefix3 = digitsOnly.slice(0, 3);
    const matchEntry = PINCODE_PREFIX_TO_CITY_ID.find((entry) =>
      entry.prefixes.includes(prefix3)
    );
    const matchedCity = matchEntry
      ? CITIES.find((c) => c.id === matchEntry.cityId) ?? null
      : null;

    if (matchedCity) {
      return {
        matchedCity,
        message: `Serviceable! Pincode ${digitsOnly} maps to our ${matchedCity.name} hub (${matchedCity.deliveryEta}).`,
        isServiceable: true,
      };
    }

    return {
      matchedCity: null,
      message: `Pincode ${digitsOnly} is outside our primary metro zones. Select your nearest city hub below for scheduled delivery.`,
      isServiceable: false,
    };
  }

  const lower = query.toLowerCase();
  const areaCity =
    CITIES.find(
      (city) =>
        city.name.toLowerCase().includes(lower) ||
        city.state.toLowerCase().includes(lower) ||
        city.popularAreas.some((area) => area.toLowerCase().includes(lower))
    ) ?? null;

  if (areaCity) {
    return {
      matchedCity: areaCity,
      message: `"${query}" is served by ${areaCity.name} (${areaCity.hubCount} cold-chain hubs • ${areaCity.deliveryEta}).`,
      isServiceable: true,
    };
  }

  return {
    matchedCity: null,
    message: `No direct cluster matched "${query}". Pick from our 10 flagship metro hubs below.`,
    isServiceable: false,
  };
}

export function LocationModal() {
  const { isLocationModalOpen, closeLocationModal, selectedCity, selectCity } =
    useStore();

  const [citySearch, setCitySearch] = useState("");
  const [pincodeInput, setPincodeInput] = useState("");
  const [pincodeResult, setPincodeResult] = useState<PincodeCheckResult | null>(null);

  useEffect(() => {
    if (!isLocationModalOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeLocationModal();
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isLocationModalOpen, closeLocationModal]);

  const filteredCities = useMemo(() => {
    const q = citySearch.trim().toLowerCase();
    if (!q) return CITIES;
    return CITIES.filter(
      (city) =>
        city.name.toLowerCase().includes(q) ||
        city.state.toLowerCase().includes(q) ||
        city.popularAreas.some((area) => area.toLowerCase().includes(q))
    );
  }, [citySearch]);

  if (!isLocationModalOpen) {
    return null;
  }

  const handlePincodeSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPincodeResult(resolvePincodeOrArea(pincodeInput));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="location-modal-title"
    >
      <div
        className="fixed inset-0 bg-[#0B1F3A]/45 backdrop-blur-[2px]"
        onClick={closeLocationModal}
        aria-hidden="true"
      />

      <div className="relative z-10 flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-[28px] border border-m3-outline-variant/60 bg-m3-surface-lowest m3-elevation-4 sm:rounded-[28px]">
        <div className="flex items-start justify-between gap-4 border-b border-m3-outline-variant/50 bg-m3-surface-low px-6 py-5">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-m3-primary-container px-3 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-m3-on-primary-container">
              <MapPin className="h-3 w-3" />
              130+ Active Supply Cities
            </div>
            <h2
              id="location-modal-title"
              className="mt-2 font-display text-xl font-bold text-m3-on-surface"
            >
              Select your delivery city
            </h2>
            <p className="mt-0.5 text-xs text-m3-on-surface-variant sm:text-sm">
              Wholesale pricing, hub inventory, and scheduled delivery slots
              adjust to your outlet location.
            </p>
          </div>

          <button
            type="button"
            onClick={closeLocationModal}
            aria-label="Close city selection modal"
            className="m3-state-layer flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-m3-on-surface-variant"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* M3 Search + Pincode Check */}
        <div className="grid gap-3 border-b border-m3-outline-variant/45 bg-m3-surface-lowest px-6 py-4 sm:grid-cols-2">
          <div className="relative">
            <label htmlFor="city-search-input" className="sr-only">
              Search city or restaurant cluster
            </label>
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-m3-on-surface-variant" />
            <input
              id="city-search-input"
              type="text"
              value={citySearch}
              onChange={(e) => setCitySearch(e.target.value)}
              placeholder="Filter cities or areas (e.g. Koramangala)..."
              className="h-10 w-full rounded-full border border-transparent bg-m3-surface-container pl-10 pr-8 text-sm text-m3-on-surface placeholder:text-m3-on-surface-variant/75 focus:border-m3-outline-variant focus:bg-m3-surface-lowest focus:outline-none"
            />
            {citySearch && (
              <button
                type="button"
                onClick={() => setCitySearch("")}
                aria-label="Clear city filter"
                className="absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer text-m3-on-surface-variant hover:text-m3-on-surface"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <form onSubmit={handlePincodeSubmit} className="flex gap-2">
            <label htmlFor="pincode-quick-check" className="sr-only">
              Check pincode or area serviceability
            </label>
            <input
              id="pincode-quick-check"
              type="text"
              value={pincodeInput}
              onChange={(e) => {
                setPincodeInput(e.target.value);
                if (!e.target.value.trim()) setPincodeResult(null);
              }}
              placeholder="Check pincode (e.g. 560038)..."
              className="h-10 min-w-0 flex-1 rounded-full border border-m3-outline-variant bg-m3-surface-low px-4 text-sm text-m3-on-surface placeholder:text-m3-on-surface-variant/75 focus:border-m3-primary focus:bg-m3-surface-lowest focus:outline-none"
            />
            <button
              type="submit"
              className="m3-state-layer h-10 shrink-0 cursor-pointer rounded-full bg-m3-primary px-5 text-xs font-semibold text-m3-on-primary"
            >
              Check
            </button>
          </form>

          {pincodeResult && (
            <div
              className={`sm:col-span-2 flex flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-2.5 text-xs ${
                pincodeResult.isServiceable
                  ? "bg-m3-success-container text-m3-on-success-container"
                  : "bg-m3-error-container text-m3-on-error-container"
              }`}
            >
              <span className="font-medium">{pincodeResult.message}</span>
              {pincodeResult.matchedCity && (
                <button
                  type="button"
                  onClick={() => selectCity(pincodeResult.matchedCity!.name)}
                  className="m3-state-layer h-7 cursor-pointer rounded-full bg-m3-success px-3 text-xs font-semibold text-white"
                >
                  Select {pincodeResult.matchedCity.name}
                </button>
              )}
            </div>
          )}
        </div>

        {/* City Selection Cards */}
        <div className="flex-1 overflow-y-auto bg-m3-surface p-6">
          {filteredCities.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-m3-outline-variant bg-m3-surface-lowest p-8 text-center">
              <p className="text-sm font-semibold text-m3-on-surface">
                No city hubs matched &ldquo;{citySearch}&rdquo;
              </p>
              <p className="mt-1 text-xs text-m3-on-surface-variant">
                Try searching by state name or major restaurant cluster.
              </p>
              <button
                type="button"
                onClick={() => setCitySearch("")}
                className="m3-state-layer mt-4 h-9 cursor-pointer rounded-full bg-m3-primary px-5 text-xs font-semibold text-m3-on-primary"
              >
                Show All 10 Flagship Cities
              </button>
            </div>
          ) : (
            <div className="grid gap-3.5 sm:grid-cols-2">
              {filteredCities.map((city) => {
                const isSelected = selectedCity === city.name;

                return (
                  <button
                    key={city.id}
                    type="button"
                    onClick={() => selectCity(city.name)}
                    className={`m3-state-layer group flex cursor-pointer flex-col justify-between rounded-2xl border p-4 text-left transition ${
                      isSelected
                        ? "border-m3-primary bg-m3-secondary-container/65 m3-elevation-1"
                        : "border-m3-outline-variant/65 bg-m3-surface-lowest hover:border-m3-primary/40 m3-elevation-1"
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="font-display text-base font-bold text-m3-on-surface">
                              {city.name}
                            </h3>
                            {isSelected && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-m3-primary px-2 py-0.5 text-[10px] font-bold text-m3-on-primary">
                                <Check className="h-2.5 w-2.5" />
                                Active
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-m3-on-surface-variant">{city.state}</p>
                        </div>

                        <span className="inline-flex items-center gap-1 rounded-full bg-m3-surface-container px-2.5 py-1 text-[11px] font-semibold text-m3-on-surface">
                          <Building className="h-3 w-3 text-m3-primary" />
                          {city.hubCount} {city.hubCount === 1 ? "Hub" : "Hubs"}
                        </span>
                      </div>

                      <div className="mt-2.5 flex items-center gap-1.5 text-xs font-medium text-m3-success">
                        <Clock className="h-3.5 w-3.5 shrink-0" />
                        <span>{city.deliveryEta}</span>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-1.5 border-t border-m3-outline-variant/45 pt-2.5">
                      {city.popularAreas.map((area) => (
                        <span
                          key={area}
                          className="rounded-lg bg-m3-surface-low px-2 py-0.5 text-[11px] text-m3-on-surface-variant"
                        >
                          {area}
                        </span>
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-m3-outline-variant/50 bg-m3-surface-low px-6 py-3 text-xs text-m3-on-surface-variant">
          <span className="flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-m3-primary" />
            Showing top 10 metro food-park hubs out of 130+ serviced cities
          </span>
          {selectedCity && (
            <span className="font-semibold text-m3-on-surface">
              Current hub: {selectedCity}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
