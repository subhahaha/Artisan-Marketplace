// An eSewa order that hasn't been paid (yet): it can be paid again or cancelled.
export const isUnpaidEsewaOrder = (order) =>
  order.paymentMethod === "esewa" &&
  ["awaiting_payment", "payment_failed"].includes(order.status);