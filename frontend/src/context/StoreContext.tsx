/**
 * Storefront state now lives in Redux Toolkit (src/store).
 * This file keeps the original `useStore()` API so existing components work unchanged.
 */
import { useCallback, useEffect, useMemo, type ReactNode } from "react";
import { Provider } from "react-redux";
import { store, useAppDispatch, useAppSelector } from "../store";
import { cartActions, authActions, uiActions } from "../store/slices";
import { toast } from "sonner";
import { useGetProductsQuery, useGetStoreSettingsQuery, useLogoutMutation } from "../store/shopApi";
import { api } from "../store/api";
import type { AuthMode, AuthTab, CartItem, Product, StoreUser } from "../types/store";
import type { ApiUser } from "../types/api";

export function StoreProvider({ children }: { children: ReactNode }) {
  return <Provider store={store}>{children}</Provider>;
}

export interface StoreContextValue {
  selectedCity: string | null;
  hasSelectedCity: boolean;
  selectCity: (city: string) => void;
  clearCity: () => void;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  cartItems: CartItem[];
  addToCart: (product: Product, qty?: number) => void;
  updateQuantity: (productId: string, quantity: number) => void;
  removeFromCart: (productId: string) => void;
  clearCart: () => void;
  getItemQuantity: (productId: string) => number;
  cartCount: number;
  cartSubtotal: number;
  cartSavings: number;
  isCartOpen: boolean;
  openCart: () => void;
  closeCart: () => void;
  isLocationModalOpen: boolean;
  openLocationModal: () => void;
  closeLocationModal: () => void;
  authModal: { isOpen: boolean; tab: AuthTab; mode: AuthMode };
  openAuthModal: (tab?: AuthTab, mode?: AuthMode) => void;
  closeAuthModal: () => void;
  setAuthMode: (mode: AuthMode) => void;
  /** Signed-in customer (storefront view) */
  user: StoreUser | null;
  account: ApiUser | null;
  logoutUser: () => void;
}

