import { request } from "./client";

// Public: anyone can browse
export const fetchBaseProducts = () => request("/products");
export const fetchPublicSellerProducts = () => request("/sellerProducts");

// Seller only: these send the login token
export const fetchMyProducts = () => request("/sellerProducts/mine", { auth: true });

export const createSellerProduct = (product) =>
  request("/sellerProducts", { method: "POST", body: product, auth: true });

export const updateSellerProduct = (id, product) =>
  request(`/sellerProducts/${id}`, { method: "PUT", body: product, auth: true });

export const deleteSellerProduct = (id) =>
  request(`/sellerProducts/${id}`, { method: "DELETE", auth: true });