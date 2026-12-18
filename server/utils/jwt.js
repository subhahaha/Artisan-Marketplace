import jwt from "jsonwebtoken";
import { config } from "../config.js";

// Pinning the algorithm on both sign and verify stops "alg: none" and
// algorithm-switching tricks.
const ALGORITHM = "HS256";

export function signToken(user) {
  return jwt.sign({ role: user.role }, config.jwtSecret, {
    subject: user.id,
    expiresIn: config.jwtExpiresIn,
    algorithm: ALGORITHM,
  });
}

export function verifyToken(token) {
  return jwt.verify(token, config.jwtSecret, { algorithms: [ALGORITHM] });
}