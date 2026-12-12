import type { ApiUser, Dues, Order, Paged, Payment, ReturnRequest, Ticket } from "../types/api";
import type { FaqItem, HeroBanner, PartnerTestimonial } from "../types/store";
import { api } from "./api";

type Params = Record<string, string | number | boolean | undefined>;
type Row = Record<string, unknown>;

export interface AdminCategory {
  _id: string;
  slug: string;
  name: string;
  shortName?: string;
  description?: string;
  iconName?: string;
  image?: string;
  badge?: string;
  featured?: boolean;
  sortOrder?: number;
  isActive: boolean;
  productCount?: number;
}

export interface AdminProduct {
  _id: string;
  slug: string;
  sku: string;
  name: string;
  brand?: string;
  category: { _id: string; name: string; slug: string } | string;
  description?: string;
  packSize?: string;
  unitLabel?: string;
  mrp: number;
  price: number;
  costPrice?: number;
  slabs: { minQty: number; price: number }[];
  hsn?: string;
  gstRate: number;
  minOrderQty: number;
  maxOrderQty: number;
  stock: number;
  lowStockThreshold: number;
  binLocation?: string;
  trackInventory: boolean;
  image?: string;
  imageMode?: "cutout" | "photo";
  dietaryType?: string;
  badge?: string;
  deliveryTag?: string;
  shelfLife?: string;
  origin?: string;
  tags?: string[];
  isActive: boolean;
  updatedAt: string;
}

export interface AdminProductSection {
  _id: string;
  title: string;
  subtitle?: string;
  categorySlug?: string;
  products: { _id: string; name: string; sku: string; image?: string; price: number; packSize?: string }[];
  includeCategoryProducts: boolean;
  sortOrder: number;
  isActive: boolean;
}

export interface StockMove {
  _id: string;
  product: { _id: string; name: string; sku: string };
  type: string;
  quantity: number;
  balanceAfter: number;
  reference?: string;
  note?: string;
  by?: { name: string; role: string };
  createdAt: string;
}

export interface CustomerPriceRow {
  _id: string;
  customer: { _id: string; name: string; phone?: string; business?: { name?: string } };
  product: { _id: string; name: string; sku: string; price: number; mrp: number; packSize?: string };
  price: number;
  validTill?: string;
  note?: string;
}

export type AdminCustomer = ApiUser & { dues: Dues | null };
export type StaffMember = ApiUser & { activeOrders: number; pendingCash: number };

/** Each block is only sent when the signed-in staff member can open the section it belongs to. */
export interface Dashboard {
  today?: { revenue: number; returns: number; orders: number };
  month?: { revenue: number; returns: number; orders: number; activeCustomers: number };
  customers?: { total: number; pendingVerification: number; verified: number };
  ordersByStatus?: Record<string, number>;
  series?: { date: string; revenue: number; returns: number; orders: number }[];
  lowStock?: { _id: string; name: string; sku: string; stock: number; lowStockThreshold: number }[];
  recentOrders?: Order[];
  receivable?: number;
  overdue?: number;
  pendingCash?: { total: number; count: number };
  openTickets?: number;
  openReturns?: number;
}

