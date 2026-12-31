import mongoose from "mongoose";

// Keep in sync with the category list in src/data/products.js
export const CATEGORIES = [
  "Pottery",
  "Textiles",
  "Jewelry",
  "Woodwork",
  "Paper Craft",
];

const productSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Name is required"],
      trim: true,
      minlength: [3, "Name must be at least 3 characters"],
      maxlength: [80, "Name is too long"],
    },
    category: {
      type: String,
      required: [true, "Category is required"],
      enum: { values: CATEGORIES, message: "Select a valid category" },
    },
    price: {
      type: Number,
      required: [true, "Price is required"],
      validate: {
        validator: (v) => v > 0 && v <= 1000000,
        message: "Price must be greater than 0 and at most 1,000,000",
      },
    },
    stock: {
      type: Number,
      required: [true, "Stock is required"],
      min: [0, "Stock can't be negative"],
      validate: {
        validator: Number.isInteger,
        message: "Stock must be a whole number",
      },
    },
    image: {
      type: String,
      required: [true, "Image URL is required"],
      trim: true,
      match: [/^https?:\/\/\S+$/i, "Image must be a valid http(s) URL"],
    },
    imagePublicId: {
    type: String,
    default: "",
    },
    description: {
      type: String,
      required: [true, "Description is required"],
      trim: true,
      minlength: [10, "Description must be at least 10 characters"],
      maxlength: [500, "Description is too long"],
    },
    // Display name shown on the product ("by ...").
    seller: { type: String, trim: true, default: "" },

    // The seller account that created this listing. The starter catalog has
    // no owner. Used for the dashboard and for edit/delete permissions.
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },

    // "catalog" = the starter products, read-only through the API.
    // "seller"  = listings created from the seller dashboard.
    source: {
      type: String,
      enum: ["catalog", "seller"],
      default: "seller",
      index: true,
    },
  },
  {
    timestamps: true,
    toJSON: {
      versionKey: false,
      // The frontend expects a string `id`, not Mongo's `_id`.
      transform: (_doc, ret) => {
        ret.id = ret._id.toString();
        delete ret._id;
        delete ret.owner; // internal; the browser doesn't need it
        return ret;
      },
    },
  }
);

export default mongoose.model("Product", productSchema);