export function useStore(): StoreContextValue {
  const dispatch = useAppDispatch();
  const ui = useAppSelector((s) => s.ui);
  const cartItems = useAppSelector((s) => s.cart);
  const account = useAppSelector((s) => s.auth.customer?.user ?? null);
  const [logout] = useLogoutMutation();

  const totals = useMemo(() => {
    let count = 0;
    let subtotal = 0;
    let savings = 0;
    for (const { product, quantity } of cartItems) {
      count += quantity;
      subtotal += product.wholesalePrice * quantity;
      savings += Math.max(0, product.mrp - product.wholesalePrice) * quantity;
    }
    return { cartCount: count, cartSubtotal: subtotal, cartSavings: savings };
  }, [cartItems]);

  const getItemQuantity = useCallback(
    (productId: string) => cartItems.find((i) => i.product.id === productId)?.quantity ?? 0,
    [cartItems]
  );

  const logoutUser = useCallback(() => {
    void logout("customer").finally(() => {
      dispatch(authActions.clearSession("customer"));
      dispatch(api.util.resetApiState());
      // on a shared device the next person must not inherit this cart
      dispatch(cartActions.clearCart());
    });
  }, [dispatch, logout]);

  const selectCity = useCallback((city: string) => dispatch(uiActions.selectCity(city)), [dispatch]);
  const clearCity = useCallback(() => dispatch(uiActions.selectCity(null)), [dispatch]);
  const setSearchQuery = useCallback((q: string) => dispatch(uiActions.setSearchQuery(q)), [dispatch]);
  const addToCart = useCallback((product: Product, qty?: number) => dispatch(cartActions.addToCart({ product, qty })), [dispatch]);
  const updateQuantity = useCallback(
    (productId: string, quantity: number) => dispatch(cartActions.updateQuantity({ productId, quantity })),
    [dispatch]
  );
  const removeFromCart = useCallback((productId: string) => dispatch(cartActions.removeFromCart(productId)), [dispatch]);
  const clearCart = useCallback(() => dispatch(cartActions.clearCart()), [dispatch]);
  const openCart = useCallback(() => dispatch(uiActions.setCartOpen(true)), [dispatch]);
  const closeCart = useCallback(() => dispatch(uiActions.setCartOpen(false)), [dispatch]);
  const openLocationModal = useCallback(() => dispatch(uiActions.setLocationModalOpen(true)), [dispatch]);
  const closeLocationModal = useCallback(() => dispatch(uiActions.setLocationModalOpen(false)), [dispatch]);
  const openAuthModal = useCallback((_tab?: AuthTab, mode: AuthMode = "login") => dispatch(uiActions.openAuthModal(mode)), [dispatch]);
  const closeAuthModal = useCallback(() => dispatch(uiActions.closeAuthModal()), [dispatch]);
  const setAuthMode = useCallback((mode: AuthMode) => dispatch(uiActions.setAuthMode(mode)), [dispatch]);

  const user = useMemo<StoreUser | null>(
    () =>
      account
        ? { name: account.name, businessName: account.business?.name ?? "", role: "customer" }
        : null,
    [account]
  );

  const authModal = useMemo(
    () => ({ ...ui.authModal, tab: "customer" as const }),
    [ui.authModal]
  );

  return useMemo(
    () => ({
      selectedCity: ui.selectedCity,
      hasSelectedCity: Boolean(ui.selectedCity),
      selectCity,
      clearCity,
      searchQuery: ui.searchQuery,
      setSearchQuery,
      cartItems,
      addToCart,
      updateQuantity,
      removeFromCart,
      clearCart,
      getItemQuantity,
      ...totals,
      isCartOpen: ui.isCartOpen,
      openCart,
      closeCart,
      isLocationModalOpen: ui.isLocationModalOpen,
      openLocationModal,
      closeLocationModal,
      authModal,
      openAuthModal,
      closeAuthModal,
      setAuthMode,
      user,
      account,
      logoutUser,
    }),
    [
      ui.selectedCity,
      ui.searchQuery,
      ui.isCartOpen,
      ui.isLocationModalOpen,
      selectCity,
      clearCity,
      setSearchQuery,
      cartItems,
      addToCart,
      updateQuantity,
      removeFromCart,
      clearCart,
      getItemQuantity,
      totals,
      openCart,
      closeCart,
      openLocationModal,
      closeLocationModal,
      authModal,
      openAuthModal,
      closeAuthModal,
      setAuthMode,
      user,
      account,
      logoutUser,
    ]
  );
}

/**
 * One product's cart quantity and actions, for product cards. Unlike useStore(), it re-renders
 * only when THIS product's quantity changes, so a grid of thousands of cards stays fast when
 * the cart or other page state changes.
 */
export function useCartLine(productId: string) {
  const dispatch = useAppDispatch();
  const quantity = useAppSelector((s) => s.cart.find((i) => i.product.id === productId)?.quantity ?? 0);
  const add = useCallback((product: Product, qty?: number) => dispatch(cartActions.addToCart({ product, qty })), [dispatch]);
  const setQuantity = useCallback(
    (q: number) => dispatch(cartActions.updateQuantity({ productId, quantity: q })),
    [dispatch, productId]
  );
  return { quantity, add, setQuantity };
}

/**
 * Keeps cart prices in sync with the live catalog (e.g. after login the
 * customer's negotiated prices apply). Mount once in the storefront.
 */
export function CartPriceSync() {
  const dispatch = useAppDispatch();
  const { data } = useGetProductsQuery();
  useEffect(() => {
    if (!data) return;
    const live = new Set(data.map((p) => p.id));
    const gone = store.getState().cart.filter((i) => !live.has(i.product.id));
    dispatch(cartActions.refreshProducts(data));
    if (gone.length) {
      toast.warning(
        `${gone.map((i) => i.product.name).join(", ")} ${gone.length === 1 ? "is" : "are"} no longer available and ${
          gone.length === 1 ? "was" : "were"
        } removed from your cart`
      );
    }
  }, [data, dispatch]);
  return null;
}

/** Delivery charge rules from the store settings (null until they load). */
export function useDeliveryRules() {
  const { data } = useGetStoreSettingsQuery();
  if (!data) return null;
  return { fee: data.deliveryFee ?? 0, freeAbove: data.freeDeliveryThreshold ?? 0 };
}
