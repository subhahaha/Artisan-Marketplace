import crypto from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { Router } from "express";
import mongoose from "mongoose";
import { z } from "zod";
import Order from "../models/Order.js";
import Product from "../models/Product.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { config } from "../config.js";
import { HttpError } from "../utils/httpError.js";
import { parse } from "../utils/validate.js";
import { reserveStock, releaseStock } from "../utils/stock.js";
import {
  buildPaymentForm,
  checkPaymentStatus,
  decodeAndVerifyCallback,
  sameAmount,
} from "../utils/esewa.js";

const router = Router();

// ---------------------------------------------------------------------------
// What the client may send. Prices are NOT in here on purpose: the server
// always uses the price stored in the database, so a tampered request can't
// change what something costs.
// ---------------------------------------------------------------------------
const createOrderSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z
          .string({ error: "Invalid product" })
          .refine((id) => mongoose.isValidObjectId(id), "Invalid product"),
        quantity: z
          .number({ error: "Quantity must be a number" })
          .int("Quantity must be a whole number")
          .min(1, "Quantity must be at least 1")
          .max(99, "Quantity is too high"),
      })
    )
    .min(1, "Your cart is empty")
    .max(50, "Too many different items in one order"),
  shipping: z.object({
    fullName: z.string({ error: "Name is required" }).trim().min(2, "Name must be at least 2 characters").max(60, "Name is too long"),
    email: z.string({ error: "Email is required" }).trim().toLowerCase().email("Enter a valid email address"),
    phone: z.string({ error: "Phone is required" }).trim().regex(/^\d{10}$/, "Enter a valid 10-digit phone number"),
    address: z.string({ error: "Address is required" }).trim().min(5, "Address must be at least 5 characters").max(200, "Address is too long"),
    city: z.string({ error: "City is required" }).trim().min(2, "City is required").max(60, "City is too long"),
  }),
  paymentMethod: z.enum(["cod", "esewa"], { error: "Select a payment method" }),
  // The frontend's address, so eSewa can send the buyer back to it
  clientOrigin: z.string().optional(),
});

const round2 = (n) => Math.round(n * 100) / 100;

// Only send buyers back to our own frontend, never to an address a request made up
function allowedOrigin(value) {
  try {
    const origin = new URL(value).origin;
    return config.clientUrls.includes(origin) ? origin : null;
  } catch {
    return null;
  }
}

// An eSewa payment session expires on eSewa's side (their docs say 15 minutes
// after the buyer logs in). After this long, an attempt can no longer be
// completed, so it's safe to act on it even if eSewa can't be asked.
const PAYMENT_WINDOW_MS = 30 * 60 * 1000;
const attemptStarted = (order) => order.paymentStartedAt ?? order.createdAt;
const paymentWindowOpen = (order) => Date.now() - attemptStarted(order).getTime() < PAYMENT_WINDOW_MS;

const UNPAID = ["awaiting_payment", "payment_failed"];

const ESEWA_OFF_MESSAGE = "eSewa payments aren't available right now. Please choose cash on delivery.";

