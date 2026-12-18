import { Router } from "express";
import bcrypt from "bcryptjs";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import User from "../models/User.js";
import { signToken } from "../utils/jwt.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { config } from "../config.js";

const router = Router();

const email = z
  .string({ error: "Email is required" })
  .trim()
  .toLowerCase()
  .email("Enter a valid email address");

const registerSchema = z.object({
  name: z
    .string({ error: "Name is required" })
    .trim()
    .min(2, "Name must be at least 2 characters")
    .max(60, "Name is too long"),
  email,
  // bcrypt only uses the first 72 bytes, so longer passwords are refused
  // rather than silently truncated.
  password: z
    .string({ error: "Password is required" })
    .min(8, "Password must be at least 8 characters")
    .max(72, "Password is too long"),
  role: z.enum(["buyer", "seller"], { error: "Choose an account type" }).default("buyer"),
});

const loginSchema = z.object({
  email,
  password: z.string({ error: "Password is required" }).min(1, "Password is required"),
});

function parse(schema, body) {
  const result = schema.safeParse(body ?? {});
  if (!result.success) {
    const err = new Error("Validation failed");
    err.status = 400;
    err.details = result.error.issues.map((i) => ({
      field: i.path.join("."),
      message: i.message,
    }));
    throw err;
  }
  return result.data;
}

// Slows down password guessing. Only failed attempts count, so normal use
// never hits the limit.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: config.authRateLimit,
  skipSuccessfulRequests: true,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Too many attempts. Please wait a few minutes and try again." },
});

// Compared against when the email doesn't exist, so a wrong email and a wrong
// password take about the same time and give the same answer.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 10);

router.post("/auth/register", authLimiter, async (req, res) => {
  const data = parse(registerSchema, req.body);

  if (await User.exists({ email: data.email })) {
    return res
      .status(409)
      .json({ error: "An account with this email already exists" });
  }

  const passwordHash = await bcrypt.hash(data.password, 10);

  let user;
  try {
    user = await User.create({
      name: data.name,
      email: data.email,
      passwordHash,
      role: data.role,
    });
  } catch (err) {
    // Two sign-ups with the same email at the same instant: the unique index
    // catches the second one.
    if (err.code === 11000) {
      return res
        .status(409)
        .json({ error: "An account with this email already exists" });
    }
    throw err;
  }

  res.status(201).json({ token: signToken(user), user });
});

router.post("/auth/login", authLimiter, async (req, res) => {
  const { email, password } = parse(loginSchema, req.body);

  const user = await User.findOne({ email }).select("+passwordHash");
  const passwordOk = await bcrypt.compare(
    password,
    user ? user.passwordHash : DUMMY_HASH
  );

  if (!user || !passwordOk) {
    return res.status(401).json({ error: "Invalid email or password" });
  }

  res.json({ token: signToken(user), user });
});

router.get("/auth/me", requireAuth, (req, res) => {
  res.json({ user: req.user });
});

export default router;