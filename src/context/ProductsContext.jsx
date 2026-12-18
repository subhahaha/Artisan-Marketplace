import { createContext, useContext } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  fetchBaseProducts,
  fetchPublicSellerProducts,
  fetchMyProducts,
  createSellerProduct,
  updateSellerProduct as updateSellerProductApi,
  deleteSellerProduct as deleteSellerProductApi,
} from "../api/productsApi";
import { useAuth } from "./AuthContext";

const ProductsContext = createContext(null);

export function ProductsProvider({ children }) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const isSeller = user?.role === "seller";

  // What every visitor sees in the shop
  const baseProductsQuery = useQuery({
    queryKey: ["baseProducts"],
    queryFn: fetchBaseProducts,
  });
  const publicSellerQuery = useQuery({
    queryKey: ["publicSellerProducts"],
    queryFn: fetchPublicSellerProducts,
  });

  // Only the logged-in seller's own listings (for the dashboard). The user id
  // is part of the key so one account's data is never shown to the next.
  const myProductsQuery = useQuery({
    queryKey: ["myProducts", user?.id],
    queryFn: fetchMyProducts,
    enabled: isSeller,
  });

  // After any change, refresh both the public shop list and the dashboard list.
  // Returning the promise makes the mutation wait until the fresh data has
  // arrived, so the dashboard is up to date by the time the page navigates.
  const refreshListings = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["publicSellerProducts"] }),
      queryClient.invalidateQueries({ queryKey: ["myProducts"] }),
    ]);

  const addMutation = useMutation({
    mutationFn: createSellerProduct,
    onSuccess: refreshListings,
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, product }) => updateSellerProductApi(id, product),
    onSuccess: refreshListings,
  });

  const deleteMutation = useMutation({
    mutationFn: deleteSellerProductApi,
    onSuccess: refreshListings,
  });

  const baseProducts = baseProductsQuery.data || [];
  const publicSellerProducts = publicSellerQuery.data || [];

  // Same names as before, so the pages that use them don't need to change:
  //   allProducts    = everything in the shop
  //   sellerProducts = the logged-in seller's own listings
  const allProducts = [...baseProducts, ...publicSellerProducts];
  const sellerProducts = myProductsQuery.data || [];

  const isLoading =
    baseProductsQuery.isLoading ||
    publicSellerQuery.isLoading ||
    (isSeller && myProductsQuery.isLoading);
  const isError = baseProductsQuery.isError || publicSellerQuery.isError;

  const addProduct = (product) => addMutation.mutateAsync(product);
  const updateProduct = (product) =>
    updateMutation.mutateAsync({ id: product.id, product });
  const deleteProduct = (id) => deleteMutation.mutateAsync(id);

  return (
    <ProductsContext.Provider
      value={{
        allProducts,
        sellerProducts,
        addProduct,
        updateProduct,
        deleteProduct,
        isLoading,
        isError,
      }}
    >
      {children}
    </ProductsContext.Provider>
  );
}

export function useProducts() {
  const context = useContext(ProductsContext);
  if (!context) {
    throw new Error("useProducts must be used inside a ProductsProvider");
  }
  return context;
}