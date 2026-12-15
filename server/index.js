import mongoose from "mongoose";
import { config } from "./config.js";
import app from "./app.js";
import { seedCatalogIfEmpty } from "./seed.js";

async function start() {
  if (!config.mongoUri) {
    console.error(
      "MONGODB_URI is not set. Copy server/.env.example to server/.env and add your MongoDB Atlas connection string."
    );
    process.exit(1);
  }

  try {
    await mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 10000 });
  } catch (err) {
    console.error(`Could not connect to MongoDB: ${err.message}`);
    console.error(
      "Check the username/password in MONGODB_URI, and that Atlas > Network Access allows your IP."
    );
    process.exit(1);
  }
  console.log("Connected to MongoDB");

  await seedCatalogIfEmpty();

  app.listen(config.port, () => {
    console.log(`API running on http://localhost:${config.port}`);
  });
}

start().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});