export const adminApi = api.injectEndpoints({
  endpoints: (b) => ({
    dashboard: b.query<Dashboard, void>({ query: () => "/admin/dashboard", providesTags: ["Dashboard"] }),

    /* catalog */
    adminCategories: b.query<{ items: AdminCategory[] }, void>({
      query: () => "/admin/categories",
      providesTags: ["Category"],
    }),
    saveCategory: b.mutation<unknown, Partial<AdminCategory>>({
      query: ({ _id, productCount: _pc, ...body }) =>
        _id ? { url: `/admin/categories/${_id}`, method: "PATCH", body } : { url: "/admin/categories", method: "POST", body },
      invalidatesTags: ["Category", "Catalog"],
    }),
    deleteCategory: b.mutation<unknown, string>({
      query: (id) => ({ url: `/admin/categories/${id}`, method: "DELETE" }),
      invalidatesTags: ["Category", "Catalog"],
    }),
    adminProducts: b.query<Paged<AdminProduct>, Params>({
      query: (params) => ({ url: "/admin/products", params }),
      providesTags: ["Product"],
    }),
    saveProduct: b.mutation<unknown, Row & { _id?: string }>({
      query: ({ _id, ...body }) =>
        _id ? { url: `/admin/products/${_id}`, method: "PATCH", body } : { url: "/admin/products", method: "POST", body },
      invalidatesTags: ["Product", "Catalog", "Category", "Dashboard"],
    }),
    adjustStock: b.mutation<unknown, { id: string; quantity: number; type: string; reference?: string; note?: string }>({
      query: ({ id, ...body }) => ({ url: `/admin/inventory/${id}/adjust`, method: "POST", body }),
      invalidatesTags: ["Product", "Catalog", "Dashboard"],
    }),
    stockMovements: b.query<Paged<StockMove>, Params>({
      query: (params) => ({ url: "/admin/inventory/movements", params }),
      providesTags: ["Product"],
    }),
    customerPrices: b.query<{ items: CustomerPriceRow[] }, Params>({
      query: (params) => ({ url: "/admin/pricing", params }),
      providesTags: ["Pricing"],
    }),
    saveCustomerPrice: b.mutation<unknown, { customer: string; product: string; price: number; validTill?: string | null; note?: string }>({
      query: (body) => ({ url: "/admin/pricing", method: "PUT", body }),
      // the shop shows special prices, so its product list must refresh too
      invalidatesTags: ["Pricing", "Catalog"],
    }),
    deleteCustomerPrice: b.mutation<unknown, string>({
      query: (id) => ({ url: `/admin/pricing/${id}`, method: "DELETE" }),
      invalidatesTags: ["Pricing", "Catalog"],
    }),

    /* customers & staff */
    adminCustomers: b.query<Paged<AdminCustomer>, Params>({
      query: (params) => ({ url: "/admin/customers", params }),
      providesTags: ["Customer"],
    }),
    adminCustomer: b.query<
      { customer: ApiUser; dues: Dues; orders: Order[]; payments: Payment[]; customPriceCount: number; lifetime: { total: number; orders: number } },
      string
    >({ query: (id) => `/admin/customers/${id}`, providesTags: ["Customer", "Order", "Payment"] }),
    updateCustomer: b.mutation<unknown, Row & { id: string }>({
      query: ({ id, ...body }) => ({ url: `/admin/customers/${id}`, method: "PATCH", body }),
      invalidatesTags: ["Customer", "Dashboard"],
    }),
    staff: b.query<{ items: StaffMember[] }, void>({ query: () => "/admin/staff", providesTags: ["Staff"] }),
    saveStaff: b.mutation<unknown, Row & { _id?: string }>({
      query: ({ _id, ...body }) =>
        _id ? { url: `/admin/staff/${_id}`, method: "PATCH", body } : { url: "/admin/staff", method: "POST", body },
      invalidatesTags: ["Staff"],
    }),

    /* orders */
    adminOrders: b.query<Paged<Order> & { statusCounts: Record<string, number> }, Params>({
      query: (params) => ({ url: "/admin/orders", params }),
      providesTags: ["Order"],
    }),
    adminOrder: b.query<{ order: Order; payments: Payment[]; returns: ReturnRequest[]; nextStatuses: string[]; canInvoice: boolean }, string>({
      query: (id) => `/admin/orders/${id}`,
      providesTags: ["Order", "Payment"],
    }),
    setOrderStatus: b.mutation<unknown, { id: string; status: string; note?: string }>({
      query: ({ id, ...body }) => ({ url: `/admin/orders/${id}/status`, method: "POST", body }),
      // cancelling puts stock back, which the shop shows
      invalidatesTags: ["Order", "Dashboard", "Product", "Staff", "Catalog"],
    }),
    bulkOrderStatus: b.mutation<{ results: { id: string; ok: boolean; error?: string }[] }, { ids: string[]; status: string }>({
      query: (body) => ({ url: "/admin/orders/bulk-status", method: "POST", body }),
      invalidatesTags: ["Order", "Dashboard"],
    }),
    handoverOrder: b.mutation<unknown, { id: string; deliveryPerson: string }>({
      query: ({ id, ...body }) => ({ url: `/admin/orders/${id}/handover`, method: "POST", body }),
      invalidatesTags: ["Order", "Staff", "Dashboard", "Product"],
    }),
    assignOrder: b.mutation<unknown, { id: string; deliveryPerson: string | null }>({
      query: ({ id, ...body }) => ({ url: `/admin/orders/${id}/assign`, method: "POST", body }),
      invalidatesTags: ["Order", "Staff"],
    }),
    generateInvoice: b.mutation<unknown, string>({
      query: (id) => ({ url: `/admin/orders/${id}/invoice`, method: "POST" }),
      invalidatesTags: ["Order"],
    }),

    /* finance */
    adminPayments: b.query<Paged<Payment> & { pending: { total: number; count: number } }, Params>({
      query: (params) => ({ url: "/admin/payments", params }),
      providesTags: ["Payment"],
    }),
    recordPayment: b.mutation<
      unknown,
      { customer: string; amount: number; mode: string; reference?: string; note?: string; order?: string; idempotencyKey?: string }
    >({
      query: ({ idempotencyKey, ...body }) => ({
        url: "/admin/payments",
        method: "POST",
        body,
        headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : undefined,
      }),
      invalidatesTags: ["Payment", "Order", "Customer", "Dashboard"],
    }),
    confirmPayment: b.mutation<unknown, string>({
      query: (id) => ({ url: `/admin/payments/${id}/confirm`, method: "POST" }),
      invalidatesTags: ["Payment", "Order", "Customer", "Dashboard", "Staff"],
    }),
    rejectPayment: b.mutation<unknown, { id: string; note: string }>({
      query: ({ id, note }) => ({ url: `/admin/payments/${id}/reject`, method: "POST", body: { note } }),
      invalidatesTags: ["Payment", "Staff", "Dashboard"],
    }),
    voidPayment: b.mutation<unknown, { id: string; reason: string }>({
      query: ({ id, reason }) => ({ url: `/admin/payments/${id}/void`, method: "POST", body: { reason } }),
      invalidatesTags: ["Payment", "Order", "Customer", "Dashboard"],
    }),
    dues: b.query<
      {
        items: (Dues & { customer: ApiUser; creditLimit: number; overLimit: boolean })[];
        totals: { due: number; overdue: number; advance: number };
      },
      void
    >({ query: () => "/admin/dues", providesTags: ["Payment", "Order"] }),
    ageing: b.query<{ buckets: Record<string, number> }, void>({
      query: () => "/admin/dues/ageing",
      providesTags: ["Payment", "Order"],
    }),

    /* support */
    adminTickets: b.query<Paged<Ticket>, Params>({
      query: (params) => ({ url: "/admin/tickets", params }),
      providesTags: ["Ticket"],
    }),
    adminTicket: b.query<{ ticket: Ticket }, string>({ query: (id) => `/admin/tickets/${id}`, providesTags: ["Ticket"] }),
    replyAdminTicket: b.mutation<unknown, { id: string; text?: string; status?: string; priority?: string }>({
      query: ({ id, ...body }) => ({ url: `/admin/tickets/${id}/reply`, method: "POST", body }),
      invalidatesTags: ["Ticket", "Dashboard"],
    }),
    adminReturns: b.query<Paged<ReturnRequest>, Params>({
      query: (params) => ({ url: "/admin/returns", params }),
      providesTags: ["Return"],
    }),
    returnAction: b.mutation<unknown, { id: string; action: "approve" | "reject" | "complete"; note?: string; restock?: boolean; amount?: number }>({
      query: ({ id, action, ...body }) => ({ url: `/admin/returns/${id}/${action}`, method: "POST", body }),
      invalidatesTags: ["Return", "Order", "Payment", "Product", "Dashboard"],
    }),

    /* reports & settings */
    report: b.query<
      { rows?: Row[]; byRate?: Row[]; byType?: Row[]; creditNotes?: { count: number; byRate: Row[] }; summary?: Row | null; by?: string },
      { kind: string } & Params
    >({
      query: ({ kind, ...params }) => ({ url: `/admin/reports/${kind}`, params }),
      providesTags: ["Order", "Product", "Payment", "Return"],
    }),
    adminSettings: b.query<{ settings: Row }, void>({ query: () => "/admin/settings", providesTags: ["Settings"] }),
    saveSettings: b.mutation<unknown, Row>({
      query: (body) => ({ url: "/admin/settings", method: "PUT", body }),
      invalidatesTags: ["Settings"],
    }),

    /* storefront content: hero banners, partner testimonials, FAQs */
    adminBanners: b.query<{ items: (HeroBanner & { _id: string })[] }, void>({
      query: () => "/admin/banners",
      providesTags: ["Content"],
    }),
    saveBanner: b.mutation<unknown, Partial<HeroBanner> & { _id?: string }>({
      query: ({ _id, id: _idAlias, ...body }) =>
        _id ? { url: `/admin/banners/${_id}`, method: "PATCH", body } : { url: "/admin/banners", method: "POST", body },
      invalidatesTags: ["Content"],
    }),
    deleteBanner: b.mutation<unknown, string>({
      query: (id) => ({ url: `/admin/banners/${id}`, method: "DELETE" }),
      invalidatesTags: ["Content"],
    }),

    adminTestimonials: b.query<{ items: (PartnerTestimonial & { _id: string })[] }, void>({
      query: () => "/admin/testimonials",
      providesTags: ["Content"],
    }),
    saveTestimonial: b.mutation<unknown, Partial<PartnerTestimonial> & { _id?: string }>({
      query: ({ _id, id: _idAlias, ...body }) =>
        _id ? { url: `/admin/testimonials/${_id}`, method: "PATCH", body } : { url: "/admin/testimonials", method: "POST", body },
      invalidatesTags: ["Content"],
    }),
    deleteTestimonial: b.mutation<unknown, string>({
      query: (id) => ({ url: `/admin/testimonials/${id}`, method: "DELETE" }),
      invalidatesTags: ["Content"],
    }),

    adminFaqs: b.query<{ items: (FaqItem & { _id: string })[] }, void>({
      query: () => "/admin/faqs",
      providesTags: ["Content"],
    }),
    saveFaq: b.mutation<unknown, Partial<FaqItem> & { _id?: string }>({
      query: ({ _id, id: _idAlias, ...body }) =>
        _id ? { url: `/admin/faqs/${_id}`, method: "PATCH", body } : { url: "/admin/faqs", method: "POST", body },
      invalidatesTags: ["Content"],
    }),
    deleteFaq: b.mutation<unknown, string>({
      query: (id) => ({ url: `/admin/faqs/${id}`, method: "DELETE" }),
      invalidatesTags: ["Content"],
    }),

    adminSections: b.query<{ items: AdminProductSection[] }, void>({
      query: () => "/admin/sections",
      providesTags: ["Content"],
    }),
    saveSection: b.mutation<
      unknown,
      {
        _id?: string;
        title: string;
        subtitle?: string;
        categorySlug?: string;
        products?: string[];
        includeCategoryProducts?: boolean;
        sortOrder?: number;
        isActive?: boolean;
      }
    >({
      query: ({ _id, ...body }) =>
        _id ? { url: `/admin/sections/${_id}`, method: "PATCH", body } : { url: "/admin/sections", method: "POST", body },
      invalidatesTags: ["Content"],
    }),
    deleteSection: b.mutation<unknown, string>({
      query: (id) => ({ url: `/admin/sections/${id}`, method: "DELETE" }),
      invalidatesTags: ["Content"],
    }),
  }),
});

