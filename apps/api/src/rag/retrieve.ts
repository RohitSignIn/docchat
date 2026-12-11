import { db, toVector } from "../db.js";
import { embed } from "../llm.js";

export interface Retrieved {
  chunkId: string;
  documentId: string;
  documentName: string;
  version: number;
  pageStart: number | null;
  pageEnd: number | null;
  heading: string | null;
  content: string;
  suspicious: boolean;
  similarity: number;
}

/*
 * Both queries enforce the two invariants in SQL, before any ranking:
 *   c.user_id = <verified user>                 -> privacy
 *   c.version_id = documents.current_version_id -> only the latest version is retrievable
 * We do an exact vector scan over the user's own chunks (no ANN index): with a global HNSW index the
 * user filter is applied *after* the approximate search and can silently drop a user's best matches.
 */
const BASE = `
  FROM chunks c
  JOIN documents d ON d.id = c.document_id AND d.user_id = $1 AND d.current_version_id = c.version_id
  JOIN document_versions v ON v.id = c.version_id AND v.user_id = $1
  WHERE c.user_id = $1 AND ($3::uuid[] IS NULL OR c.document_id = ANY($3::uuid[]))`;
const COLS = `c.id::text AS "chunkId", c.document_id AS "documentId", d.name AS "documentName", v.version,
  c.page_start AS "pageStart", c.page_end AS "pageEnd", c.heading, c.content, c.suspicious`;

export async function retrieve(userId: string, query: string, documentIds: string[] | null, k = 8) {
  const [qvec] = await embed([query]);
  const vec = toVector(qvec!);

  const vector = await db.query<Retrieved>(
    `SELECT ${COLS}, 1 - (c.embedding <=> $2::vector) AS similarity ${BASE}
     ORDER BY c.embedding <=> $2::vector LIMIT 24`,
    [userId, vec, documentIds],
  );

  // Keyword leg catches exact terms embeddings are bad at: codes, names, numbers, acronyms.
  const terms = [...new Set(query.toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}._-]*/gu) ?? [])].filter((t) => t.length > 1).slice(0, 24);
  let keyword: { rows: Retrieved[] } = { rows: [] };
  if (terms.length) {
    const tsq = terms.map((t) => `'${t.replace(/'/g, "")}'`).join(" | ");
    keyword = await db.query<Retrieved>(
      `SELECT ${COLS}, 1 - (c.embedding <=> $2::vector) AS similarity ${BASE}
         AND c.tsv @@ to_tsquery('english', $4)
       ORDER BY ts_rank_cd(c.tsv, to_tsquery('english', $4)) DESC LIMIT 24`,
      [userId, vec, documentIds, tsq],
    );
  }

  // Reciprocal-rank fusion.
  const score = new Map<string, number>();
  const byId = new Map<string, Retrieved>();
  for (const list of [vector.rows, keyword.rows]) {
    list.forEach((r, i) => {
      byId.set(r.chunkId, { ...r, similarity: Number(r.similarity), version: Number(r.version) });
      score.set(r.chunkId, (score.get(r.chunkId) ?? 0) + 1 / (60 + i));
    });
  }
  const fused = [...byId.values()].sort((a, b) => score.get(b.chunkId)! - score.get(a.chunkId)!);
  const best = Math.max(0, ...vector.rows.map((r) => Number(r.similarity)));
  // Drop fused results that are far less similar than the best one: they are noise that invites guessing.
  const kept = fused.filter((r) => r.similarity >= best - 0.2).slice(0, k);
  return { chunks: kept, bestSimilarity: best };
}
