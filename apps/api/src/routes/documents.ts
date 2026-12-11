import { Router } from "express";
import multer from "multer";
import { z } from "zod";
import { db } from "../db.js";
import { config } from "../config.js";
import { requireAuth, type AuthedRequest } from "../auth.js";
import { detectType } from "../ingest/parse.js";
import { startIngest } from "../ingest/pipeline.js";

// Memory storage on purpose: the original file is never written to disk, so there is nothing to clean up.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.MAX_UPLOAD_MB * 1024 * 1024, files: 1 },
});

export const documentsRouter = Router();
documentsRouter.use(requireAuth);

const Uuid = z.string().uuid();

documentsRouter.get("/", async (req, res) => {
  const userId = (req as unknown as AuthedRequest).userId;
  const { rows: docs } = await db.query(
    `SELECT id, name, current_version_id AS "currentVersionId", created_at AS "createdAt", updated_at AS "updatedAt"
     FROM documents WHERE user_id = $1 ORDER BY updated_at DESC`,
    [userId],
  );
  const { rows: versions } = await db.query(
    `SELECT id, document_id AS "documentId", version, status, error, warnings, page_count AS "pageCount",
            chunk_count AS "chunkCount", size_bytes AS "sizeBytes", summary,
            suggested_questions AS "suggestedQuestions", created_at AS "createdAt"
     FROM document_versions WHERE user_id = $1 ORDER BY version DESC`,
    [userId],
  );
  res.json({
    documents: docs.map((d: any) => {
      const vs = versions.filter((v: any) => v.documentId === d.id);
      return { ...d, current: vs.find((v: any) => v.id === d.currentVersionId) ?? null, latest: vs[0] ?? null, versions: vs };
    }),
  });
});

documentsRouter.post("/", (req, res, next) => {
  upload.single("file")(req, res, (err: any) => {
    if (err?.code === "LIMIT_FILE_SIZE") return res.status(413).json({ error: `File is larger than ${config.MAX_UPLOAD_MB} MB` });
    if (err) return next(err);
    next();
  });
}, async (req, res) => {
  const userId = (req as unknown as AuthedRequest).userId;
  const file = req.file;
  if (!file) return res.status(400).json({ error: "No file uploaded" });
  // busboy hands us latin1; browsers send UTF-8 filenames.
  const filename = Buffer.from(file.originalname, "latin1").toString("utf8");
  const type = detectType(file.buffer, filename);
  if (!type) return res.status(415).json({ error: "Unsupported file. Upload PDF, DOCX, TXT or Markdown." });

  const target = req.body?.documentId ? Uuid.safeParse(req.body.documentId) : null;
  if (target && !target.success) return res.status(400).json({ error: "Invalid documentId" });

  const result = await startIngest({
    userId,
    filename,
    buf: file.buffer,
    type,
    mime: file.mimetype || type,
    targetDocumentId: target?.data,
  });
  res.status(result.outcome === "processing" ? 202 : 200).json(result);
});

/**
 * Hard delete. In one transaction: chat answers that cited this document (they contain its text),
 * then the document, which cascades to all versions, chunks and embeddings.
 */
documentsRouter.delete("/:id", async (req, res) => {
  const userId = (req as unknown as AuthedRequest).userId;
  const id = Uuid.safeParse(req.params.id);
  if (!id.success) return res.status(404).json({ error: "Not found" });
  const result = await db.tx(async (q) => {
    const doc = (await q.query(`SELECT id FROM documents WHERE id=$1 AND user_id=$2`, [id.data, userId])).rows[0];
    if (!doc) return null;
    const msgs = await q.query(
      `DELETE FROM messages WHERE user_id=$1 AND id IN (SELECT message_id FROM message_documents WHERE user_id=$1 AND document_id=$2)
       RETURNING id, question_id`,
      [userId, id.data],
    );
    // The paired questions go too, so the chat doesn't show questions with missing answers.
    const qids = msgs.rows.map((m: any) => m.question_id).filter(Boolean);
    if (qids.length) await q.query(`DELETE FROM messages WHERE user_id=$1 AND id = ANY($2::uuid[])`, [userId, qids]);
    await q.query(`DELETE FROM message_documents WHERE user_id=$1 AND document_id=$2`, [userId, id.data]);
    const chunks = await q.query<{ n: string }>(`SELECT count(*) AS n FROM chunks WHERE user_id=$1 AND document_id=$2`, [userId, id.data]);
    await q.query(`DELETE FROM documents WHERE id=$1 AND user_id=$2`, [id.data, userId]);
    return { deletedChunks: Number(chunks.rows[0]!.n), deletedAnswers: msgs.rows.length };
  });
  if (!result) return res.status(404).json({ error: "Not found" });
  res.json({ ok: true, ...result });
});

/**
 * Rename. The name is also how re-uploads are matched to a document (same name = new version),
 * so two documents can't share a name.
 */
documentsRouter.patch("/:id", async (req, res) => {
  const userId = (req as unknown as AuthedRequest).userId;
  const id = Uuid.safeParse(req.params.id);
  const body = z.object({ name: z.string().trim().min(1).max(200) }).safeParse(req.body);
  if (!id.success) return res.status(404).json({ error: "Not found" });
  if (!body.success) return res.status(400).json({ error: "Name must be 1–200 characters" });
  const name = body.data.name.normalize("NFC").replace(/[\u0000-\u001f]/g, "");
  const clash = await db.query(`SELECT id FROM documents WHERE user_id=$1 AND name_key=$2 AND id<>$3`, [userId, name.toLowerCase(), id.data]);
  if (clash.rows[0]) return res.status(409).json({ error: `You already have a document named "${name}"` });
  const { rows } = await db.query(
    `UPDATE documents SET name=$1, name_key=$2, updated_at=now() WHERE id=$3 AND user_id=$4 RETURNING id, name`,
    [name, name.toLowerCase(), id.data, userId],
  );
  if (!rows[0]) return res.status(404).json({ error: "Not found" });
  res.json({ document: rows[0] });
});

/**
 * The extracted text of the current version, in reading order, for the in-app viewer.
 * Original files are never stored, so this (what DocChat actually searches) is what we can show.
 */
documentsRouter.get("/:id/text", async (req, res) => {
  const userId = (req as unknown as AuthedRequest).userId;
  const id = Uuid.safeParse(req.params.id);
  if (!id.success) return res.status(404).json({ error: "Not found" });
  const doc = await db.query<{ id: string; name: string; version: number; pageCount: number | null }>(
    `SELECT d.id, d.name, v.version, v.page_count AS "pageCount"
       FROM documents d JOIN document_versions v ON v.id = d.current_version_id
      WHERE d.id = $1 AND d.user_id = $2 AND v.user_id = $2`,
    [id.data, userId],
  );
  if (!doc.rows[0]) return res.status(404).json({ error: "Not found" });
  const { rows } = await db.query(
    `SELECT c.ordinal, c.page_start AS "pageStart", c.page_end AS "pageEnd", c.heading, c.content, c.suspicious
       FROM chunks c JOIN documents d ON d.id = c.document_id AND c.version_id = d.current_version_id
      WHERE c.document_id = $1 AND c.user_id = $2
      ORDER BY c.ordinal`,
    [id.data, userId],
  );
  res.json({ document: { ...doc.rows[0], version: Number(doc.rows[0].version) }, chunks: rows });
});
