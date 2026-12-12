import { TRUST_METRICS } from "../data/catalog";
import type { TrustMetric } from "../types/store";

export function MetricsStrip() {
  return (
    <section
      aria-label="Starhoreca scale and partner trust metrics"
      className="border-b border-m3-outline-variant/50 bg-m3-surface-low py-8 sm:py-10"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-2 gap-y-6 sm:grid-cols-4 sm:divide-x sm:divide-m3-outline-variant/60">
          {TRUST_METRICS.map((metric: TrustMetric) => (
            <div
              key={metric.id}
              className="flex flex-col items-center px-3 text-center sm:px-6"
            >
              <p className="font-display text-3xl font-extrabold tracking-tight text-m3-primary tabular-nums sm:text-[34px]">
                {metric.value}
              </p>
              <p className="mt-1 text-xs font-medium text-m3-on-surface-variant sm:text-sm">
                {metric.label}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
