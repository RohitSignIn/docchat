import { Router, type Request, type Response, type NextFunction } from "express";
import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { db } from "./db.js";
import { config } from "./config.js";
import { mailEnabled, sendMail } from "./mail.js";

const COOKIE = "dc_session";
const MAX_AGE_MS = 7 * 24 * 3600 * 1000;
const DUMMY_HASH = bcrypt.hashSync("timing-equaliser", 12);

export interface AuthedRequest extends Request {
  userId: string;
}

const Email = z.string().trim().toLowerCase().email("Enter a valid email address").max(254);
const Password = z.string().min(8, "Password must be at least 8 characters").max(200);
const Credentials = z.object({ email: Email, password: Password });
const Signup = Credentials.extend({ name: z.string().trim().max(100).optional() });

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

/** The session carries the user's session_version; bumping it (password reset) signs out every device. */
function setSession(res: Response, userId: string, version: number) {
  const token = jwt.sign({ sub: userId, v: version }, config.JWT_SECRET, { expiresIn: "7d", algorithm: "HS256" });
  res.cookie(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax", // not sent on cross-site POSTs -> CSRF protection for our state-changing routes
    secure: config.COOKIE_SECURE,
    maxAge: MAX_AGE_MS,
    path: "/",
  });
}

/** Every data route goes through this. The user id ONLY ever comes from the verified token. */
export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const token = req.cookies?.[COOKIE];
  if (!token) return res.status(401).json({ error: "Not signed in" });
  let payload: { sub?: string; v?: number };
  try {
    payload = jwt.verify(token, config.JWT_SECRET, { algorithms: ["HS256"] }) as typeof payload;
    if (!payload.sub) throw new Error("no sub");
  } catch {
    res.clearCookie(COOKIE, { path: "/" });
    return res.status(401).json({ error: "Session expired" });
  }
  try {
    // Deleted accounts and sessions from before a password reset are rejected.
    const { rows } = await db.query<{ session_version: number }>(`SELECT session_version FROM users WHERE id = $1`, [payload.sub]);
    if (!rows[0] || rows[0].session_version !== (payload.v ?? 0)) {
      res.clearCookie(COOKIE, { path: "/" });
      return res.status(401).json({ error: "Session expired. Please sign in again." });
    }
    (req as AuthedRequest).userId = payload.sub;
    next();
  } catch (e) {
    next(e);
  }
}

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false });

export const authRouter = Router();

const resetLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 5, standardHeaders: true, legacyHeaders: false });

/** Which sign-in options this deployment has configured, so the UI only shows working ones. */
authRouter.get("/providers", (_req, res) => {
  res.json({
    google: Boolean(config.GOOGLE_CLIENT_ID && config.GOOGLE_CLIENT_SECRET),
    emailReset: mailEnabled() || config.NODE_ENV !== "production",
    // Google sign-in must start on the same address Google returns to (the state cookie is per address).
    appUrl: config.APP_URL,
  });
});

