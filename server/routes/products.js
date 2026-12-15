import { Router } from "express";
import mongoose from "mongoose";
import Product from "../models/Product.js";

const router = Router();

// Only these fields can be set by the client. Anything else in the request
// body (id, source, createdAt...) is ignored, so a client can't, for example,
// create a "catalog" product or overwrite an id.
const EDITABLE_FIELDS = [
  "name",
  "category",
  "price",
  "stock",
  "image",
  "description",
];

function pickEditable(body = {}) {
  const data = {};
  for (const field of EDITABLE_FIELDS) {
    if (body[field] !== undefined) data[field] = body[field];
  }
  return data;
}

const notFound = (res) => res.status(404).json({ error: "Listing not found" });

// --- Starter catalog (read-only) ---------------------------------------

router.get("/products", async (_req, res) => {
  const products = await Product.find({ source: "catalog" }).sort({ _id: 1 });
  res.json(products);
});

// --- Seller listings (full CRUD) ---------------------------------------

router.get("/sellerProducts", async (_req, res) => {
  const products = await Product.find({ source: "seller" }).sort({ _id: 1 });
  res.json(products);
});

router.post("/sellerProducts", async (req, res) => {
  const product = await Product.create({
    ...pickEditable(req.body),
    source: "seller",
  });
  res.status(201).json(product);
});

router.put("/sellerProducts/:id", async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) return notFound(res);

  const product = await Product.findOne({ _id: id, source: "seller" });
  if (!product) return notFound(res);

  product.set(pickEditable(req.body));
  await product.save(); // runs the schema validation
  res.json(product);
});

router.delete("/sellerProducts/:id", async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) return notFound(res);

  const result = await Product.deleteOne({ _id: id, source: "seller" });
  if (result.deletedCount === 0) return notFound(res);
  res.status(204).end();
});

export default router;