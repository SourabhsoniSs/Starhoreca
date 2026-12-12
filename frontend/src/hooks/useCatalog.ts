import { useGetCategoriesQuery, useGetProductsQuery } from "../store/shopApi";
import type { Category, Product } from "../types/store";

const NO_PRODUCTS: Product[] = [];
const NO_CATEGORIES: Category[] = [];

/**
 * Live catalog from the API (managed in the admin panel).
 * Only real data is shown: while it loads the lists are empty and `isLoading` is true,
 * and if the API is unreachable `isError` is true. (A bundled sample catalog used to be
 * shown instead, which let customers add products that could not be ordered.)
 */
export function useCatalog(): {
  products: Product[];
  categories: Category[];
  isLoading: boolean;
  isError: boolean;
  refetch: () => void;
} {
  const productsQ = useGetProductsQuery();
  const categoriesQ = useGetCategoriesQuery();
  return {
    products: productsQ.data ?? NO_PRODUCTS,
    categories: categoriesQ.data ?? NO_CATEGORIES,
    isLoading: productsQ.isLoading || categoriesQ.isLoading,
    isError: productsQ.isError || categoriesQ.isError,
    refetch: () => {
      void productsQ.refetch();
      void categoriesQ.refetch();
    },
  };
}