authRouter.post("/signup", authLimiter, async (req, res) => {
  const parsed = Signup.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid input" });
  const { email, password, name } = parsed.data;
  const hash = await bcrypt.hash(password, 12);
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO users (email, password_hash, name) VALUES ($1, $2, $3) ON CONFLICT (email) DO NOTHING RETURNING id`,
    [email, hash, name || null],
  );
  if (!rows[0]) return res.status(409).json({ error: "An account with that email already exists. Sign in instead." });
  setSession(res, rows[0].id, 0);
  res.status(201).json({ user: { id: rows[0].id, email, name: name || null } });
});

authRouter.post("/login", authLimiter, async (req, res) => {
  const parsed = Credentials.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid email or password" });
  const { email, password } = parsed.data;
  const { rows } = await db.query<{ id: string; password_hash: string | null; session_version: number }>(
    `SELECT id, password_hash, session_version FROM users WHERE email = $1`,
    [email],
  );
  // Compare against a dummy hash when the user doesn't exist, so timing doesn't reveal accounts.
  const hash = rows[0]?.password_hash ?? DUMMY_HASH;
  const ok = await bcrypt.compare(password, hash);
  if (!rows[0] || !rows[0].password_hash || !ok) return res.status(401).json({ error: "Invalid email or password" });
  setSession(res, rows[0].id, rows[0].session_version);
  res.json({ user: { id: rows[0].id, email } });
});

authRouter.post("/logout", (_req, res) => {
  res.clearCookie(COOKIE, { path: "/" });
  res.json({ ok: true });
});

authRouter.get("/me", requireAuth, async (req, res) => {
  const { rows } = await db.query<{ id: string; email: string; name: string | null }>(`SELECT id, email, name FROM users WHERE id = $1`, [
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

// ---------------------------------------------------------------- password reset

const RESET_MINUTES = 30;

/** Always answers the same way, so it can't be used to find out which emails have accounts. */
authRouter.post("/forgot", resetLimiter, async (req, res) => {
  const parsed = z.object({ email: Email }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Enter a valid email address" });
  const { rows } = await db.query<{ id: string }>(`SELECT id FROM users WHERE email = $1`, [parsed.data.email]);
  if (rows[0]) {
    const token = randomBytes(32).toString("base64url");
    await db.query(`DELETE FROM password_resets WHERE user_id = $1`, [rows[0].id]); // only the newest link works
    await db.query(`INSERT INTO password_resets (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '${RESET_MINUTES} minutes')`, [
      sha256(token),
      rows[0].id,
    ]);
    const link = `${config.APP_URL}/reset-password?token=${token}`;
    await sendMail(
      parsed.data.email,
      "Reset your DocChat password",
      `Someone asked to reset the password for your DocChat account.\n\nReset it here (valid for ${RESET_MINUTES} minutes, works once):\n${link}\n\nIf this wasn't you, ignore this email. Your password won't change.`,
      `<p>Someone asked to reset the password for your DocChat account.</p><p><a href="${link}">Reset your password</a> (valid for ${RESET_MINUTES} minutes, works once).</p><p>If this wasn't you, ignore this email. Your password won't change.</p>`,
    ).catch((e) => console.error("reset mail failed", e));
  }
  res.json({ ok: true });
});

authRouter.post("/reset", resetLimiter, async (req, res) => {
  const parsed = z.object({ token: z.string().min(20).max(200), password: Password }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid request" });
  const hash = await bcrypt.hash(parsed.data.password, 12);
  const user = await db.tx(async (q) => {
    const { rows } = await q.query<{ user_id: string }>(
      `UPDATE password_resets SET used_at = now()
        WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now()
        RETURNING user_id`,
      [sha256(parsed.data.token)],
    );
    if (!rows[0]) return null;
    const u = await q.query<{ id: string; session_version: number }>(
      `UPDATE users SET password_hash = $1, session_version = session_version + 1 WHERE id = $2 RETURNING id, session_version`,
      [hash, rows[0].user_id],
    );
    await q.query(`DELETE FROM password_resets WHERE user_id = $1`, [rows[0].user_id]);
    return u.rows[0];
  });
  if (!user) return res.status(400).json({ error: "This reset link is invalid or has expired. Request a new one." });
  setSession(res, user.id, user.session_version); // every other device is now signed out
  res.json({ ok: true });
});

// ---------------------------------------------------------------- Continue with Google (OAuth 2.0 code flow)

const STATE_COOKIE = "dc_oauth_state";
const redirectUri = () => `${config.APP_URL}/api/auth/google/callback`;

authRouter.get("/google", (_req, res) => {
  if (!config.GOOGLE_CLIENT_ID) return res.redirect(`${config.APP_URL}/login?error=google_unavailable`);
  const state = randomBytes(24).toString("base64url");
  res.cookie(STATE_COOKIE, state, { httpOnly: true, sameSite: "lax", secure: config.COOKIE_SECURE, maxAge: 10 * 60 * 1000, path: "/" });
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: config.GOOGLE_CLIENT_ID,
    redirect_uri: redirectUri(),
    response_type: "code",
    scope: "openid email profile",
    state,
    prompt: "select_account",
  }).toString();
  res.redirect(url.toString());
});

authRouter.get("/google/callback", authLimiter, async (req, res) => {
  const fail = (why: string) => res.redirect(`${config.APP_URL}/login?error=${why}`);
  const expected = req.cookies?.[STATE_COOKIE];
  res.clearCookie(STATE_COOKIE, { path: "/" });
  const { code, state } = req.query as { code?: string; state?: string };
  if (!code || !state || !expected || state !== expected) return fail("google_state");
  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: config.GOOGLE_CLIENT_ID,
        client_secret: config.GOOGLE_CLIENT_SECRET,
        redirect_uri: redirectUri(),
        grant_type: "authorization_code",
      }),
    });
    if (!tokenRes.ok) return fail("google_token");
    const { access_token } = (await tokenRes.json()) as { access_token?: string };
    const infoRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", { headers: { authorization: `Bearer ${access_token}` } });
    if (!infoRes.ok) return fail("google_profile");
    const info = (await infoRes.json()) as { sub?: string; email?: string; email_verified?: boolean; name?: string };
    if (!info.sub || !info.email || info.email_verified !== true) return fail("google_unverified");
    const email = info.email.toLowerCase();
    // Same verified email = same person: link to an existing password account rather than making a duplicate.
    const { rows } = await db.query<{ id: string; session_version: number }>(
      `INSERT INTO users (email, name, google_sub) VALUES ($1, $2, $3)
       ON CONFLICT (email) DO UPDATE SET google_sub = COALESCE(users.google_sub, EXCLUDED.google_sub),
                                         name = COALESCE(users.name, EXCLUDED.name)
       RETURNING id, session_version`,
      [email, info.name?.slice(0, 100) ?? null, info.sub],
    );
    const u = rows[0];
    if (!u) return fail("google_failed");
    setSession(res, u.id, u.session_version);
    res.redirect(`${config.APP_URL}/`);
  } catch (e) {
    console.error("google sign-in failed", e);
    fail("google_failed");
  }
});
