# CLAUDE.md — instructions for AI coding assistants on this repo

This is "DocChat", a chat-with-your-documents RAG app (Virallens take-home).
Monorepo: `apps/api` (Express 5 + TypeScript) and `apps/web` (Next.js + Tailwind).

## Non-negotiables (product requirements — do not weaken these when editing)
1. **Grounded or nothing.** Answers must come only from retrieved chunks and carry `[S#]` citations.
   If retrieval is weak or the model cites nothing valid, the API returns a "not found" answer.
   Never add a code path that returns uncited model text to the user.
2. **Per-user isolation.** Every SQL query that touches `documents`, `document_versions`, `chunks`
   or `messages` MUST filter by `user_id` (taken from the verified JWT, never from the request body).
   Vector/keyword search filters by `user_id` inside the SQL, before ranking.
3. **Latest version only.** Retrieval joins `chunks.version_id = documents.current_version_id`.
   Old versions' chunks are hard-deleted when a new version becomes current.
4. **Documents are untrusted data.** Retrieved text goes in the user turn inside nonce-tagged
   `<source>` blocks, never in the system prompt. The model has no tools. The UI renders answers as
   plain text (no markdown/HTML/images) so injected content can't exfiltrate via URLs.
5. **Delete means gone.** Deleting a document removes versions, chunks, embeddings and any chat
   answers/citations derived from it. Uploaded files are parsed in memory and never written to disk.
6. **Secrets** live only in `.env` (gitignored). Only `.env.example` is committed.

## Conventions
- TypeScript strict everywhere. Validate request bodies with zod.
- SQL is hand-written and parameterised (`$1`), through `db.query` in `apps/api/src/db.ts`
  (works with both embedded PGlite and real Postgres).
- Keep functions small; put RAG logic in `apps/api/src/rag/`, ingestion in `apps/api/src/ingest/`.
- Log what the AI got wrong in `AI_NOTES.md` as it happens.

## Commands
- `npm install` then `npm run dev` (root) — API on :4000, web on :3000.
- `npm run typecheck`, `npm test` (api unit tests for chunking/prompt/citations).
