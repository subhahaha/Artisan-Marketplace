import { Router } from "express";
import mongoose from "mongoose";
import Product from "../models/Product.js";
import { requireAuth, requireRole } from "../middleware/requireAuth.js";
import {uploadProductImage} from "../middleware/upload.js";
import { uploadToCloudinary } from "../utils/cloudinaryUpload.js";

const router = Router();

// Only these fields can be set by the client. Anything else in the request
// body (id, source, owner...) is ignored, so a client can't, for example,
// create a "catalog" product or give a listing to someone else.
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

// Everything below this line that changes data needs a logged-in seller.
const sellerOnly = [requireAuth, requireRole("seller")];

// --- Public: anyone can browse -----------------------------------------

router.get("/products", async (_req, res) => {
  const products = await Product.find({ source: "catalog" }).sort({ _id: 1 });
  res.json(products);
});

router.get("/sellerProducts", async (_req, res) => {
  const products = await Product.find({ source: "seller" }).sort({ _id: 1 });
  res.json(products);
});

// --- Seller dashboard ---------------------------------------------------

// Must stay above the "/:id" routes so "mine" isn't read as an id.
router.get("/sellerProducts/mine", sellerOnly, async (req, res) => {
  const products = await Product.find({
    source: "seller",
    owner: req.user._id,
  }).sort({ _id: 1 });
  res.json(products);
});

// router.post("/sellerProducts", sellerOnly, async (req, res) => {
//   const product = await Product.create({
//     ...pickEditable(req.body),
//     source: "seller",
//     owner: req.user._id,
//     seller: req.user.name,
//   });
//   res.status(201).json(product);
// });


router.post(
  "/sellerProducts",
  sellerOnly,
  uploadProductImage,
  async (req, res) => {
    try {
      let imageData = {};

      if (req.file) {
        imageData = await uploadToCloudinary(req.file.buffer);
      }

      const product = await Product.create({
        ...pickEditable(req.body),
        image: imageData.url || "",
        imagePublicId: imageData.publicId || "",
        source: "seller",
        owner: req.user._id,
        seller: req.user.name,
      });

      res.status(201).json(product);
    } catch (error) {
      console.error("Product creation error:", error);
      res.status(500).json({ error: "Failed to create product" });
    }
  }
);

// router.put("/sellerProducts/:id", sellerOnly, async (req, res) => {
//   const { id } = req.params;
//   if (!mongoose.isValidObjectId(id)) return notFound(res);

//   // Filtering by owner means other sellers' listings simply "don't exist"
//   // for this user, so they can't edit or even probe them.
//   const product = await Product.findOne({
//     _id: id,
//     source: "seller",
//     owner: req.user._id,
//   });
//   if (!product) return notFound(res);

//   product.set(pickEditable(req.body));
//   await product.save(); // runs the schema validation
//   res.json(product);
// });


router.put(
  "/sellerProducts/:id",
  sellerOnly,
  uploadProductImage,
  async (req, res) => {
    try {
      const { id } = req.params;
      if (!mongoose.isValidObjectId(id)) return notFound(res);

      const product = await Product.findOne({
        _id: id,
        source: "seller",
        owner: req.user._id,
      });

      if (!product) return notFound(res);

      const updates = pickEditable(req.body);

      if (req.file) {
        const imageData = await uploadToCloudinary(req.file.buffer);

        updates.image = imageData.url;
        updates.imagePublicId = imageData.publicId;
      }

      product.set(updates);
      await product.save();

      res.json(product);
    } catch (error) {
      console.error("Product update error:", error);
      res.status(500).json({ error: "Failed to update product" });
    }
  }
);


router.delete("/sellerProducts/:id", sellerOnly, async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) return notFound(res);

  const result = await Product.deleteOne({
    _id: id,
    source: "seller",
    owner: req.user._id,
  });
  if (result.deletedCount === 0) return notFound(res);
  res.status(204).end();
});

export default router;