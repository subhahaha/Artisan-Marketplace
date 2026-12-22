import mongoose from "mongoose";

// A snapshot of what was bought. Name, price and image are copied in, so an
// old order still reads correctly if the seller later edits or deletes the product.
const itemSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true },
    name: { type: String, required: true },
    price: { type: Number, required: true, min: 0 },
    image: { type: String, default: "" },
    quantity: {
      type: Number,
      required: true,
      min: 1,
      validate: { validator: Number.isInteger, message: "Quantity must be a whole number" },
    },
  },
  { _id: false }
);

// placed           cash on delivery, order accepted
// awaiting_payment eSewa order created, buyer hasn't finished paying
// verifying        briefly, while the server is confirming a payment
// paid             eSewa confirmed the payment
// payment_failed   eSewa says the payment was cancelled or never happened
// needs_refund     paid, but the item sold out in the meantime
// cancelled        the buyer cancelled an unpaid eSewa order (hidden from their list)
export const ORDER_STATUSES = [
  "placed",
  "awaiting_payment",
  "verifying",
  "paid",
  "payment_failed",
  "needs_refund",
  "cancelled",
];

const orderSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    items: {
      type: [itemSchema],
      validate: { validator: (v) => v.length > 0, message: "An order needs at least one item" },
    },
    total: { type: Number, required: true, min: 0 },
    shipping: {
      fullName: { type: String, required: true, trim: true },
      email: { type: String, required: true, trim: true },
      phone: { type: String, required: true, trim: true },
      address: { type: String, required: true, trim: true },
      city: { type: String, required: true, trim: true },
    },
    paymentMethod: { type: String, enum: ["cod", "esewa"], required: true },
    status: { type: String, enum: ORDER_STATUSES, required: true },

    // Unique per payment attempt; how eSewa and we refer to the same payment.
    // "Pay again" starts a new attempt, so the earlier ones are remembered:
    // a buyer who finishes paying in an old eSewa tab must still be matched
    // to this order.
    transactionUuid: { type: String, index: true },
    previousTransactionUuids: { type: [String], default: [] },
    paymentStartedAt: { type: Date },
    esewaRefId: { type: String },
    paidAt: { type: Date },
  },
  {
    timestamps: true,
    toJSON: {
      versionKey: false,
      transform: (_doc, ret) => {
        ret.id = ret._id.toString();
        delete ret._id;
        delete ret.user;
        delete ret.previousTransactionUuids;
        return ret;
      },
    },
  }
);

export default mongoose.model("Order", orderSchema);