import { Router, type Request, type Response, type NextFunction } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { db } from "./db.js";
import { config } from "./config.js";

const COOKIE = "dc_session";
const MAX_AGE_MS = 7 * 24 * 3600 * 1000;
const DUMMY_HASH = bcrypt.hashSync("timing-equaliser", 12);

export interface AuthedRequest extends Request {
  userId: string;
}

const Credentials = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(8, "Password must be at least 8 characters").max(200),
});

function setSession(res: Response, userId: string) {
  const token = jwt.sign({ sub: userId }, config.JWT_SECRET, { expiresIn: "7d", algorithm: "HS256" });
  res.cookie(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax", // not sent on cross-site POSTs -> CSRF protection for our state-changing routes
    secure: config.COOKIE_SECURE,
    maxAge: MAX_AGE_MS,
    path: "/",
  });
}

/** Every data route goes through this. The user id ONLY ever comes from the verified token. */
export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const token = req.cookies?.[COOKIE];
  if (!token) return res.status(401).json({ error: "Not signed in" });
  try {
    const payload = jwt.verify(token, config.JWT_SECRET, { algorithms: ["HS256"] }) as { sub?: string };
    if (!payload.sub) throw new Error("no sub");
    (req as AuthedRequest).userId = payload.sub;
    next();
  } catch {
    res.clearCookie(COOKIE, { path: "/" });
    return res.status(401).json({ error: "Session expired" });
  }
}

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false });

export const authRouter = Router();

authRouter.post("/signup", authLimiter, async (req, res) => {
  const parsed = Credentials.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid input" });
  const { email, password } = parsed.data;
  const hash = await bcrypt.hash(password, 12);
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO users (email, password_hash) VALUES ($1, $2) ON CONFLICT (email) DO NOTHING RETURNING id`,
    [email, hash],
  );
  if (!rows[0]) return res.status(409).json({ error: "An account with that email already exists" });
  setSession(res, rows[0].id);
  res.status(201).json({ user: { id: rows[0].id, email } });
});

authRouter.post("/login", authLimiter, async (req, res) => {
  const parsed = Credentials.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid email or password" });
  const { email, password } = parsed.data;
  const { rows } = await db.query<{ id: string; password_hash: string }>(
    `SELECT id, password_hash FROM users WHERE email = $1`,
    [email],
  );
  // Compare against a dummy hash when the user doesn't exist, so timing doesn't reveal accounts.
  const hash = rows[0]?.password_hash ?? DUMMY_HASH;
  const ok = await bcrypt.compare(password, hash);
  if (!rows[0] || !ok) return res.status(401).json({ error: "Invalid email or password" });
  setSession(res, rows[0].id);
  res.json({ user: { id: rows[0].id, email } });
});

authRouter.post("/logout", (_req, res) => {
  res.clearCookie(COOKIE, { path: "/" });
  res.json({ ok: true });
});

authRouter.get("/me", requireAuth, async (req, res) => {
  const { rows } = await db.query<{ id: string; email: string }>(`SELECT id, email FROM users WHERE id = $1`, [
    (req as AuthedRequest).userId,
  ]);
  if (!rows[0]) return res.status(401).json({ error: "Not signed in" });
  res.json({ user: rows[0] });
});

/** Account deletion: everything cascades from users (documents, versions, chunks, messages). */
authRouter.delete("/account", requireAuth, async (req, res) => {
  const userId = (req as AuthedRequest).userId;
  await db.tx(async (q) => {
    await q.query(`DELETE FROM message_documents WHERE user_id = $1`, [userId]);
    await q.query(`DELETE FROM users WHERE id = $1`, [userId]);
  });
  res.clearCookie(COOKIE, { path: "/" });
  res.json({ ok: true });
});
