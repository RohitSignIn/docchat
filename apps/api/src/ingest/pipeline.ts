import { createHash } from "node:crypto";
import { waitUntil } from "@vercel/functions";
import { db, toVector } from "../db.js";
import { embed, providerErrorMessage } from "../llm.js";
import { parseFile, ParseError } from "./parse.js";
import { chunkLines } from "./chunk.js";
import { addImageText } from "./imageText.js";
import { summarize } from "./summary.js";

type FileType = "pdf" | "docx" | "txt" | "md";

export interface StartResult {
  documentId: string;
  versionId: string | null;
  version: number | null;
  outcome: "processing" | "unchanged";
}

/**
 * Registers an upload. A file with the same name as an existing document (or an explicit
 * targetDocumentId) becomes a NEW VERSION of it. The old version keeps answering until the new one
 * is fully indexed, then is swapped out atomically and its chunks hard-deleted.
 */
export async function startIngest(args: {
  userId: string;
  filename: string;
  buf: Buffer;
  type: FileType;
  mime: string;
  targetDocumentId?: string;
}): Promise<StartResult> {
  const { userId, filename, buf, type, mime } = args;
  const hash = createHash("sha256").update(buf).digest("hex");
  const name = filename.normalize("NFC").replace(/[\u0000-\u001f]/g, "").slice(0, 200) || "untitled";

  const res = await db.tx(async (q) => {
    let doc: { id: string; current_version_id: string | null } | undefined;
    if (args.targetDocumentId) {
      doc = (await q.query(`SELECT id, current_version_id FROM documents WHERE id=$1 AND user_id=$2`, [args.targetDocumentId, userId])).rows[0];
      if (!doc) throw new HttpError(404, "Document not found");
    } else {
      doc = (
        await q.query(
          `INSERT INTO documents (user_id, name, name_key) VALUES ($1, $2, $3)
           ON CONFLICT (user_id, name_key) DO UPDATE SET updated_at = now()
           RETURNING id, current_version_id`,
          [userId, name, name.toLowerCase()],
        )
      ).rows[0];
    }
    const docId = doc!.id;

    // Same bytes as what's already live? Nothing to do.
    const live = (
      await q.query<{ content_hash: string }>(`SELECT content_hash FROM document_versions WHERE id=$1 AND user_id=$2`, [
        doc!.current_version_id,
        userId,
      ])
    ).rows[0];
    if (live?.content_hash === hash) return { documentId: docId, versionId: null, version: null, outcome: "unchanged" as const };

    const next = (
      await q.query<{ v: number }>(`SELECT COALESCE(MAX(version), 0) + 1 AS v FROM document_versions WHERE document_id=$1 AND user_id=$2`, [
        docId,
        userId,
      ])
    ).rows[0]!.v;
    const ver = (
      await q.query<{ id: string }>(
        `INSERT INTO document_versions (document_id, user_id, version, content_hash, mime, size_bytes, status)
         VALUES ($1, $2, $3, $4, $5, $6, 'processing') RETURNING id`,
        [docId, userId, next, hash, mime, buf.length],
      )
    ).rows[0]!;
    await q.query(`UPDATE documents SET updated_at = now() WHERE id=$1 AND user_id=$2`, [docId, userId]);
    return { documentId: docId, versionId: ver.id, version: Number(next), outcome: "processing" as const };
  });

  if (res.outcome === "processing") {
    // Runs after the response is sent. The file buffer lives only in memory for the duration of processing.
    // On serverless (Vercel), waitUntil keeps the function alive until indexing finishes; locally it's a no-op.
    waitUntil(processVersion(userId, res.documentId, res.versionId!, buf, type));
  }
  return res;
}

