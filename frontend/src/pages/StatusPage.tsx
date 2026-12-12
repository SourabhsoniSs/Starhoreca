import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  AlertCircle,
  ArrowRight,
  Database,
  RefreshCw,
  Server,
} from "lucide-react";
import { fetchHealth, getErrorMessage } from "../services/health";
import type { HealthResponse } from "../types/api";

export function StatusPage() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const loadHealth = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchHealth();
      setHealth(data);
    } catch (err) {
      setHealth(null);
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHealth();
  }, [loadHealth]);

  const dbConnected = health?.database.connected ?? false;

  return (
    <div className="min-h-screen bg-m3-surface py-8 sm:py-12">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        {/* Header Card */}
        <section className="rounded-[24px] border border-m3-outline-variant/65 bg-m3-surface-lowest p-6 m3-elevation-1">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-m3-primary-container px-3 py-1 text-xs font-bold uppercase tracking-wider text-m3-on-primary-container">
                <Activity className="h-3.5 w-3.5" />
                Starhoreca Platform Telemetry
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-m3-on-surface">
                System &amp; API Health Status
              </h1>
              <p className="text-sm text-m3-on-surface-variant">
                Live MERN diagnostics checking Express + Mongoose connectivity
                over{" "}
                <code className="rounded-lg bg-m3-surface-container px-2 py-0.5 text-xs font-semibold text-m3-primary">
                  /api/health
                </code>
              </p>
            </div>

            <button
              type="button"
              onClick={() => void loadHealth()}
              disabled={loading}
              className="m3-state-layer inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-full bg-m3-primary px-5 text-sm font-bold text-m3-on-primary m3-elevation-1 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RefreshCw
                className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
              />
              {loading ? "Checking..." : "Refresh Health"}
            </button>
          </div>
        </section>

        {/* Live Status Cards */}
        <section className="grid gap-4 sm:grid-cols-2">
          {/* Backend API Card */}
          <div className="space-y-4 rounded-[24px] border border-m3-outline-variant/65 bg-m3-surface-lowest p-6 m3-elevation-1">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-m3-primary-container text-m3-on-primary-container">
                  <Server className="h-4 w-4" />
                </div>
                <h2 className="font-display text-base font-bold text-m3-on-surface">
                  Backend API
                </h2>
              </div>

              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
                  loading
                    ? "bg-m3-surface-container text-m3-on-surface-variant"
                    : error
                      ? "bg-m3-error-container text-m3-on-error-container"
                      : "bg-m3-success-container text-m3-on-success-container"
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    loading
                      ? "bg-m3-outline"
                      : error
                        ? "bg-m3-error"
                        : "bg-m3-success"
                  }`}
                />
                {loading ? "Checking" : error ? "Offline" : "Online"}
              </span>
            </div>

            {error ? (
              <div className="space-y-2.5 rounded-2xl bg-m3-error-container p-4 text-xs text-m3-on-error-container">
                <div className="flex items-start gap-2 font-semibold">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
                <p className="leading-relaxed opacity-90">
                  Start the backend server with{" "}
                  <code className="rounded bg-white/80 px-1.5 py-0.5 font-mono text-m3-on-surface">
                    npm run dev
                  </code>{" "}
                  in{" "}
                  <code className="rounded bg-white/80 px-1.5 py-0.5 font-mono text-m3-on-surface">
                    backend/
                  </code>{" "}
                  or from the project root.
                </p>
              </div>
            ) : health ? (
              <dl className="divide-y divide-m3-outline-variant/45 rounded-2xl border border-m3-outline-variant/50 bg-m3-surface-low px-4 text-xs">
                <div className="flex items-center justify-between py-2.5">
                  <dt className="font-medium text-m3-on-surface-variant">Service</dt>
                  <dd className="font-mono font-semibold text-m3-on-surface">
                    {health.service}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <dt className="font-medium text-m3-on-surface-variant">Environment</dt>
                  <dd className="font-mono font-semibold text-m3-on-surface">
                    {health.environment}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <dt className="font-medium text-m3-on-surface-variant">Uptime</dt>
                  <dd className="font-mono font-semibold text-m3-on-surface tabular-nums">
                    {health.uptimeSeconds}s
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <dt className="font-medium text-m3-on-surface-variant">Last Check</dt>
                  <dd className="font-mono text-m3-on-surface-variant">
                    {new Date(health.timestamp).toLocaleTimeString()}
                  </dd>
                </div>
              </dl>
            ) : (
              <p className="text-xs text-m3-on-surface-variant">Fetching API health...</p>
            )}
          </div>

          {/* MongoDB Card */}
          <div className="space-y-4 rounded-[24px] border border-m3-outline-variant/65 bg-m3-surface-lowest p-6 m3-elevation-1">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-m3-success-container text-m3-on-success-container">
                  <Database className="h-4 w-4" />
                </div>
                <h2 className="font-display text-base font-bold text-m3-on-surface">
                  MongoDB (Mongoose)
                </h2>
              </div>

              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
                  loading || error
                    ? "bg-m3-surface-container text-m3-on-surface-variant"
                    : dbConnected
                      ? "bg-m3-success-container text-m3-on-success-container"
                      : "bg-m3-warning-container text-m3-on-warning-container"
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    loading || error
                      ? "bg-m3-outline"
                      : dbConnected
                        ? "bg-m3-success"
                        : "bg-m3-warning"
                  }`}
                />
                {loading
                  ? "Checking"
                  : error
                    ? "Unknown"
                    : (health?.database.state ?? "disconnected")}
              </span>
            </div>

            {health ? (
              dbConnected ? (
                <dl className="divide-y divide-m3-outline-variant/45 rounded-2xl border border-m3-outline-variant/50 bg-m3-surface-low px-4 text-xs">
                  <div className="flex items-center justify-between py-2.5">
                    <dt className="font-medium text-m3-on-surface-variant">Database</dt>
                    <dd className="font-mono font-semibold text-m3-on-surface">
                      {health.database.name ?? "—"}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2.5">
                    <dt className="font-medium text-m3-on-surface-variant">Host</dt>
                    <dd className="font-mono font-semibold text-m3-on-surface">
                      {health.database.host ?? "—"}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2.5">
                    <dt className="font-medium text-m3-on-surface-variant">Status</dt>
                    <dd className="font-mono font-semibold text-m3-success">
                      {health.status}
                    </dd>
                  </div>
                </dl>
              ) : (
                <div className="rounded-2xl bg-m3-warning-container p-4 text-xs leading-relaxed text-m3-on-warning-container">
                  MongoDB is currently{" "}
                  <span className="font-bold">
                    {health.database.state}
                  </span>
                  . Start local MongoDB or set{" "}
                  <code className="rounded bg-white/80 px-1.5 py-0.5 font-mono text-m3-on-surface">
                    MONGO_URI
                  </code>{" "}
                  in{" "}
                  <code className="rounded bg-white/80 px-1.5 py-0.5 font-mono text-m3-on-surface">
                    backend/.env
                  </code>
                  , then restart the backend.
                </div>
              )
            ) : (
              <div className="rounded-2xl bg-m3-surface-low p-4 text-xs text-m3-on-surface-variant">
                Waiting for backend health response from Express API.
              </div>
            )}
          </div>
        </section>

        {/* Architecture & Navigation Strip */}
        <section className="rounded-[24px] border border-m3-outline-variant/65 bg-m3-surface-lowest p-6 m3-elevation-1">
          <div className="mb-4 flex flex-col gap-4 border-b border-m3-outline-variant/50 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-base font-bold text-m3-on-surface">
                MERN Runtime &amp; Storefront Endpoints
              </h2>
              <p className="text-xs text-m3-on-surface-variant">
                Active services backing Starhoreca&apos;s wholesale storefront
              </p>
            </div>

            <Link
              to="/catalogue"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-m3-primary hover:underline"
            >
              Return to Wholesale Catalogue
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 text-xs text-m3-on-surface-variant">
            <div className="rounded-2xl border border-m3-outline-variant/50 bg-m3-surface-low p-4 space-y-2">
              <p className="font-display text-xs font-bold uppercase tracking-wider text-m3-on-surface">
                backend/src
              </p>
              <ul className="space-y-1 font-mono text-[11px]">
                <li>config/env.ts — typed environment config</li>
                <li>config/db.ts — Mongoose connection lifecycle</li>
                <li>routes/index.ts — /api route registry</li>
                <li>controllers/health.controller.ts — /api/health</li>
                <li>middleware/errorHandler.ts — JSON error handler</li>
              </ul>
            </div>

            <div className="rounded-2xl border border-m3-outline-variant/50 bg-m3-surface-low p-4 space-y-2">
              <p className="font-display text-xs font-bold uppercase tracking-wider text-m3-on-surface">
                frontend/src
              </p>
              <ul className="space-y-1 font-mono text-[11px]">
                <li>store/api.ts — RTK Query API client</li>
                <li>services/health.ts — typed /api/health client</li>
                <li>context/StoreContext.tsx — cart, city &amp; auth state</li>
                <li>pages/CataloguePage.tsx — filterable B2B SKUs</li>
                <li>pages/StatusPage.tsx — live system health view</li>
              </ul>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