// ---------------------------------------------------------------------------
// Create an order
// ---------------------------------------------------------------------------
router.post("/orders", requireAuth, async (req, res) => {
  const body = parse(createOrderSchema, req.body);

  if (body.paymentMethod === "esewa" && !config.esewa.enabled) {
    throw new HttpError(400, ESEWA_OFF_MESSAGE);
  }

  // Same product listed twice? Add the quantities together.
  const wanted = new Map();
  for (const { productId, quantity } of body.items) {
    wanted.set(productId, (wanted.get(productId) || 0) + quantity);
  }

  const products = await Product.find({ _id: { $in: [...wanted.keys()] } });
  const byId = new Map(products.map((p) => [p.id, p]));

  const problems = [];
  const items = [];
  for (const [productId, quantity] of wanted) {
    const product = byId.get(productId);
    if (!product) {
      problems.push({ field: productId, message: "An item in your cart is no longer available" });
      continue;
    }
    if (product.stock < quantity) {
      problems.push({
        field: productId,
        message: product.stock === 0 ? `${product.name} is sold out` : `Only ${product.stock} of ${product.name} left`,
      });
    }
    items.push({
      product: product._id,
      name: product.name,
      price: product.price,
      image: product.image,
      quantity,
    });
  }
  if (problems.length) {
    throw new HttpError(409, problems.map((p) => p.message).join(". "), problems);
  }

  const total = round2(items.reduce((sum, item) => sum + item.price * item.quantity, 0));
  const base = { user: req.user._id, items, total, shipping: body.shipping };

  // Cash on delivery: the order is accepted now, so take the stock now.
  if (body.paymentMethod === "cod") {
    const reserved = await reserveStock(items);
    if (!reserved.ok) {
      throw new HttpError(409, `Sorry, ${reserved.failedItem.name} just sold out`);
    }
    let order;
    try {
      order = await Order.create({ ...base, paymentMethod: "cod", status: "placed" });
    } catch (err) {
      await releaseStock(items);
      throw err;
    }
    return res.status(201).json({ order });
  }

  // eSewa: nothing is taken until eSewa confirms the money arrived
  const origin = body.clientOrigin ? allowedOrigin(body.clientOrigin) : null;
  if (!origin) {
    throw new HttpError(400, "Unknown return address for the payment");
  }

  const order = await Order.create({
    ...base,
    paymentMethod: "esewa",
    status: "awaiting_payment",
    transactionUuid: crypto.randomUUID(),
    paymentStartedAt: new Date(),
  });
  res.status(201).json({ order, payment: buildPaymentForm(order, origin) });
});

// ---------------------------------------------------------------------------
// Helpers for eSewa orders
// ---------------------------------------------------------------------------

// Finds one of the buyer's eSewa orders from ANY of its payment attempts
function findEsewaOrderByAttempt(uuid, userId) {
  return Order.findOne({
    user: userId,
    paymentMethod: "esewa",
    $or: [{ transactionUuid: uuid }, { previousTransactionUuids: uuid }],
  });
}

async function loadOwnOrder(req) {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) throw new HttpError(404, "Order not found");
  const order = await Order.findOne({ _id: id, user: req.user._id });
  if (!order) throw new HttpError(404, "Order not found");
  return order;
}

function requireUnpaidEsewa(order, action) {
  if (order.paymentMethod === "esewa" && UNPAID.includes(order.status)) return;
  throw new HttpError(
    409,
    order.status === "paid" ? "This order is already paid" : `This order can't be ${action}`
  );
}

// Asks eSewa about every payment attempt of an order. Used before retrying or
// cancelling, because an earlier attempt may have been paid after all.
async function reconcileAttempts(order) {
  const attempts = [order.transactionUuid, ...[...order.previousTransactionUuids].reverse()]
    .filter(Boolean)
    .slice(0, 5);

  let unavailable = false;
  for (const uuid of attempts) {
    try {
      const status = await checkPaymentStatus({ transactionUuid: uuid, totalAmount: order.total });
      if (status.status === "COMPLETE") return { paid: { uuid, status }, unavailable: false };
    } catch {
      unavailable = true;
    }
  }
  return { paid: null, unavailable };
}

const STALE_CLAIM_MS = 2 * 60 * 1000;

