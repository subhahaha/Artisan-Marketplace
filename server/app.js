import express from "express";
import cors from "cors";
import mongoose from "mongoose";
import { config } from "./config.js";
import authRouter from "./routes/auth.js";
import productsRouter from "./routes/products.js";
import ordersRouter from "./routes/orders.js";
import devEsewaRouter from "./routes/devEsewa.js";

// The Express app is built here and started in index.js. Keeping them apart
// means the app can be imported by tests without opening a port.
const app = express();

// Render sits behind a proxy. Trusting one hop lets the rate limiter see each
// visitor's real IP instead of the proxy's.
app.set("trust proxy", 1);

app.use(cors({ origin: config.clientUrls }));
app.use(express.json({ limit: "100kb" }));

app.get("/health", (_req, res) => {
  res.json({
    ok: true,
    db: mongoose.connection.readyState === 1 ? "connected" : "disconnected",
  });
});

// Lets the frontend know which payment options to offer
app.get("/config", (_req, res) => {
  res.json({
    payments: {
      cod: true,
      esewa: config.esewa.enabled,
      esewaSimulated: config.esewa.simulate,
    },
  });
});

app.use(authRouter);
app.use(productsRouter);
app.use(ordersRouter);

// Fake eSewa for local testing only (never mounted in production)
if (config.esewa.simulate) app.use(devEsewaRouter);

app.use((_req, res) => {
  res.status(404).json({ error: "Not found" });
});

// Error handler. Express 5 forwards errors from async route handlers here
// automatically, so routes don't need their own try/catch.
app.use((err, _req, res, _next) => {
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Invalid JSON body" });
  }

  // Errors we raised ourselves with a list of field problems (see routes/auth.js)
  if (err.details) {
    return res
      .status(err.status || 400)
      .json({ error: err.message, details: err.details });
  }

  if (err.name === "ValidationError") {
    return res.status(400).json({
      error: "Validation failed",
      details: Object.values(err.errors).map((e) => ({
        field: e.path,
        message:
          e.name === "CastError" ? `${e.path} has an invalid value` : e.message,
      })),
    });
  }

  // Expected rejections (a sold-out item, a bad request) aren't worth a log
  // entry; only unexpected failures are.
  if (!err.status || err.status >= 500) console.error(err);
  res.status(err.status || 500).json({
    error: err.status ? err.message : "Something went wrong on the server",
  });
});

export default app;