# AI notes — how AI was used on this build

Running log kept during the build (not written after the fact).

## Setup
- Tool: Claude Code (desktop app), model Claude Opus, driven by me with the brief pasted in.
- Repo instructions for the assistant: [`CLAUDE.md`](CLAUDE.md) — encodes the six user needs as
  non-negotiable rules so later edits can't quietly weaken them.
- Workflow: I set the architecture and constraints, the assistant wrote most code, I reviewed diffs,
  ran the app against real PDFs, and pushed back where it was wrong (log below).

## Key prompts (abridged)
1. The full take-home brief + "build the first version you'd actually ship; for each of the six user
   needs, make it an explicit design decision I can defend in the README".
2. "No Docker on my machine; reviewers need a deployed URL" → led to PGlite locally / Postgres+pgvector
   in production behind one `db.query` interface.
3. "Before writing retrieval, list every query that touches user data and show me the user_id filter."

## Timeline
- 11 Dec: repo init, provider chosen (OpenAI: chat + text-embedding-3-small), architecture decided.

## Where the AI was wrong (and how it was caught)
_Filled in as it happens during the build._

### 1. Wrong import path for PGlite's pgvector extension (caught by the typechecker)
The assistant wrote `import { vector } from "@electric-sql/pglite/vector"` from memory of older
PGlite versions. In the installed 0.6.x the extension ships as a separate package,
`@electric-sql/pglite-pgvector`. `tsc --noEmit` failed on the import; I checked the package's exports
and the npm registry, installed the right package and fixed the import. Same pass caught two pdf.js v6
API changes (`isEvalSupported` option and `PDFDocumentProxy.destroy()` no longer exist).
**Lesson:** for fast-moving libs, the assistant's memory is a guess — typecheck before running.
