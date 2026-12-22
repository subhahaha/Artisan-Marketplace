import crypto from "node:crypto";
import { config } from "../config.js";
import { HttpError } from "./httpError.js";

const { esewa } = config;

// "1450" for whole rupees, "1450.50" otherwise
export function formatAmount(value) {
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2);
}

export const sameAmount = (a, b) => Math.abs(a - b) < 0.005;

// eSewa signs messages with HMAC-SHA256 using a secret only we and eSewa
// know, then base64-encodes the result.
const sign = (message) =>
  crypto.createHmac("sha256", esewa.secretKey).update(message).digest("base64");

// Constant-time comparison, so response timing can't leak the signature
function safeEqual(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

// Everything the browser needs to send the buyer to eSewa's payment page.
// `origin` is the frontend's address (checked against CLIENT_URL before we
// get here), so eSewa can send the buyer back to it.
export function buildPaymentForm(order, origin) {
  const total = formatAmount(order.total);
  const fields = {
    amount: total,
    tax_amount: "0",
    total_amount: total,
    transaction_uuid: order.transactionUuid,
    product_code: esewa.productCode,
    product_service_charge: "0",
    product_delivery_charge: "0",
    success_url: `${origin}/payment/success`,
    failure_url: `${origin}/payment/failure/${order.transactionUuid}`,
    signed_field_names: "total_amount,transaction_uuid,product_code",
  };
  fields.signature = sign(
    `total_amount=${fields.total_amount},transaction_uuid=${fields.transaction_uuid},product_code=${fields.product_code}`
  );
  return { url: esewa.formUrl, fields };
}

// Fields that must be covered by eSewa's signature. Without this check a
// response could "sign" only harmless fields and leave the amount unprotected.
const MUST_BE_SIGNED = ["total_amount", "transaction_uuid", "product_code", "status"];

// eSewa redirects the buyer back with ?data=<base64 JSON>. Decode it and prove
// it really came from eSewa by re-computing its signature.
export function decodeAndVerifyCallback(encoded) {
  // A "+" in a query string is turned into a space by browsers, which would
  // corrupt the base64, so put it back.
  const base64 = String(encoded).trim().replace(/ /g, "+");

  let text;
  let payload;
  try {
    text = Buffer.from(base64, "base64").toString("utf8");
    payload = JSON.parse(text);
  } catch {
    throw new HttpError(400, "The payment response couldn't be read");
  }

  if (
    !payload ||
    typeof payload !== "object" ||
    typeof payload.signature !== "string" ||
    typeof payload.signed_field_names !== "string"
  ) {
    throw new HttpError(400, "The payment response is incomplete");
  }

  const names = payload.signed_field_names.split(",").map((n) => n.trim());
  if (!MUST_BE_SIGNED.every((n) => names.includes(n)) || names.some((n) => payload[n] === undefined)) {
    throw new HttpError(400, "The payment response is incomplete");
  }

  // eSewa signs total_amount exactly as it wrote it, which can be 1000.0,
  // "1000.0" or "1,000.0". JSON parsing would turn 1000.0 into 1000, so read
  // the original text and try the plausible spellings.
  const rawMatch = text.match(/"total_amount"\s*:\s*(?:"([^"]*)"|([^,}\s]+))/);
  const rawTotal = rawMatch ? rawMatch[1] ?? rawMatch[2] : String(payload.total_amount);
  const spellings = [...new Set([rawTotal, rawTotal.replace(/,/g, ""), String(payload.total_amount)])];

  const matching = spellings.find((total) => {
    const message = names
      .map((name) => `${name}=${name === "total_amount" ? total : payload[name]}`)
      .join(",");
    return safeEqual(sign(message), payload.signature);
  });

  if (matching === undefined) {
    throw new HttpError(400, "The payment response failed its security check");
  }

  return {
    transactionUuid: String(payload.transaction_uuid),
    status: String(payload.status),
    productCode: String(payload.product_code),
    transactionCode: payload.transaction_code ? String(payload.transaction_code) : "",
    totalAmount: Number(matching.replace(/,/g, "")),
  };
}

// Asks eSewa directly what happened to a payment. This is the authoritative
// answer, used to double-check the redirect and to settle unclear cases.
export async function checkPaymentStatus({ transactionUuid, totalAmount }) {
  const query = new URLSearchParams({
    product_code: esewa.productCode,
    total_amount: formatAmount(totalAmount),
    transaction_uuid: transactionUuid,
  });

  let lastError;
  for (const base of esewa.statusUrls) {
    try {
      const res = await fetch(`${base}?${query}`, { signal: AbortSignal.timeout(8000) });
      const data = await res.json();
      if (typeof data?.status === "string") {
        // eSewa's docs and SDKs name these fields differently, so accept both
        return {
          status: data.status,
          refId: data.refId ?? data.ref_id ?? null,
          totalAmount: Number(data.totalAmount ?? data.total_amount),
        };
      }
      lastError = new Error("Unexpected response from eSewa");
    } catch (err) {
      lastError = err;
    }
  }

  console.error(`eSewa status check failed: ${lastError?.message}`);
  throw new HttpError(
    502,
    "We couldn't confirm the payment with eSewa right now. Please try again in a moment."
  );
}