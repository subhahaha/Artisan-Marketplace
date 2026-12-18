import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import bcrypt from "bcryptjs";
import Product from "./models/Product.js";
import User from "./models/User.js";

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

// A ready-made seller account so a visitor (or recruiter) can try the
// dashboard without registering. These credentials are shown on the login
// page on purpose, so never keep anything valuable in this account.
export const DEMO_SELLER = {
  name: "Bhaktapur Clay Works",
  email: "seller@kaarigar.com",
  password: "password123",
};

export async function seedDemoSellerIfMissing() {
  if (await User.exists({ email: DEMO_SELLER.email })) return;

  await User.create({
    name: DEMO_SELLER.name,
    email: DEMO_SELLER.email,
    passwordHash: await bcrypt.hash(DEMO_SELLER.password, 10),
    role: "seller",
  });
  console.log("Created the demo seller account");
}