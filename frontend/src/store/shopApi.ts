import type { Category, FaqItem, HeroBanner, PartnerTestimonial, Product, ShelfSection } from "../types/store";
import type {
  Address,
  ApiUser,
  Dues,
  Order,
  Paged,
  Payment,
  Quote,
  ReturnRequest,
  Role,
  StoreSettings,
  Ticket,
} from "../types/api";
import { api } from "./api";
import { authActions } from "./slices";

export type CartLine = { product: string; quantity: number };
export type AuthResult = { token: string; user: ApiUser };

export interface RegisterInput {
  name: string;
  phone: string;
  email?: string;
  password: string;
  businessName: string;
  businessType?: string;
  gstin?: string;
  fssai?: string;
  address?: Omit<Address, "_id">;
}

/** Public catalog, auth and the customer panel. */
export const shopApi = api.injectEndpoints({
  endpoints: (b) => ({
    /* auth */
    login: b.mutation<AuthResult, { identifier: string; password: string; role: Role }>({
      query: (body) => ({ url: "/auth/login", method: "POST", body }),
      invalidatesTags: ["Catalog", "Me"],
    }),
    register: b.mutation<AuthResult, RegisterInput>({
      query: (body) => ({ url: "/auth/register", method: "POST", body }),
      invalidatesTags: ["Catalog", "Me"],
    }),
    // logout goes through the panel's own URL prefix so the right token is sent
    logout: b.mutation<void, Role>({
      query: (role) => ({ url: "/auth/logout", method: "POST", params: { panel: role } }),
    }),
    // the server ends every older session on a password change and returns a fresh token for this one
    changePassword: b.mutation<AuthResult, { currentPassword: string; newPassword: string; role: Role }>({
      query: ({ role, ...body }) => ({ url: "/auth/password", method: "PATCH", body, params: { panel: role } }),
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        const { data } = await queryFulfilled.catch(() => ({ data: null }));
        if (data?.token) dispatch(authActions.setSession({ token: data.token, user: data.user }));
      },
    }),

    /* catalog */
    getCategories: b.query<Category[], void>({
      query: () => "/catalog/categories",
      transformResponse: (r: { categories: Category[] }) => r.categories,
      providesTags: ["Catalog"],
    }),
    getProducts: b.query<Product[], void>({
      query: () => "/catalog/products",
      transformResponse: (r: { products: Product[] }) => r.products,
      providesTags: ["Catalog"],
    }),
    getStoreSettings: b.query<StoreSettings, void>({
      query: () => "/catalog/settings",
      transformResponse: (r: { settings: StoreSettings }) => r.settings,
      providesTags: ["Settings"],
    }),
    getBanners: b.query<HeroBanner[], void>({
      query: () => "/catalog/banners",
      transformResponse: (r: { banners: HeroBanner[] }) => r.banners,
      providesTags: ["Content"],
    }),
    getTestimonials: b.query<PartnerTestimonial[], void>({
      query: () => "/catalog/testimonials",
      transformResponse: (r: { testimonials: PartnerTestimonial[] }) => r.testimonials,
      providesTags: ["Content"],
    }),
    getFaqs: b.query<FaqItem[], void>({
      query: () => "/catalog/faqs",
      transformResponse: (r: { faqs: FaqItem[] }) => r.faqs,
      providesTags: ["Content"],
    }),
    getSections: b.query<ShelfSection[], void>({
      query: () => "/catalog/sections",
      transformResponse: (r: { sections: ShelfSection[] }) => r.sections,
      providesTags: ["Content"],
    }),

    /* customer account */
    getAccountSummary: b.query<
      {
        user: ApiUser;
        credit: { limit: number; termsDays: number; available: number };
        dues: Dues;
        ordersByStatus: Record<string, number>;
        recentOrders: Order[];
      },
      void
    >({ query: () => "/customer/summary", providesTags: ["Me", "Order", "Payment"] }),
    updateProfile: b.mutation<{ user: ApiUser }, Record<string, string>>({
      query: (body) => ({ url: "/customer/profile", method: "PATCH", body }),
      invalidatesTags: ["Me"],
    }),
    addAddress: b.mutation<{ addresses: Address[] }, Omit<Address, "_id">>({
      query: (body) => ({ url: "/customer/addresses", method: "POST", body }),
      invalidatesTags: ["Me"],
    }),
    updateAddress: b.mutation<{ addresses: Address[] }, Partial<Address> & { _id: string }>({
      query: ({ _id, ...body }) => ({ url: `/customer/addresses/${_id}`, method: "PATCH", body }),
      invalidatesTags: ["Me"],
    }),
    deleteAddress: b.mutation<{ addresses: Address[] }, string>({
      query: (id) => ({ url: `/customer/addresses/${id}`, method: "DELETE" }),
      invalidatesTags: ["Me"],
    }),

    quoteCart: b.mutation<{ quote: Quote }, { items: CartLine[]; addressId?: string }>({
      query: (body) => ({ url: "/customer/cart/quote", method: "POST", body }),
    }),
    placeOrder: b.mutation<
      { order: Order },
      { items: CartLine[]; addressId?: string; paymentMode: string; deliverySlot?: string; notes?: string; idempotencyKey?: string }
    >({
      query: ({ idempotencyKey, ...body }) => ({
        url: "/customer/orders",
        method: "POST",
        body,
        headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : undefined,
      }),
      invalidatesTags: ["Order", "Me", "Catalog"],
    }),
    myOrders: b.query<Paged<Order>, { page?: number; status?: string }>({
      query: (params) => ({ url: "/customer/orders", params }),
      providesTags: ["Order"],
    }),
    myOrder: b.query<{ order: Order; returns: ReturnRequest[] }, string>({
      query: (id) => `/customer/orders/${id}`,
      providesTags: ["Order", "Return"],
    }),
    cancelMyOrder: b.mutation<{ order: Order }, { id: string; reason?: string }>({
      query: ({ id, reason }) => ({ url: `/customer/orders/${id}/cancel`, method: "POST", body: { reason } }),
      // the cancelled quantities are back in stock
      invalidatesTags: ["Order", "Me", "Catalog"],
    }),
    myPayments: b.query<Paged<Payment>, { page?: number }>({
      query: (params) => ({ url: "/customer/payments", params }),
      providesTags: ["Payment"],
    }),

    myTickets: b.query<{ items: Ticket[] }, void>({ query: () => "/customer/tickets", providesTags: ["Ticket"] }),
    myTicket: b.query<{ ticket: Ticket }, string>({ query: (id) => `/customer/tickets/${id}`, providesTags: ["Ticket"] }),
    createTicket: b.mutation<{ ticket: Ticket }, { subject: string; category: string; message: string; order?: string }>({
      query: (body) => ({ url: "/customer/tickets", method: "POST", body }),
      invalidatesTags: ["Ticket"],
    }),
    replyTicket: b.mutation<{ ticket: Ticket }, { id: string; text: string }>({
      query: ({ id, text }) => ({ url: `/customer/tickets/${id}/messages`, method: "POST", body: { text } }),
      invalidatesTags: ["Ticket"],
    }),
    myReturns: b.query<{ items: ReturnRequest[] }, void>({ query: () => "/customer/returns", providesTags: ["Return"] }),
    createReturn: b.mutation<
      { return: ReturnRequest },
      { order: string; reason: string; photoUrl?: string; items: { orderItem: string; quantity: number }[] }
    >({
      query: (body) => ({ url: "/customer/returns", method: "POST", body }),
      invalidatesTags: ["Return", "Order"],
    }),
  }),
});

export const {
  useLoginMutation,
  useRegisterMutation,
  useLogoutMutation,
  useChangePasswordMutation,
  useGetCategoriesQuery,
  useGetProductsQuery,
  useGetStoreSettingsQuery,
  useGetBannersQuery,
  useGetTestimonialsQuery,
  useGetFaqsQuery,
  useGetSectionsQuery,
  useGetAccountSummaryQuery,
  useUpdateProfileMutation,
  useAddAddressMutation,
  useUpdateAddressMutation,
  useDeleteAddressMutation,
  useQuoteCartMutation,
  usePlaceOrderMutation,
  useMyOrdersQuery,
  useMyOrderQuery,
  useCancelMyOrderMutation,
  useMyPaymentsQuery,
  useMyTicketsQuery,
  useMyTicketQuery,
  useCreateTicketMutation,
  useReplyTicketMutation,
  useMyReturnsQuery,
  useCreateReturnMutation,
} = shopApi;
