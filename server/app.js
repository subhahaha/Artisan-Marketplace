import express from "express";
import cors from "cors";
import mongoose from "mongoose";
import { config } from "./config.js";
import productsRouter from "./routes/products.js";

// The Express app is built here and started in index.js. Keeping them apart
// means the app can be imported by tests without opening a port.
const app = express();

app.use(cors({ origin: config.clientUrls }));
app.use(express.json({ limit: "100kb" }));

app.get("/health", (_req, res) => {
  res.json({
    ok: true,
    db: mongoose.connection.readyState === 1 ? "connected" : "disconnected",
  });
});

app.use(productsRouter);

app.use((_req, res) => {
  res.status(404).json({ error: "Not found" });
});

// Error handler. Express 5 forwards errors from async route handlers here
// automatically, so routes don't need their own try/catch.
app.use((err, _req, res, _next) => {
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Invalid JSON body" });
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

  console.error(err);
  res.status(err.status || 500).json({
    error: err.status ? err.message : "Something went wrong on the server",
  });
});

export default app;