// import { request } from "./client";

// // Public: anyone can browse
// export const fetchBaseProducts = () => request("/products");
// export const fetchPublicSellerProducts = () => request("/sellerProducts");

// // Seller only: these send the login token
// export const fetchMyProducts = () => request("/sellerProducts/mine", { auth: true });

// export const createSellerProduct = (product) =>
//   request("/sellerProducts", { method: "POST", body: product, auth: true });

// export const updateSellerProduct = (id, product) =>
//   request(`/sellerProducts/${id}`, { method: "PUT", body: product, auth: true });

// export const deleteSellerProduct = (id) =>
//   request(`/sellerProducts/${id}`, { method: "DELETE", auth: true });


import { request } from "./client";

// Convert product data into multipart form data
function createProductFormData(product) {
  const formData = new FormData();

  Object.entries(product).forEach(([key, value]) => {
    if (key === "image") {
      // Only append a newly selected image file.
      // If it's an existing URL, the backend keeps the old image.
      if (value instanceof File) {
        formData.append("image", value);
      }
    } else if (value !== undefined && value !== null) {
      formData.append(key, value);
    }
  });

  return formData;
}

// Public: anyone can browse
export const fetchBaseProducts = () => request("/products");
export const fetchPublicSellerProducts = () => request("/sellerProducts");

// Seller only
export const fetchMyProducts = () =>
  request("/sellerProducts/mine", { auth: true });

export const createSellerProduct = (product) =>
  request("/sellerProducts", {
    method: "POST",
    body: createProductFormData(product),
    auth: true,
  });

export const updateSellerProduct = (id, product) =>
  request(`/sellerProducts/${id}`, {
    method: "PUT",
    body: createProductFormData(product),
    auth: true,
  });

export const deleteSellerProduct = (id) =>
  request(`/sellerProducts/${id}`, {
    method: "DELETE",
    auth: true,
  });
