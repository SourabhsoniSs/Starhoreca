import { Component, type ErrorInfo, type ReactNode } from "react";

/**
 * Catches a crash in any page so the rest of the app keeps working: instead of a blank white
 * screen the user sees what happened and can retry. `resetKey` (the current path) clears the
 * error when the user navigates elsewhere.
 */
export class ErrorBoundary extends Component<{ children: ReactNode; resetKey?: string }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("[app] page crashed", error, info.componentStack);
  }

  componentDidUpdate(prev: { resetKey?: string }) {
    if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null });
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    // after a new release, an old tab may ask for page code that no longer exists: a reload fixes it
    const staleCode = /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module/i.test(
      error.message
    );
    return (
      <div role="alert" className="mx-auto max-w-lg px-4 py-16 text-center">
        <h1 className="font-display text-2xl font-extrabold text-m3-on-surface">Something went wrong</h1>
        <p className="mt-2 text-sm text-m3-on-surface-variant">
          {staleCode
            ? "A newer version of the site is available. Reload the page to continue."
            : "This page hit an unexpected problem. Your cart and account are safe. Reload the page to try again."}
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="m3-state-layer inline-flex h-10 items-center rounded-full bg-m3-primary px-6 text-sm font-semibold text-m3-on-primary"
          >
            Reload page
          </button>
          {!staleCode && (
            <button
              type="button"
              onClick={() => this.setState({ error: null })}
              className="m3-state-layer inline-flex h-10 items-center rounded-full border border-m3-outline px-6 text-sm font-semibold text-m3-primary"
            >
              Try again
            </button>
          )}
        </div>
      </div>
    );
  }
}