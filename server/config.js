import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

// Locally, variables come from server/.env. On Render they come from the
// dashboard instead, and a missing .env file is simply ignored.
const here = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(here, ".env"), quiet: true });

const stripTrailingSlash = (url) => url.trim().replace(/\/+$/, "");

export const config = {
  port: Number(process.env.PORT) || 3001,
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
};