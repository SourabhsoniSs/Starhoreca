import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { CartItem, Product } from "../types/store";
import type { ApiUser, Role } from "../types/api";

/* ---------------- persistence ---------------- */

const KEYS = { cart: "starhoreca_cart_v2", city: "starhoreca_city_v1", auth: "starhoreca_auth_v2" } as const;

const read = <T,>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};

export const persist = (key: keyof typeof KEYS, value: unknown) => {
  try {
    if (value === null || value === undefined) localStorage.removeItem(KEYS[key]);
    else localStorage.setItem(KEYS[key], JSON.stringify(value));
  } catch {
    /* storage full or private mode */
  }
};

/* ---------------- auth: one session per panel ---------------- */

export interface Session {
  token: string;
  user: ApiUser;
}
export type AuthState = Record<Role, Session | null>;

const emptyAuth: AuthState = { customer: null, admin: null, delivery: null };

const authSlice = createSlice({
  name: "auth",
  initialState: (): AuthState => ({ ...emptyAuth, ...read<Partial<AuthState>>(KEYS.auth, {}) }),
  reducers: {
    setSession(state, action: PayloadAction<Session>) {
      state[action.payload.user.role] = action.payload;
    },
    updateUser(state, action: PayloadAction<ApiUser>) {
      const s = state[action.payload.role];
      if (s) s.user = action.payload;
    },
    clearSession(state, action: PayloadAction<Role>) {
      state[action.payload] = null;
    },
  },
});

/* ---------------- cart ---------------- */

const isCartItem = (item: unknown): item is CartItem => {
  const c = item as Partial<CartItem>;
  return (
    typeof c?.quantity === "number" &&
    c.quantity > 0 &&
    typeof c.product?.id === "string" &&
    typeof c.product.wholesalePrice === "number"
  );
};

const cartSlice = createSlice({
  name: "cart",
  initialState: (): CartItem[] => read<unknown[]>(KEYS.cart, []).filter(isCartItem),
  reducers: {
    addToCart(state, action: PayloadAction<{ product: Product; qty?: number }>) {
      const { product, qty = 1 } = action.payload;
      if (qty <= 0) return;
      const existing = state.find((i) => i.product.id === product.id);
      if (existing) existing.quantity += qty;
      else state.push({ product, quantity: Math.max(qty, product.minOrderQty || 1) });
    },
    updateQuantity(state, action: PayloadAction<{ productId: string; quantity: number }>) {
      const { productId, quantity } = action.payload;
      const item = state.find((i) => i.product.id === productId);
      if (!item) return;
      // below the minimum the product cannot be ordered, so stepping down past it removes it
      if (quantity < Math.max(1, item.product.minOrderQty || 1)) return state.filter((i) => i.product.id !== productId);
      const max = item.product.maxOrderQty;
      item.quantity = max ? Math.min(quantity, max) : quantity;
    },
    removeFromCart(state, action: PayloadAction<string>) {
      return state.filter((i) => i.product.id !== action.payload);
    },
    /**
     * Refresh cached product data (e.g. customer-specific prices) from the live catalog.
     * Products no longer sold (hidden or removed in the admin panel) are dropped, since they
     * could never be ordered and would block checkout.
     */
    refreshProducts(state, action: PayloadAction<Product[]>) {
      const byId = new Map(action.payload.map((p) => [p.id, p]));
      return state
        .filter((item) => byId.has(item.product.id))
        .map((item) => ({ ...item, product: byId.get(item.product.id)! }));
    },
    clearCart() {
      return [];
    },
  },
});

/* ---------------- UI ---------------- */

export interface UiState {
  selectedCity: string | null;
  searchQuery: string;
  isCartOpen: boolean;
  isLocationModalOpen: boolean;
  authModal: { isOpen: boolean; mode: "login" | "signup" };
}

const uiSlice = createSlice({
  name: "ui",
  initialState: (): UiState => {
    const city = read<unknown>(KEYS.city, null);
    return {
      selectedCity: typeof city === "string" && city.trim() ? city.trim() : null,
      searchQuery: "",
      isCartOpen: false,
      isLocationModalOpen: false,
      authModal: { isOpen: false, mode: "login" },
    };
  },
  reducers: {
    selectCity(state, action: PayloadAction<string | null>) {
      state.selectedCity = action.payload?.trim() || null;
      if (state.selectedCity) state.isLocationModalOpen = false;
    },
    setSearchQuery(state, action: PayloadAction<string>) {
      state.searchQuery = action.payload;
    },
    setCartOpen(state, action: PayloadAction<boolean>) {
      state.isCartOpen = action.payload;
    },
    setLocationModalOpen(state, action: PayloadAction<boolean>) {
      state.isLocationModalOpen = action.payload;
    },
    openAuthModal(state, action: PayloadAction<"login" | "signup" | undefined>) {
      state.authModal = { isOpen: true, mode: action.payload ?? "login" };
    },
    setAuthMode(state, action: PayloadAction<"login" | "signup">) {
      state.authModal.mode = action.payload;
    },
    closeAuthModal(state) {
      state.authModal.isOpen = false;
    },
  },
});

export const authActions = authSlice.actions;
export const cartActions = cartSlice.actions;
export const uiActions = uiSlice.actions;
export const authReducer = authSlice.reducer;
export const cartReducer = cartSlice.reducer;
export const uiReducer = uiSlice.reducer;
