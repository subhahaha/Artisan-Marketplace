import crypto from "node:crypto";
import express, { Router } from "express";
import { config } from "../config.js";

// A pretend eSewa, for testing the checkout on your own computer when eSewa's
// real test site is slow or unreachable. It is only mounted when
// ESEWA_SIMULATOR=true and never in production (see config.js).
//
// It behaves like the real thing where it matters: it rejects a wrongly signed
// form with eSewa's ES104 error, shows a payment page, and on "Pay" sends the
// buyer back with a signed ?data=... response, written the awkward way eSewa
// writes amounts ("1,450.0").
const router = Router();

// transaction_uuid -> { status, refId, total, successUrl, failureUrl }
const payments = new Map();

const sign = (message) =>
  crypto.createHmac("sha256", config.esewa.secretKey).update(message).digest("base64");

const escapeHtml = (value) =>
  String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const REQUIRED = [
  "amount", "tax_amount", "total_amount", "transaction_uuid", "product_code",
  "product_service_charge", "product_delivery_charge", "success_url", "failure_url",
  "signed_field_names", "signature",
];

const page = (body) => `<!doctype html><html><head><meta charset="utf-8"><title>eSewa (simulator)</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>body{font-family:system-ui,sans-serif;max-width:420px;margin:48px auto;padding:0 20px;color:#222}
.tag{background:#fff3cd;border:1px solid #e0c36a;padding:8px 12px;border-radius:4px;font-size:13px}
.box{border:1px solid #ddd;border-radius:6px;padding:16px;margin:20px 0}
button{font-size:16px;padding:10px 18px;border-radius:4px;border:0;cursor:pointer;margin-right:8px}
.pay{background:#60bb46;color:#fff}.cancel{background:#eee}</style></head><body>${body}</body></html>`;

// Step 1: the browser posts the signed form here, like it would to eSewa
router.post("/dev/esewa/form", express.urlencoded({ extended: false }), (req, res) => {
  const f = req.body ?? {};

  const missing = REQUIRED.filter((key) => f[key] === undefined || f[key] === "");
  if (missing.length) {
    return res.status(400).json({ code: "ES101", message: `Missing fields: ${missing.join(", ")}` });
  }

  const message = f.signed_field_names.split(",").map((n) => `${n}=${f[n]}`).join(",");
  if (sign(message) !== f.signature) {
    return res.status(400).json({ code: "ES104", message: "Invalid payload signature." });
  }

  const parts = ["amount", "tax_amount", "product_service_charge", "product_delivery_charge"].map(Number);
  if (Math.abs(parts.reduce((a, b) => a + b, 0) - Number(f.total_amount)) > 0.005) {
    return res.status(400).json({ code: "ES102", message: "total_amount must equal the sum of its parts." });
  }

  payments.set(f.transaction_uuid, {
    status: "PENDING",
    refId: null,
    total: Number(f.total_amount),
    successUrl: f.success_url,
    failureUrl: f.failure_url,
  });

  res.send(page(`
    <p class="tag">This is a <strong>simulated</strong> eSewa page for local testing. No real payment happens.</p>
    <h2>Pay with eSewa</h2>
    <div class="box">
      <p>Merchant: <strong>${escapeHtml(f.product_code)}</strong></p>
      <p>Amount: <strong>Rs. ${escapeHtml(f.total_amount)}</strong></p>
      <p style="font-size:12px;color:#666">Payment ${escapeHtml(f.transaction_uuid)}</p>
    </div>
    <form method="POST" action="/dev/esewa/decide">
      <input type="hidden" name="transaction_uuid" value="${escapeHtml(f.transaction_uuid)}">
      <button class="pay" name="action" value="pay">Pay</button>
      <button class="cancel" name="action" value="cancel">Cancel</button>
    </form>
    <p style="font-size:13px;color:#666">Close this tab instead to leave the payment pending, like abandoning it on the real site.</p>
  `));
});

// Step 2: the "buyer" decides
router.post("/dev/esewa/decide", express.urlencoded({ extended: false }), (req, res) => {
  const payment = payments.get(req.body?.transaction_uuid);
  if (!payment) return res.status(404).send(page("<p>Unknown payment.</p>"));

  if (req.body.action !== "pay") {
    payment.status = "CANCELED";
    return res.redirect(303, payment.failureUrl);
  }

  payment.status = "COMPLETE";
  payment.refId = `SIM${crypto.randomInt(100000, 999999)}`;

  // eSewa writes amounts like 1,450.0 and signs them exactly as written
  const totalText = payment.total.toLocaleString("en-US", { minimumFractionDigits: 1 });
  const names = "transaction_code,status,total_amount,transaction_uuid,product_code,signed_field_names";
  const body = {
    transaction_code: payment.refId,
    status: "COMPLETE",
    total_amount: totalText,
    transaction_uuid: req.body.transaction_uuid,
    product_code: config.esewa.productCode,
    signed_field_names: names,
  };
  const signature = sign(names.split(",").map((n) => `${n}=${body[n]}`).join(","));
  const data = Buffer.from(JSON.stringify({ ...body, signature })).toString("base64");

  res.redirect(303, `${payment.successUrl}?data=${data}`);
});

// The status check our server calls to double-check a payment
router.get("/dev/esewa/status", (req, res) => {
  const uuid = req.query.transaction_uuid;
  const payment = payments.get(uuid);
  res.json({
    product_code: config.esewa.productCode,
    transaction_uuid: uuid,
    total_amount: payment?.total ?? Number(req.query.total_amount),
    status: payment?.status ?? "NOT_FOUND",
    ref_id: payment?.refId ?? null,
  });
});

export default router;