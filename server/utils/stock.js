import Product from "../models/Product.js";

// Takes stock for every item in an order. Each product is updated with
// "only if enough is left" in the same database operation, so two buyers
// can never both take the last one. If any item fails, everything already
// taken is put back.
export async function reserveStock(items) {
  const taken = [];
  try {
    for (const item of items) {
      const result = await Product.updateOne(
        { _id: item.product, stock: { $gte: item.quantity } },
        { $inc: { stock: -item.quantity } }
      );
      if (result.modifiedCount !== 1) {
        await releaseStock(taken);
        return { ok: false, failedItem: item };
      }
      taken.push(item);
    }
    return { ok: true };
  } catch (err) {
    await releaseStock(taken);
    throw err;
  }
}

export async function releaseStock(items) {
  for (const item of items) {
    await Product.updateOne({ _id: item.product }, { $inc: { stock: item.quantity } });
  }
}