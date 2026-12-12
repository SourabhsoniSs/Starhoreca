import { configureStore, createListenerMiddleware } from "@reduxjs/toolkit";
import { setupListeners } from "@reduxjs/toolkit/query";
import { useDispatch, useSelector } from "react-redux";
import { api } from "./api";
import { authActions, authReducer, cartActions, cartReducer, persist, uiReducer, type AuthState } from "./slices";

/*
 * Whenever the signed-in account changes (sign-in as someone else, sign-out, or a session that
 * expired), forget all cached server data, so a shared kitchen tablet never shows the previous
 * person's orders, payments or prices. A cart left by a different customer is cleared too.
 */
const CART_OWNER_KEY = "starhoreca_cart_owner";
const sessionWatch = createListenerMiddleware();
sessionWatch.startListening({
  actionCreator: authActions.setSession,
  effect: (action, listener) => {
    const before = (listener.getOriginalState() as { auth: AuthState }).auth[action.payload.user.role];
    if (before?.user._id !== action.payload.user._id) listener.dispatch(api.util.resetApiState());
    if (action.payload.user.role === "customer") {
      const owner = localStorage.getItem(CART_OWNER_KEY);
      if (owner && owner !== action.payload.user._id) listener.dispatch(cartActions.clearCart());
      try {
        localStorage.setItem(CART_OWNER_KEY, action.payload.user._id);
      } catch {
        /* private mode */
      }
    }
  },
});
sessionWatch.startListening({
  actionCreator: authActions.clearSession,
  effect: (_action, listener) => {
    listener.dispatch(api.util.resetApiState());
  },
});

export const store = configureStore({
  reducer: {
    auth: authReducer,
    cart: cartReducer,
    ui: uiReducer,
    [api.reducerPath]: api.reducer,
  },
  middleware: (getDefault) => getDefault().prepend(sessionWatch.middleware).concat(api.middleware),
});

setupListeners(store.dispatch);

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
export const useAppDispatch = useDispatch.withTypes<AppDispatch>();
export const useAppSelector = useSelector.withTypes<RootState>();

// Persist only the slices that changed.
let prev = store.getState();
store.subscribe(() => {
  const next = store.getState();
  if (next.cart !== prev.cart) persist("cart", next.cart);
  if (next.auth !== prev.auth) persist("auth", next.auth);
  if (next.ui.selectedCity !== prev.ui.selectedCity) persist("city", next.ui.selectedCity);
  prev = next;
});
