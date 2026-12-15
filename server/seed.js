import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Product from "./models/Product.js";

const here = path.dirname(fileURLToPath(import.meta.url));

// db.json is no longer a database. It only holds the 12 starter products,
// which get copied into MongoDB the first time the server runs against an
// empty database (Render's free tier has no shell, so this runs automatically).
export async function seedCatalogIfEmpty() {
  const alreadySeeded = await Product.exists({ source: "catalog" });
  if (alreadySeeded) return;

  const raw = await fs.readFile(path.join(here, "db.json"), "utf8");
  const { products } = JSON.parse(raw);

  // Drop the old json-server ids; MongoDB generates its own.
  const docs = products.map(({ id: _oldId, ...rest }) => ({
    ...rest,
    source: "catalog",
  }));

  await Product.insertMany(docs);
  console.log(`Seeded ${docs.length} starter products into MongoDB`);
}