export const {
  useDashboardQuery,
  useAdminCategoriesQuery,
  useSaveCategoryMutation,
  useDeleteCategoryMutation,
  useAdminProductsQuery,
  useSaveProductMutation,
  useAdjustStockMutation,
  useStockMovementsQuery,
  useCustomerPricesQuery,
  useSaveCustomerPriceMutation,
  useDeleteCustomerPriceMutation,
  useAdminCustomersQuery,
  useAdminCustomerQuery,
  useUpdateCustomerMutation,
  useStaffQuery,
  useSaveStaffMutation,
  useAdminOrdersQuery,
  useAdminOrderQuery,
  useSetOrderStatusMutation,
  useBulkOrderStatusMutation,
  useAssignOrderMutation,
  useHandoverOrderMutation,
  useGenerateInvoiceMutation,
  useAdminPaymentsQuery,
  useRecordPaymentMutation,
  useConfirmPaymentMutation,
  useRejectPaymentMutation,
  useVoidPaymentMutation,
  useDuesQuery,
  useAgeingQuery,
  useAdminTicketsQuery,
  useAdminTicketQuery,
  useReplyAdminTicketMutation,
  useAdminReturnsQuery,
  useReturnActionMutation,
  useReportQuery,
  useAdminSettingsQuery,
  useSaveSettingsMutation,
  useAdminBannersQuery,
  useSaveBannerMutation,
  useDeleteBannerMutation,
  useAdminTestimonialsQuery,
  useSaveTestimonialMutation,
  useDeleteTestimonialMutation,
  useAdminFaqsQuery,
  useSaveFaqMutation,
  useDeleteFaqMutation,
  useAdminSectionsQuery,
  useSaveSectionMutation,
  useDeleteSectionMutation,
} = adminApi;
