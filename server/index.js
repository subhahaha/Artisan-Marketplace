import mongoose from "mongoose";
import { config } from "./config.js";
import app from "./app.js";
import { seedCatalogIfEmpty, seedDemoSellerIfMissing } from "./seed.js";

async function start() {
  if (!config.mongoUri) {
    console.error(
      "MONGODB_URI is not set. Create server/.env and add your MongoDB Atlas connection string."
    );
    process.exit(1);
  }

  if (!config.jwtSecret || config.jwtSecret.length < 32) {
    console.error(
      "JWT_SECRET is missing or too short (it needs at least 32 characters). Generate one with:\n" +
        `  node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"\n` +
        "and add it to server/.env as JWT_SECRET=..."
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
  await seedDemoSellerIfMissing();

  // In Express 5 the listen callback also receives startup errors (for
  // example a port that is already taken), so it has to check for them.
  if (config.esewa.simulate) {
    console.log("eSewa SIMULATOR is ON: payments use a fake eSewa page on this server (local testing only)");
  }

  app.listen(config.port, (err) => {
    if (err) {
      console.error(`Could not start the server on port ${config.port}: ${err.message}`);
      if (err.code === "EADDRINUSE") {
        console.error(
          "Another program is already using this port, most likely an older server still running in another terminal. Close it and try again."
        );
      }
      process.exit(1);
    }
    console.log(`API running on http://localhost:${config.port}`);
  });
}

start().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});