async function processVersion(userId: string, documentId: string, versionId: string, buf: Buffer, type: FileType) {
  try {
    const parsed = await parseFile(buf, type);
    const docName = (await db.query<{ name: string }>(`SELECT name FROM documents WHERE id=$1 AND user_id=$2`, [documentId, userId])).rows[0]?.name;
    if (!docName) return; // deleted while we were parsing

    // Charts, scans and screenshots: read with the vision model and placed where the image appeared.
    const img = await addImageText(parsed.lines, parsed.images, docName);
    if (img.read) parsed.warnings.push(`Text from ${img.read} image(s) was read by AI; check figures against the original.`);
    if (img.skipped) parsed.warnings.push(`${img.skipped} more image(s) were not read (limit per document).`);
    if (img.failed) parsed.warnings.push(`${img.failed} image(s) could not be read.`);
    const chunks = chunkLines(img.lines);
    if (!chunks.length) {
      throw new ParseError(
        parsed.images.length ? "No text found. The images in this file didn't contain readable text." : "No text could be extracted from this file.",
      );
    }

    // Embed with document name + section heading as context; store the raw content for citations.
    // The overview (summary + starter questions) is generated alongside; it never fails the ingestion.
    const [vectors, overview] = await Promise.all([
      embed(chunks.map((c) => `${docName}${c.heading ? ` — ${c.heading}` : ""}\n${c.content}`)),
      summarize(docName, chunks).catch((e) => {
        console.error("[ingest] summary failed", versionId, (e as Error).message);
        return null;
      }),
    ]);

    await db.tx(async (q) => {
      // Document may have been deleted, or a newer version may have gone live, while we embedded.
      const doc = (
        await q.query<{ cur: number | null }>(
          `SELECT v.version AS cur FROM documents d LEFT JOIN document_versions v ON v.id = d.current_version_id
           WHERE d.id=$1 AND d.user_id=$2 FOR UPDATE OF d`,
          [documentId, userId],
        )
      ).rows[0];
      const mine = (await q.query<{ version: number }>(`SELECT version FROM document_versions WHERE id=$1 AND user_id=$2`, [versionId, userId])).rows[0];
      if (!doc || !mine) return;
      if (doc.cur != null && doc.cur > mine.version) {
        await q.query(`UPDATE document_versions SET status='superseded' WHERE id=$1 AND user_id=$2`, [versionId, userId]);
        return;
      }
      for (let start = 0; start < chunks.length; start += 50) {
        const params: unknown[] = [];
        const rows = chunks.slice(start, start + 50).map((c, j) => {
          params.push(userId, documentId, versionId, c.ordinal, c.pageStart, c.pageEnd, c.heading, c.content, c.suspicious, toVector(vectors[start + j]!));
          const b = j * 10;
          return `($${b + 1},$${b + 2},$${b + 3},$${b + 4},$${b + 5},$${b + 6},$${b + 7},$${b + 8},$${b + 9},$${b + 10}::vector)`;
        });
        await q.query(
          `INSERT INTO chunks (user_id, document_id, version_id, ordinal, page_start, page_end, heading, content, suspicious, embedding)
           VALUES ${rows.join(",")}`,
          params,
        );
      }
      // Atomic swap: point the document at the new version, then hard-delete every older chunk.
      await q.query(`UPDATE documents SET current_version_id=$1, updated_at=now() WHERE id=$2 AND user_id=$3`, [versionId, documentId, userId]);
      await q.query(`DELETE FROM chunks WHERE document_id=$1 AND user_id=$2 AND version_id <> $3`, [documentId, userId, versionId]);
      await q.query(
        `UPDATE document_versions SET status='superseded' WHERE document_id=$1 AND user_id=$2 AND id <> $3 AND status IN ('ready','processing')`,
        [documentId, userId, versionId],
      );
      await q.query(
        `UPDATE document_versions SET status='ready', page_count=$1, chunk_count=$2, warnings=$3, summary=$4,
           suggested_questions=$5::jsonb WHERE id=$6 AND user_id=$7`,
        [
          parsed.pageCount,
          chunks.length,
          parsed.warnings.join(" ") || null,
          overview?.summary ?? null,
          overview ? JSON.stringify(overview.questions) : null,
          versionId,
          userId,
        ],
      );
    });
  } catch (e) {
    const provider = providerErrorMessage(e);
    const msg = e instanceof ParseError ? e.message : (provider ?? "Processing failed. Please try again.");
    if (!(e instanceof ParseError)) console.error("[ingest] failed", versionId, provider ?? e);
    await db
      .query(`UPDATE document_versions SET status='failed', error=$1 WHERE id=$2 AND user_id=$3`, [msg, versionId, userId])
      .catch(() => {});
  }
}

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
