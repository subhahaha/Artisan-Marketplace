import mongoose from "mongoose";
import User from "../models/User.js";
import { verifyToken } from "../utils/jwt.js";

// Checks the "Authorization: Bearer <token>" header, loads the user from the
// database, and puts them on req.user. The user is re-loaded on every request
// so a deleted account or a changed role takes effect immediately.
export async function requireAuth(req, res, next) {
  const [scheme, token] = (req.headers.authorization || "").split(" ");
  if (scheme !== "Bearer" || !token) {
    return res.status(401).json({ error: "Please log in to continue" });
  }

  let payload;
  try {
    payload = verifyToken(token);
  } catch {
    return res
      .status(401)
      .json({ error: "Your session has expired. Please log in again." });
  }

  if (!mongoose.isValidObjectId(payload.sub)) {
    return res.status(401).json({ error: "Invalid login. Please log in again." });
  }

  const user = await User.findById(payload.sub);
  if (!user) {
    return res
      .status(401)
      .json({ error: "Account not found. Please log in again." });
  }

  req.user = user;
  next();
}

// Use after requireAuth. The role check happens here on the server, because
// hiding a button in the frontend is not security.
export const requireRole = (role) => (req, res, next) => {
  if (req.user?.role !== role) {
    return res.status(403).json({ error: `Only ${role} accounts can do this` });
  }
  next();
};