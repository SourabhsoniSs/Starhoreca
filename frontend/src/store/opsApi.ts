import type { ApiUser, Paged } from "../types/api";
import { api } from "./api";
import { newIdempotencyKey } from "../lib/idempotency";

/** Endpoints for purchasing, standing orders, team access, audit log, global search and CSV import. */

type Params = Record<string, string | number | boolean | undefined>;

export type AdminRole = "owner" | "manager" | "accountant" | "warehouse" | "custom";
export const ADMIN_AREAS = [
  "dashboard", "orders", "catalog", "inventory", "purchases", "customers", "delivery",
  "finance", "support", "reports", "content", "settings", "team",
] as const;
export type Area = (typeof ADMIN_AREAS)[number];

export interface Payable {
  billed: number;
  paid: number;
  overdue: number;
  openBills: number;
  advance: number;
  balance: number;
}

export interface Supplier {
  _id: string;
  name: string;
  contactName?: string;
  phone?: string;
  email?: string;
  gstin?: string;
  address?: string;
  paymentTermsDays: number;
  leadTimeDays: number;
  notes?: string;
  isActive: boolean;
  payable?: Payable | null;
}

export type PoStatus = "draft" | "ordered" | "partial" | "received" | "closed" | "cancelled";

export interface PoItem {
  _id: string;
  product: string;
  sku: string;
  name: string;
  packSize?: string;
  quantity: number;
  receivedQty: number;
  unitCost: number;
  gstRate: number;
}

export interface PurchaseOrder {
  _id: string;
  poNumber: string;
  supplier: string | Supplier;
  supplierName: string;
  status: PoStatus;
  items: PoItem[];
  orderedTotal: number;
  receivedValue: number;
  amountPaid: number;
  paymentStatus: "unpaid" | "partial" | "paid";
  expectedDate?: string;
  dueDate?: string;
  notes?: string;
  receipts?: { _id: string; at: string; by?: { name: string }; supplierInvoiceNo?: string; note?: string; value: number; lines: { name: string; quantity: number }[] }[];
  statusHistory?: { status: string; at: string; by?: { name: string }; note?: string }[];
  createdAt: string;
}

export interface SupplierPaymentRow {
  _id: string;
  paymentNumber: string;
  supplier: { _id: string; name: string } | string;
  amount: number;
  mode: string;
  reference?: string;
  note?: string;
  paidAt: string;
  allocations: { po: string; poNumber: string; amount: number }[];
  unallocated: number;
  recordedBy?: { name: string };
  voided?: boolean;
  voidReason?: string;
}

export interface ReorderRow {
  product: { _id: string; name: string; sku: string; packSize?: string; gstRate: number };
  stock: number;
  lowStockThreshold: number;
  sold30d: number;
  perDay: number;
  daysLeft: number | null;
  onOrder: number;
  suggested: number;
  lastSupplier: { _id: string; name: string } | null;
  unitCost: number;
}

export interface StandingOrder {
  _id: string;
  code: string;
  name?: string;
  customer: (ApiUser & { _id: string }) | string;
  addressId?: string;
  items: { product: { _id: string; name: string; sku: string; packSize?: string; price: number; stock: number; unitLabel?: string } | string; quantity: number }[];
  frequency: "daily" | "weekly";
  daysOfWeek: number[];
  runTime: string;
  deliverySlot?: string;
  paymentMode: "cod" | "credit" | "prepaid";
  notes?: string;
  isActive: boolean;
  nextRunAt?: string;
  lastRunAt?: string;
  lastOrder?: string;
  lastOrderNumber?: string;
  lastError?: string;
  runs: number;
}

export interface TeamMember {
  _id: string;
  name: string;
  email?: string;
  phone?: string;
  adminRole: AdminRole;
  adminAreas?: Area[];
  isActive: boolean;
  lastLoginAt?: string;
  createdAt: string;
}

export interface AuditEntry {
  _id: string;
  byName: string;
  by: string;
  method: string;
  path: string;
  action: string;
  entity: string;
  entityId?: string;
  details?: unknown;
  ip?: string;
  createdAt: string;
}