// ---------------------------------------------------------------------------
// Settling an eSewa payment (used by every path that learns of a payment)
// ---------------------------------------------------------------------------
async function settleEsewaOrder(order, { refCode, confirmedStatus, paidUuid } = {}) {
  if (order.status === "paid" || order.status === "needs_refund") return order;

  // "Claim" the order so only one request settles it. The success page can be
  // opened twice (a double click, a refresh, two tabs), and stock must only be
  // taken once. A claim older than two minutes is assumed abandoned (the
  // server may have crashed) and can be taken over. A cancelled order can
  // still be claimed: if money really arrived, it's paid, whatever the buyer
  // clicked earlier.
  const claimed = await Order.findOneAndUpdate(
    {
      _id: order._id,
      $or: [
        { status: { $in: ["awaiting_payment", "payment_failed", "cancelled"] } },
        { status: "verifying", updatedAt: { $lt: new Date(Date.now() - STALE_CLAIM_MS) } },
      ],
    },
    { $set: { status: "verifying" } },
    { new: true }
  );

  if (!claimed) {
    // Another request is settling it right now: wait for the result
    for (let i = 0; i < 10; i++) {
      await sleep(500);
      const fresh = await Order.findById(order._id);
      if (fresh.status === "paid" || fresh.status === "needs_refund") return fresh;
      if (fresh.status !== "verifying") break;
    }
    throw new HttpError(409, "Your payment is still being processed. Please wait a moment and try again.");
  }

  try {
    const status =
      confirmedStatus ??
      (await checkPaymentStatus({
        transactionUuid: paidUuid ?? claimed.transactionUuid,
        totalAmount: claimed.total,
      }));

    if (status.status !== "COMPLETE") {
      const failed = ["NOT_FOUND", "CANCELED"].includes(status.status);
      claimed.status = failed ? "payment_failed" : "awaiting_payment";
      await claimed.save();
      throw new HttpError(402, "eSewa has not confirmed this payment");
    }

    if (Number.isFinite(status.totalAmount) && !sameAmount(status.totalAmount, claimed.total)) {
      throw new HttpError(400, "The paid amount doesn't match this order");
    }

    // Money has arrived: take the stock. If something sold out while the buyer
    // was at eSewa, flag the order for a refund instead of losing track of it.
    const reserved = await reserveStock(claimed.items);
    claimed.paidAt = new Date();
    claimed.esewaRefId = String(refCode || status.refId || "");
    claimed.status = reserved.ok ? "paid" : "needs_refund";
    await claimed.save();
    return claimed;
  } catch (err) {
    // Anything that went wrong before the order reached a final state:
    // release the claim so the payment can be retried.
    await Order.updateOne({ _id: claimed._id, status: "verifying" }, { $set: { status: "awaiting_payment" } });
    throw err;
  }
}

// ---------------------------------------------------------------------------
// eSewa sent the buyer back to the success page
// ---------------------------------------------------------------------------
router.post("/orders/esewa/verify", requireAuth, async (req, res) => {
  const { data } = parse(
    z.object({ data: z.string({ error: "Payment data is missing" }).min(10).max(5000) }),
    req.body
  );

  // Throws unless the response carries a valid eSewa signature
  const callback = decodeAndVerifyCallback(data);

  const order = await findEsewaOrderByAttempt(callback.transactionUuid, req.user._id);
  if (!order) throw new HttpError(404, "Order not found");

  if (callback.productCode !== config.esewa.productCode) {
    throw new HttpError(400, "This payment is for a different merchant");
  }
  if (callback.status !== "COMPLETE") {
    throw new HttpError(402, "eSewa did not report this payment as complete");
  }
  if (!sameAmount(callback.totalAmount, order.total)) {
    throw new HttpError(400, "The paid amount doesn't match this order");
  }

  const settled = await settleEsewaOrder(order, {
    refCode: callback.transactionCode,
    paidUuid: callback.transactionUuid,
  });
  res.json({ order: settled });
});

// ---------------------------------------------------------------------------
// eSewa sent the buyer back to the failure page. eSewa uses this page for
// cancelled AND still-pending payments, so ask eSewa what really happened.
// ---------------------------------------------------------------------------
router.post("/orders/esewa/failure", requireAuth, async (req, res) => {
  const { transactionUuid } = parse(
    z.object({ transactionUuid: z.string({ error: "Missing payment reference" }).min(8).max(64) }),
    req.body
  );

  const order = await findEsewaOrderByAttempt(transactionUuid, req.user._id);
  if (!order) throw new HttpError(404, "Order not found");

  // Already settled one way or the other: nothing to do
  if (order.status !== "awaiting_payment") return res.json({ order });

  let status;
  try {
    status = await checkPaymentStatus({ transactionUuid, totalAmount: order.total });
  } catch {
    return res.json({ order }); // can't tell yet, so leave it pending
  }

  if (status.status === "COMPLETE") {
    const settled = await settleEsewaOrder(order, {
      refCode: status.refId,
      confirmedStatus: status,
      paidUuid: transactionUuid,
    });
    return res.json({ order: settled });
  }

  // Only the CURRENT attempt's failure may mark the order failed. A failure
  // page from an older tab says nothing about the attempt now in progress.
  const isCurrentAttempt = transactionUuid === order.transactionUuid;
  if (isCurrentAttempt && ["NOT_FOUND", "CANCELED"].includes(status.status)) {
    order.status = "payment_failed";
    await order.save();
  }
  // PENDING / AMBIGUOUS: stays awaiting_payment
  res.json({ order });
});

