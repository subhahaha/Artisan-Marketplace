import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

// Locally, variables come from server/.env. On Render they come from the
// dashboard instead, and a missing .env file is simply ignored.
const here = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(here, ".env"), quiet: true });

const stripTrailingSlash = (url) => url.trim().replace(/\/+$/, "");

const port = Number(process.env.PORT) || 3001;

// A fake eSewa payment page served by this server, for testing on your own
// computer when eSewa's real test site is slow or unreachable. It can never
// switch on in production.
const simulateEsewa =
  process.env.ESEWA_SIMULATOR === "true" && process.env.NODE_ENV !== "production";

export const config = {
  port,
  mongoUri: process.env.MONGODB_URI,

  // Frontend origins allowed to call this API (CORS). Comma-separated, e.g.
  // "http://localhost:5173,https://artisan-marketplace-lime.vercel.app"
  // Trailing slashes are stripped because browsers send origins without them.
  clientUrls: (process.env.CLIENT_URL || "http://localhost:5173")
    .split(",")
    .map(stripTrailingSlash)
    .filter(Boolean),

  // Secret used to sign login tokens. Anyone who knows it can forge a login,
  // so it lives only in server/.env (or Render's environment settings).
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "7d",

  // Failed login/register attempts allowed per IP every 15 minutes.
  authRateLimit: Number(process.env.AUTH_RATE_LIMIT) || 10,

  // eSewa ePay v2. The defaults below are eSewa's public TEST (UAT) values
  // from developer.esewa.com.np, so no setup is needed for testing. For real
  // payments you would set all four from your own eSewa merchant account.
  esewa: {
    simulate: simulateEsewa,
    // Whether buyers are offered eSewa at all. Off unless switched on, so a
    // deployed site never shows a payment option that can't work. The local
    // simulator switches it on by itself.
    enabled: simulateEsewa || process.env.ESEWA_ENABLED === "true",
    productCode: process.env.ESEWA_PRODUCT_CODE || "EPAYTEST",
    secretKey: process.env.ESEWA_SECRET_KEY || "8gBm/:&EnhH.1/q",
    formUrl: simulateEsewa
      ? `http://localhost:${port}/dev/esewa/form`
      : process.env.ESEWA_FORM_URL ||
        "https://rc-epay.esewa.com.np/api/epay/main/v2/form",
    // eSewa's documentation and SDKs list two hosts for the test status API,
    // so both are tried in order. Set ESEWA_STATUS_URL to use just one.
    statusUrls: simulateEsewa
      ? [`http://localhost:${port}/dev/esewa/status`]
      : process.env.ESEWA_STATUS_URL
      ? [process.env.ESEWA_STATUS_URL]
      : [
          "https://rc.esewa.com.np/api/epay/transaction/status/",
          "https://uat.esewa.com.np/api/epay/transaction/status/",
        ],
  },
};