export interface SearchResult {
  type: "order" | "customer" | "product" | "supplier" | "purchase";
  id: string;
  title: string;
  sub: string;
  url: string;
}

export interface ImportResult {
  dryRun: boolean;
  results: { row: number; key: string; action: "create" | "update" | "skip" | "error"; message?: string }[];
  summary: { create: number; update: number; skip: number; error: number };
}

export const opsApi = api.injectEndpoints({
  endpoints: (b) => ({
    // keyed by user id so a different admin signing in on this browser never sees a cached role
    access: b.query<{ adminRole: AdminRole; areas: Area[] }, string>({ query: () => "/admin/access", providesTags: ["Team"] }),
    globalSearch: b.query<{ results: SearchResult[] }, string>({ query: (q) => ({ url: "/admin/search", params: { q } }) }),

    /* suppliers & purchasing */
    suppliers: b.query<{ items: Supplier[] }, Params>({ query: (params) => ({ url: "/admin/suppliers", params }), providesTags: ["Supplier"] }),
    saveSupplier: b.mutation<unknown, Partial<Supplier>>({
      query: ({ _id, payable: _p, ...body }) => (_id ? { url: `/admin/suppliers/${_id}`, method: "PATCH", body } : { url: "/admin/suppliers", method: "POST", body }),
      invalidatesTags: ["Supplier", "Purchase"],
    }),
    purchases: b.query<Paged<PurchaseOrder>, Params>({ query: (params) => ({ url: "/admin/purchases", params }), providesTags: ["Purchase"] }),
    purchase: b.query<{ po: PurchaseOrder; payments: SupplierPaymentRow[] }, string>({ query: (id) => `/admin/purchases/${id}`, providesTags: ["Purchase"] }),
    savePurchase: b.mutation<
      { po: PurchaseOrder },
      { _id?: string; supplier: string; items: { product: string; quantity: number; unitCost: number; gstRate?: number }[]; expectedDate?: string | null; notes?: string; status?: "draft" | "ordered" }
    >({
      query: ({ _id, ...body }) => (_id ? { url: `/admin/purchases/${_id}`, method: "PATCH", body } : { url: "/admin/purchases", method: "POST", body }),
      invalidatesTags: ["Purchase", "Supplier"],
    }),
    purchaseStatus: b.mutation<unknown, { id: string; status: "ordered" | "cancelled" | "closed"; note?: string }>({
      query: ({ id, ...body }) => ({ url: `/admin/purchases/${id}/status`, method: "POST", body }),
      invalidatesTags: ["Purchase", "Supplier"],
    }),
    receivePurchase: b.mutation<
      unknown,
      { id: string; lines: { item: string; quantity: number }[]; supplierInvoiceNo?: string; note?: string; unitCosts?: Record<string, number> }
    >({
      query: ({ id, ...body }) => ({ url: `/admin/purchases/${id}/receive`, method: "POST", body }),
      invalidatesTags: ["Purchase", "Supplier", "Product", "Catalog", "Dashboard"],
    }),
    supplierPayments: b.query<Paged<SupplierPaymentRow>, Params>({ query: (params) => ({ url: "/admin/supplier-payments", params }), providesTags: ["Purchase"] }),
    paySupplier: b.mutation<unknown, { supplier: string; amount: number; mode: string; reference?: string; note?: string; purchaseOrder?: string; paidAt?: string; idempotencyKey: string }>({
      query: ({ idempotencyKey, ...body }) => ({ url: "/admin/supplier-payments", method: "POST", body, headers: { "Idempotency-Key": idempotencyKey } }),
      invalidatesTags: ["Purchase", "Supplier"],
    }),
    voidSupplierPayment: b.mutation<unknown, { id: string; reason: string }>({
      query: ({ id, reason }) => ({ url: `/admin/supplier-payments/${id}/void`, method: "POST", body: { reason } }),
      invalidatesTags: ["Purchase", "Supplier"],
    }),
    payables: b.query<{ items: (Payable & { supplier: Supplier })[]; totals: { balance: number; overdue: number } }, void>({
      query: () => "/admin/payables",
      providesTags: ["Purchase", "Supplier"],
    }),
    reorder: b.query<{ coverDays: number; items: ReorderRow[] }, { coverDays?: number }>({
      query: (params) => ({ url: "/admin/reorder", params }),
      providesTags: ["Purchase", "Product"],
    }),

    /* standing orders */
    standingOrders: b.query<{ items: StandingOrder[] }, Params>({ query: (params) => ({ url: "/admin/standing-orders", params }), providesTags: ["Standing"] }),
    saveStandingOrder: b.mutation<unknown, Record<string, unknown> & { _id?: string }>({
      query: ({ _id, ...body }) => (_id ? { url: `/admin/standing-orders/${_id}`, method: "PATCH", body } : { url: "/admin/standing-orders", method: "POST", body }),
      invalidatesTags: ["Standing"],
    }),
    deleteStandingOrder: b.mutation<unknown, string>({ query: (id) => ({ url: `/admin/standing-orders/${id}`, method: "DELETE" }), invalidatesTags: ["Standing"] }),
    runStandingOrder: b.mutation<{ orderNumber: string }, string>({
      // a fresh key per run: a request retried on the way is not run twice (double clicks are also refused by the server)
      query: (id) => ({ url: `/admin/standing-orders/${id}/run`, method: "POST", headers: { "Idempotency-Key": newIdempotencyKey() } }),
      invalidatesTags: ["Standing", "Order", "Dashboard", "Product"],
    }),
    skipStandingOrder: b.mutation<unknown, string>({ query: (id) => ({ url: `/admin/standing-orders/${id}/skip`, method: "POST" }), invalidatesTags: ["Standing"] }),

    /* team & audit */
    team: b.query<{ items: TeamMember[] }, void>({ query: () => "/admin/team", providesTags: ["Team"] }),
    saveTeamMember: b.mutation<unknown, Partial<TeamMember> & { password?: string }>({
      query: ({ _id, ...body }) => (_id ? { url: `/admin/team/${_id}`, method: "PATCH", body } : { url: "/admin/team", method: "POST", body }),
      invalidatesTags: ["Team", "Audit"],
    }),
    audit: b.query<Paged<AuditEntry> & { entities: string[] }, Params>({ query: (params) => ({ url: "/admin/audit", params }), providesTags: ["Audit"] }),

    /* CSV import / export */
    exportProducts: b.mutation<{ columns: string[]; rows: Record<string, unknown>[] }, void>({ query: () => ({ url: "/admin/products/export" }) }),
    importProducts: b.mutation<ImportResult, { rows: Record<string, string>[]; dryRun: boolean }>({
      query: (body) => ({ url: "/admin/products/import", method: "POST", body }),
      invalidatesTags: (_r, _e, arg) => (arg.dryRun ? [] : ["Product", "Catalog", "Category", "Dashboard"]),
    }),
    exportPrices: b.mutation<{ rows: Record<string, unknown>[] }, void>({ query: () => ({ url: "/admin/pricing/export" }) }),
    importPrices: b.mutation<ImportResult, { rows: Record<string, string>[]; dryRun: boolean }>({
      query: (body) => ({ url: "/admin/pricing/import", method: "POST", body }),
      invalidatesTags: (_r, _e, arg) => (arg.dryRun ? [] : ["Pricing", "Catalog"]),
    }),
  }),
});

export const {
  useAccessQuery,
  useGlobalSearchQuery,
  useSuppliersQuery,
  useSaveSupplierMutation,
  usePurchasesQuery,
  usePurchaseQuery,
  useSavePurchaseMutation,
  usePurchaseStatusMutation,
  useReceivePurchaseMutation,
  useSupplierPaymentsQuery,
  usePaySupplierMutation,
  useVoidSupplierPaymentMutation,
  usePayablesQuery,
  useReorderQuery,
  useStandingOrdersQuery,
  useSaveStandingOrderMutation,
  useDeleteStandingOrderMutation,
  useRunStandingOrderMutation,
  useSkipStandingOrderMutation,
  useTeamQuery,
  useSaveTeamMemberMutation,
  useAuditQuery,
  useExportProductsMutation,
  useImportProductsMutation,
  useExportPricesMutation,
  useImportPricesMutation,
} = opsApi;