// ---------------------------------------------------------------------------
// "Pay again" for an unpaid eSewa order: starts a fresh payment attempt
// ---------------------------------------------------------------------------
router.post("/orders/:id/esewa/retry", requireAuth, async (req, res) => {
  if (!config.esewa.enabled) throw new HttpError(400, ESEWA_OFF_MESSAGE);

  const { clientOrigin } = parse(
    z.object({ clientOrigin: z.string({ error: "Missing return address" }) }),
    req.body
  );
  const origin = allowedOrigin(clientOrigin);
  if (!origin) throw new HttpError(400, "Unknown return address for the payment");

  const order = await loadOwnOrder(req);
  requireUnpaidEsewa(order, "paid again");

  // An earlier attempt may have gone through after all
  if (order.status === "awaiting_payment") {
    const { paid, unavailable } = await reconcileAttempts(order);
    if (paid) {
      const settled = await settleEsewaOrder(order, {
        refCode: paid.status.refId,
        confirmedStatus: paid.status,
        paidUuid: paid.uuid,
      });
      return res.json({ order: settled });
    }
    // Can't ask eSewa, and the last attempt could still be completing
    if (unavailable && paymentWindowOpen(order)) {
      throw new HttpError(502, "We couldn't check your earlier payment with eSewa right now. Please try again in a moment.");
    }
  }

  // Don't send anyone to pay for something that has since sold out
  const products = await Product.find({ _id: { $in: order.items.map((i) => i.product) } });
  const byId = new Map(products.map((p) => [p.id, p]));
  const problems = [];
  for (const item of order.items) {
    const product = byId.get(item.product.toString());
    if (!product) problems.push(`${item.name} is no longer available`);
    else if (product.stock < item.quantity) {
      problems.push(product.stock === 0 ? `${item.name} is sold out` : `Only ${product.stock} of ${item.name} left`);
    }
  }
  if (problems.length) throw new HttpError(409, problems.join(". "));

  // New attempt. The filter on the current id makes a double click safe: only
  // one of two simultaneous requests can win, so no attempt id is ever lost.
  const updated = await Order.findOneAndUpdate(
    { _id: order._id, status: { $in: UNPAID }, transactionUuid: order.transactionUuid },
    {
      $push: { previousTransactionUuids: order.transactionUuid },
      $set: { transactionUuid: crypto.randomUUID(), paymentStartedAt: new Date(), status: "awaiting_payment" },
    },
    { new: true }
  );
  if (!updated) {
    throw new HttpError(409, "Another payment attempt was just started. Please use that eSewa window, or refresh and try again.");
  }

  res.json({ order: updated, payment: buildPaymentForm(updated, origin) });
});

// ---------------------------------------------------------------------------
// Cancel an unpaid eSewa order
// ---------------------------------------------------------------------------
router.post("/orders/:id/cancel", requireAuth, async (req, res) => {
  const order = await loadOwnOrder(req);
  requireUnpaidEsewa(order, "cancelled");

  if (order.status === "awaiting_payment") {
    // Never cancel an order the buyer has actually paid for
    const { paid, unavailable } = await reconcileAttempts(order);
    if (paid) {
      const settled = await settleEsewaOrder(order, {
        refCode: paid.status.refId,
        confirmedStatus: paid.status,
        paidUuid: paid.uuid,
      });
      return res.json({ order: settled });
    }
    if (unavailable && paymentWindowOpen(order)) {
      throw new HttpError(502, "We couldn't check with eSewa right now, so the order wasn't cancelled. Please try again in a moment.");
    }
  }

  // eSewa says nothing was paid (or the attempt has long expired)
  const cancelled = await Order.findOneAndUpdate(
    { _id: order._id, status: { $in: UNPAID } },
    { $set: { status: "cancelled" } },
    { new: true }
  );
  res.json({ order: cancelled ?? (await Order.findById(order._id)) });
});

// ---------------------------------------------------------------------------
// Reading orders (a buyer only ever sees their own)
// ---------------------------------------------------------------------------

// Must stay above "/orders/:id" so "mine" isn't read as an id.
// Cancelled orders are hidden from the list.
router.get("/orders/mine", requireAuth, async (req, res) => {
  const orders = await Order.find({ user: req.user._id, status: { $ne: "cancelled" } })
    .sort({ createdAt: -1 })
    .limit(50);
  res.json(orders);
});

router.get("/orders/:id", requireAuth, async (req, res) => {
  res.json(await loadOwnOrder(req));
});

export default router;