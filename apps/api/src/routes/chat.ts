import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { db } from "../db.js";
import { requireAuth, type AuthedRequest } from "../auth.js";
import { answerQuestion, type Stage } from "../rag/answer.js";
import { providerErrorMessage } from "../llm.js";

export const chatRouter = Router();
chatRouter.use(requireAuth);

const Uuid = z.string().uuid();
const Ask = z.object({
  question: z.string().trim().min(1, "Ask a question").max(2000, "Question is too long"),
  documentIds: z.array(Uuid).max(100).optional(),
  conversationId: Uuid.optional(),
});
const Title = z.object({ title: z.string().trim().min(1).max(120) });
const Feedback = z.object({
  rating: z.union([z.literal(1), z.literal(-1), z.literal(0)]),
  reason: z.string().trim().max(500).optional(),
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

const uid = (req: unknown) => (req as AuthedRequest).userId;
const MESSAGE_COLS = `id, conversation_id AS "conversationId", role, content, citations, closest, grounded,
  feedback, feedback_reason AS "feedbackReason", created_at AS "createdAt"`;

// ---------------------------------------------------------------- conversations

chatRouter.get("/conversations", async (req, res) => {
  const { rows } = await db.query(
    `SELECT c.id, c.title, c.updated_at AS "updatedAt",
            (SELECT count(*)::int FROM messages m WHERE m.conversation_id = c.id AND m.user_id = $1) AS "messageCount"
     FROM conversations c WHERE c.user_id = $1 ORDER BY c.updated_at DESC LIMIT 100`,
    [uid(req)],
  );
  res.json({ conversations: rows });
});

chatRouter.post("/conversations", async (req, res) => {
  const parsed = Title.partial().safeParse(req.body ?? {});
  const title = (parsed.success && parsed.data.title) || "New chat";
  const { rows } = await db.query(
    `INSERT INTO conversations (user_id, title) VALUES ($1, $2) RETURNING id, title, updated_at AS "updatedAt"`,
    [uid(req), title],
  );
  res.status(201).json({ conversation: { ...rows[0], messageCount: 0 } });
});

chatRouter.patch("/conversations/:id", async (req, res) => {
  const id = Uuid.safeParse(req.params.id);
  const body = Title.safeParse(req.body);
  if (!id.success || !body.success) return res.status(400).json({ error: "Invalid title" });
  const { rows } = await db.query(
    `UPDATE conversations SET title=$1 WHERE id=$2 AND user_id=$3 RETURNING id, title, updated_at AS "updatedAt"`,
    [body.data.title, id.data, uid(req)],
  );
  if (!rows[0]) return res.status(404).json({ error: "Not found" });
  res.json({ conversation: rows[0] });
});

chatRouter.delete("/conversations/:id", async (req, res) => {
  const id = Uuid.safeParse(req.params.id);
  if (!id.success) return res.status(404).json({ error: "Not found" });
  // messages (and their message_documents rows) cascade from the conversation
  const { rows } = await db.query(`DELETE FROM conversations WHERE id=$1 AND user_id=$2 RETURNING id`, [id.data, uid(req)]);
  if (!rows[0]) return res.status(404).json({ error: "Not found" });
  res.json({ ok: true });
});

chatRouter.get("/conversations/:id/messages", async (req, res) => {
  const id = Uuid.safeParse(req.params.id);
  if (!id.success) return res.status(404).json({ error: "Not found" });
  const { rows } = await db.query(
    `SELECT ${MESSAGE_COLS} FROM messages WHERE user_id=$1 AND conversation_id=$2 ORDER BY created_at ASC, role DESC LIMIT 400`,
    [uid(req), id.data],
  );
  res.json({ messages: rows });
});

// ---------------------------------------------------------------- feedback

chatRouter.post("/messages/:id/feedback", async (req, res) => {
  const id = Uuid.safeParse(req.params.id);
  const body = Feedback.safeParse(req.body);
  if (!id.success || !body.success) return res.status(400).json({ error: "Invalid feedback" });
  const { rating, reason } = body.data;
  const { rows } = await db.query(
    `UPDATE messages SET feedback=$1, feedback_reason=$2 WHERE id=$3 AND user_id=$4 AND role='assistant' RETURNING id`,
    [rating === 0 ? null : rating, rating === -1 ? (reason ?? null) : null, id.data, uid(req)],
  );
  if (!rows[0]) return res.status(404).json({ error: "Not found" });
  res.json({ ok: true });
});

// ---------------------------------------------------------------- ask

/**
 * With `Accept: text/event-stream` the answer is delivered as server-sent events: progress stages
 * while we search/read/check, then the final validated answer. We stream *progress*, not tokens:
 * text is only shown after its citations are validated (see README).
 */
chatRouter.post("/ask", askLimiter, async (req, res) => {
  const userId = uid(req);
  const parsed = Ask.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid input" });
  const { question, documentIds, conversationId } = parsed.data;

  let conversation: { id: string; title: string; updatedAt: string } | undefined;
  if (conversationId) {
    conversation = (
      await db.query(`SELECT id, title, updated_at AS "updatedAt" FROM conversations WHERE id=$1 AND user_id=$2`, [conversationId, userId])
    ).rows[0];
    if (!conversation) return res.status(404).json({ error: "Conversation not found" });
  }

  const stream = String(req.headers.accept ?? "").includes("text/event-stream");
  const send = (event: string, data: unknown) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  if (stream) {
    res.status(200).set({ "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no" });
    res.flushHeaders();
  }

  try {
    const prev = conversation
      ? await db.query<{ content: string }>(
          `SELECT content FROM messages WHERE user_id=$1 AND conversation_id=$2 AND role='user' ORDER BY created_at DESC LIMIT 3`,
          [userId, conversation.id],
        )
      : { rows: [] };
    const answer = await answerQuestion(
      userId,
      question,
      prev.rows.map((r) => r.content).reverse(),
      documentIds?.length ? documentIds : null,
      (s: Stage) => stream && send("stage", s),
    );
    const saved = await saveExchange(userId, conversation, question, answer);
    const payload = {
      conversation: saved.conversation,
      question: { id: saved.qm.id, conversationId: saved.conversation.id, role: "user", content: question, citations: [], closest: [], createdAt: saved.qm.createdAt },
      answer: {
        id: saved.am.id,
        conversationId: saved.conversation.id,
        role: "assistant",
        content: answer.text,
        citations: answer.citations,
        closest: answer.closest,
        grounded: answer.found,
        reason: answer.reason,
        feedback: null,
        createdAt: saved.am.createdAt,
      },
    };
    if (stream) {
      send("done", payload);
      res.end();
    } else res.json(payload);
  } catch (e) {
    const msg = providerErrorMessage(e) ?? "Something went wrong";
    console.error("[ask]", providerErrorMessage(e) ? (e as Error).message : e);
    if (stream) {
      send("error", { error: msg });
      res.end();
    } else res.status(providerErrorMessage(e) ? 503 : 500).json({ error: msg });
  }
});

async function saveExchange(
  userId: string,
  existing: { id: string; title: string } | undefined,
  question: string,
  answer: Awaited<ReturnType<typeof answerQuestion>>,
) {
  return db.tx(async (q) => {
    const conversation = existing
      ? (
          await q.query<{ id: string; title: string; updatedAt: string }>(
            `UPDATE conversations SET updated_at=now() WHERE id=$1 AND user_id=$2 RETURNING id, title, updated_at AS "updatedAt"`,
            [existing.id, userId],
          )
        ).rows[0]!
      : (
          await q.query<{ id: string; title: string; updatedAt: string }>(
            `INSERT INTO conversations (user_id, title) VALUES ($1, $2) RETURNING id, title, updated_at AS "updatedAt"`,
            [userId, titleFrom(question)],
          )
        ).rows[0]!;
    const qm = (
      await q.query<{ id: string; createdAt: string }>(
        `INSERT INTO messages (user_id, conversation_id, role, content) VALUES ($1,$2,'user',$3) RETURNING id, created_at AS "createdAt"`,
        [userId, conversation.id, question],
      )
    ).rows[0]!;
    const am = (
      await q.query<{ id: string; createdAt: string }>(
        `INSERT INTO messages (user_id, conversation_id, role, content, citations, closest, grounded, question_id, created_at)
         VALUES ($1,$2,'assistant',$3,$4::jsonb,$5::jsonb,$6,$7, now() + interval '1 millisecond') RETURNING id, created_at AS "createdAt"`,
        [userId, conversation.id, answer.text, JSON.stringify(answer.citations), JSON.stringify(answer.closest), answer.found, qm.id],
      )
    ).rows[0]!;
    // Every document whose text is stored in this answer (citations OR closest passages), so deleting it purges this answer.
    for (const docId of new Set([...answer.citations, ...answer.closest].map((c) => c.documentId))) {
      await q.query(`INSERT INTO message_documents (message_id, document_id, user_id) VALUES ($1,$2,$3)`, [am.id, docId, userId]);
    }
    return { conversation, qm, am };
  });
}

function titleFrom(question: string) {
  const t = question.replace(/\s+/g, " ").trim();
  return t.length > 60 ? `${t.slice(0, 57)}…` : t;
}

