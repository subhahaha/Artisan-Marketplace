import { request } from "./client";

// Creates an order. Cash on delivery answers { order }. eSewa answers
// { order, payment } where payment holds the signed form to send to eSewa.
export const createOrder = (payload) =>
  request("/orders", { method: "POST", body: payload, auth: true });

export const fetchMyOrders = () => request("/orders/mine", { auth: true });

export const fetchOrder = (id) => request(`/orders/${id}`, { auth: true });

// eSewa sent the buyer back to our success page; `data` is what eSewa put in the URL
export const verifyEsewaPayment = (data) =>
  request("/orders/esewa/verify", { method: "POST", body: { data }, auth: true });

// eSewa sent the buyer back to our failure page
export const reportEsewaFailure = (transactionUuid) =>
  request("/orders/esewa/failure", {
    method: "POST",
    body: { transactionUuid },
    auth: true,
  });

// "Pay again": starts a fresh eSewa payment for an unpaid order. Answers
// { order, payment } with a new form to send to eSewa, or just { order } if
// eSewa turns out to have received the earlier payment after all.
export const retryEsewaPayment = (id, clientOrigin) =>
  request(`/orders/${id}/esewa/retry`, {
    method: "POST",
    body: { clientOrigin },
    auth: true,
  });

// Cancels an unpaid eSewa order. Answers { order }: cancelled, or paid if
// eSewa says the money did arrive.
export const cancelOrder = (id) =>
  request(`/orders/${id}/cancel`, { method: "POST", auth: true });