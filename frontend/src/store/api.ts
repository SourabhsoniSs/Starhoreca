import {
  createApi,
  fetchBaseQuery,
  type BaseQueryFn,
  type FetchArgs,
  type FetchBaseQueryError,
} from "@reduxjs/toolkit/query/react";
import type { Role } from "../types/api";
import { authActions, type AuthState } from "./slices";

export const API_BASE = import.meta.env.VITE_API_BASE_URL || "/api";

/** Which panel's session a request belongs to, decided by its URL. */
export const roleForUrl = (url: string): Role => (url.startsWith("/admin") ? "admin" : "customer");

const rawBaseQuery = (role: Role) =>
  fetchBaseQuery({
    baseUrl: API_BASE,
    prepareHeaders: (headers, { getState }) => {
      const token = (getState() as { auth: AuthState }).auth[role]?.token;
      if (token) headers.set("Authorization", `Bearer ${token}`);
      return headers;
    },
  });

const baseQuery: BaseQueryFn<string | FetchArgs, unknown, FetchBaseQueryError> = async (args, api, extra) => {
  const url = typeof args === "string" ? args : args.url;
  // "panel" in params overrides the URL rule (used for shared endpoints like /auth/logout)
  const panel = typeof args === "string" ? undefined : (args.params?.panel as Role | undefined);
  const role = panel ?? roleForUrl(url);
  if (panel && typeof args !== "string") {
    const { panel: _drop, ...params } = args.params ?? {};
    args = { ...args, params };
  }
  const tokenOf = () => (api.getState() as { auth: AuthState }).auth[role]?.token;
  const sentWith = tokenOf();
  const result = await rawBaseQuery(role)(args, api, extra);
  // expired / revoked token: drop that panel's session so the UI shows its login. Only if it is
  // still the session the request was sent with: after a password change or a fresh sign-in, a
  // late answer to a request made with the old token must not sign the new session out.
  if (result.error?.status === 401 && !url.startsWith("/auth/login") && sentWith && tokenOf() === sentWith) {
    api.dispatch(authActions.clearSession(role));
  }
  return result;
};

export const api = createApi({
  reducerPath: "api",
  baseQuery,
  tagTypes: [
    "Catalog",
    "Me",
    "Order",
    "Payment",
    "Ticket",
    "Return",
    "Customer",
    "Product",
    "Category",
    "Pricing",
    "Staff",
    "Settings",
    "Dashboard",
    "Content",
    "Purchase",
    "Supplier",
    "Standing",
    "Team",
    "Audit",
  ],
  endpoints: () => ({}),
});

/** Human-readable message from an RTK Query / fetch error. */
export const errorMessage = (error: unknown, fallback = "Something went wrong"): string => {
  if (!error || typeof error !== "object") return fallback;
  const e = error as { data?: { message?: string }; error?: string; status?: unknown; message?: string };
  if (e.data?.message) return e.data.message;
  if (e.status === "FETCH_ERROR") return "Cannot reach the server. Is the API running?";
  return e.error || e.message || fallback;
};
