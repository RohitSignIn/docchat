import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { db } from "../db.js";
import { requireAuth, type AuthedRequest } from "../auth.js";
import { answerQuestion } from "../rag/answer.js";

export const chatRouter = Router();
chatRouter.use(requireAuth);

const Ask = z.object({
  question: z.string().trim().min(1, "Ask a question").max(2000, "Question is too long"),
  documentIds: z.array(z.string().uuid()).max(100).optional(),
});

// Per-user limit (keyed by the verified user id) to cap LLM spend.
const askLimiter = rateLimit({
  windowMs: 60_000,
  limit: 20,
  keyGenerator: (req) => (req as AuthedRequest).userId,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many questions, slow down a little." },
});

chatRouter.get("/messages", async (req, res) => {
  const { rows } = await db.query(
    `SELECT id, role, content, citations, grounded, created_at AS "createdAt"
     FROM messages WHERE user_id=$1 ORDER BY created_at ASC, role DESC LIMIT 200`,
    [(req as AuthedRequest).userId],
  );
  res.json({ messages: rows });
});

chatRouter.delete("/messages", async (req, res) => {
  const userId = (req as AuthedRequest).userId;
  await db.tx(async (q) => {
    await q.query(`DELETE FROM message_documents WHERE user_id=$1`, [userId]);
    await q.query(`DELETE FROM messages WHERE user_id=$1`, [userId]);
  });
  res.json({ ok: true });
});

chatRouter.post("/ask", askLimiter, async (req, res) => {
  const userId = (req as AuthedRequest).userId;
  const parsed = Ask.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid input" });
  const { question, documentIds } = parsed.data;

  const prev = await db.query<{ content: string }>(
    `SELECT content FROM messages WHERE user_id=$1 AND role='user' ORDER BY created_at DESC LIMIT 3`,
    [userId],
  );
  const answer = await answerQuestion(userId, question, prev.rows.map((r) => r.content).reverse(), documentIds?.length ? documentIds : null);

  const saved = await db.tx(async (q) => {
    const qm = (
      await q.query<{ id: string; createdAt: string }>(
        `INSERT INTO messages (user_id, role, content) VALUES ($1,'user',$2) RETURNING id, created_at AS "createdAt"`,
        [userId, question],
      )
    ).rows[0]!;
    const am = (
      await q.query<{ id: string; createdAt: string }>(
        `INSERT INTO messages (user_id, role, content, citations, grounded, question_id, created_at)
         VALUES ($1,'assistant',$2,$3::jsonb,$4,$5, now() + interval '1 millisecond') RETURNING id, created_at AS "createdAt"`,
        [userId, answer.text, JSON.stringify(answer.citations), answer.found, qm.id],
      )
    ).rows[0]!;
    for (const docId of new Set(answer.citations.map((c) => c.documentId))) {
      await q.query(`INSERT INTO message_documents (message_id, document_id, user_id) VALUES ($1,$2,$3)`, [am.id, docId, userId]);
    }
    return { qm, am };
  });

  res.json({
    question: { id: saved.qm.id, role: "user", content: question, citations: [], createdAt: saved.qm.createdAt },
    answer: {
      id: saved.am.id,
      role: "assistant",
      content: answer.text,
      citations: answer.citations,
      grounded: answer.found,
      reason: answer.reason,
      createdAt: saved.am.createdAt,
    },
  });
});
