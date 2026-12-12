# AI notes: how AI was used on this build

This is a running log kept during the build, not reconstructed afterwards.

## Setup
- **Tool:** Claude Code (desktop app, Claude Opus model) as the main pair-programmer. I gave it the full
  take-home brief, made the product and architecture calls, reviewed diffs, and tested against real documents.
- **Repo instructions:** [`CLAUDE.md`](CLAUDE.md). It encodes the six user needs as non-negotiable rules
  ("never return uncited model text", "every query filters by user_id from the JWT", "retrieval reads only
  `current_version_id`", …). Any later AI edit is checked against them, so a refactor can't quietly weaken
  the product guarantees.
- **Runtime prompts:** these are the prompts the app itself sends, all in `apps/api/src/rag/`:
  - `SYSTEM_PROMPT` in `prompt.ts`: answer only from sources, cite `[S#]`, reply `NOT_FOUND` otherwise, and treat sources as untrusted data.
  - `buildUserPrompt` in `prompt.ts`: wraps each passage in nonce-named tags with document, page and section attributes.
  - The follow-up rewriter in `answer.ts`: turns "what about Monday?" into a standalone query, using only previous *questions*.

## How I prompted the build (abridged)
1. The brief verbatim, plus: build the first version I'd actually ship, make each of the six user needs an
   explicit design decision I can defend in the README, and test against unseen documents.
2. Constraints given up front: TypeScript, Next.js + Tailwind, Express; no Docker on my machine; reviewers
   need a URL; OpenAI is the provider I have a key for. That led to PGlite locally and Postgres + pgvector in
   production behind one `db.query` interface.
3. "Test with a real multi-page PDF with tables." We used two editions (2025, 2026) of IRS Publication 15
   because the same document in two years is a natural versioning test.

## Timeline
- **11 Dec AM:** repo init, provider chosen, architecture decided, API built (auth, ingestion, retrieval, grounding).
- **11 Dec midday:** web UI built; unit tests for citation parsing, tag escaping, table-aware chunking.
- **11 Dec PM:** ran the real PDFs and found the multi-column bug (below); OpenAI account had no credits, so
  provider errors now show a clear message; end-to-end scenario passed; production build verified.
- **11 Dec evening:** deployed to Vercel (web + API projects) with Neon Postgres. Ran the e2e scenario against
  production, fixed the production-only bugs below, and reran it: all green.
- **11–12 Dec night:** product pass: streamed progress, named conversations, sentence highlights, closest
  passages, feedback, a document text viewer, a redesigned workspace, then auth (confirm password, forgot/reset by
  email, Google sign-in, session revocation), a custom domain, dark mode, phone layout, favicon and SEO.

## Where the AI was wrong (and how it was caught)

### 1. Multi-column PDFs turned into fake tables (caught by looking at real output, not tests) ← the main one
The assistant's first PDF parser grouped glyphs into rows by baseline and treated big horizontal gaps as
table-cell separators. Its unit tests passed, because they used a clean synthetic table.
When I ran the real 59-page IRS publication through it and **read the chunks**, two-column pages had been
glued across the gutter into rows like:

```
| ries, have a new hire registry. You're required to report any | Withholding |
```

Two unrelated sentences from different columns became one "table row". One of them was even picked as
a section heading because it contained a larger glyph. Retrieval would have mixed paragraphs, and
citations would have pointed at nonsense passages.
**Fix:** detect a vertical gutter shared by many rows on a page. Within each run of rows that can be split
at it, emit the left column and then the right. Rows that cross the gutter (titles, full-width tables)
stay intact. Headings now also require a single-cell row. After the fix, page 20 reads as clean prose and
the IRS tables keep their rows.
**Lesson:** for parsing, green unit tests on synthetic input proved nothing. Reading what the pipeline
produced on a real document is what caught it.

### 2. Wrong import path for PGlite's pgvector extension (caught by the typechecker)
The assistant wrote `import { vector } from "@electric-sql/pglite/vector"` from memory of older PGlite
versions. In the installed 0.6.x the extension ships as a separate package, `@electric-sql/pglite-pgvector`.
`tsc --noEmit` failed on the import. I checked the package's exports and the npm registry, installed the
right package and fixed the import. The same pass caught two pdf.js v6 API changes: the `isEvalSupported`
option and `PDFDocumentProxy.destroy()` no longer exist.
**Lesson:** for fast-moving libraries, the assistant's memory is a guess. Typecheck before running.

### 3. A deploy-time port clash (caught in review before it shipped)
The API read `PORT`. In the single-service deployment both Next.js and Express run in one container, and
the host sets `PORT` for the public server, so both would have tried to bind it. Renamed it to `API_PORT`
and bound it to `127.0.0.1` only, so the API is reachable solely through the Next.js proxy.

### 4. Production-only failures found by running the e2e script against the live deployment
Everything passed locally. The first run against Vercel and Neon failed in three ways that no local test
could have shown:
- **PDFs failed with "Could not read this PDF".** pdf.js loads its worker through a runtime dynamic import.
  Vercel's bundler can't trace that import, so the worker file wasn't in the function. Text files worked,
  which narrowed it down. Fix: import the worker statically and hand it to pdf.js via `globalThis.pdfjsWorker`.
- **An instance crashed on boot with `duplicate key … pg_extension`.** Parallel cold starts ran
  `CREATE EXTENSION IF NOT EXISTS` at the same moment, and `IF NOT EXISTS` doesn't protect against that race.
  Fix: a Postgres advisory lock around migrations.
- **The startup reaper the assistant wrote would have broken uploads.** It marked every "processing" job as
  failed on boot. That's correct for one long-lived server, but on serverless every cold start would
  have failed jobs running on *other* instances. I caught this while reviewing the port to Vercel. It now
  only reaps jobs older than 10 minutes.
- Also: Vercel compiles the TypeScript in CommonJS mode, so default imports of dual-format packages
  (`openai`, `helmet`) failed the build. Switched to named or unwrapped imports.

### 5. Smaller things
- My first cut showed every OpenAI failure as "Something went wrong". When the account ran out of credits,
  that was useless. Provider errors now map to clear 503 messages (out of credits, rate-limited,
  unavailable), and failed ingestions show the same reason.

### 6. From the product pass (12 Dec)
- **A crash that shipped.** The passage component's effect was written as
  `useEffect(() => ref.current?.scrollIntoView(...))`. The arrow returns `scrollIntoView`'s result, and React
  treats an effect's return value as its cleanup, so opening a cited passage threw "useEffect must not return
  anything". The typechecker and lint passed; I caught it by clicking through the deployed app. Fixed with a
  block body, and I now open every interactive piece in the browser before deploying.
- **Google sign-in failed with `google_state` after moving to the custom domain.** The OAuth `state` cookie
  was set on whichever address you clicked the button on, but Google always returns to `APP_URL`. Started from
  the old vercel.app address, the cookie was never sent back, so every sign-in looked forged. The assistant's
  first design assumed one address. Now `/auth/providers` returns `appUrl` and the button starts sign-in there.
- **Validation that nagged.** Its first sign-in form flagged empty fields as errors as soon as you tabbed past
  them. I pushed back as a UX problem: leaving a field empty isn't a mistake. "Required" now shows only on submit;
  a typed but malformed email is still flagged when you leave the field.
- **Dark mode bugs only visible on screen.** The mobile drawer used a semi-transparent background that looked
  fine on a light page and let the chat show through in dark mode. The share image failed at runtime because
  its renderer (Satori) needs a single text node per element. Both were caught by looking, not by tests.
- **A rule it held, correctly.** When adding "closest passages" to "not found" answers, it also linked those
  answers to the documents they quote, so deleting a document still deletes every chat message containing its
  text. That's the "delete means gone" rule in `CLAUDE.md` doing its job.

### 7. Reading images (13 Dec)
- **Checked against images it couldn't cheat on.** The test files carry their key facts only as pixels: a bar
  chart, a fully scanned receipt and an org chart inside a Word file. All three questions were answered and
  cited, and the logo on every page was skipped.
- **A wrong answer, caught on the live site.** Asked "Who leads customer support at Lumen?", the deployed app
  answered "Sara Thomas" (it's Kabir Das), with a citation. The first image prompt made the org chart come out as a
  flat list of lines, "name, title, name, title…", which lost which title belonged to which name; the answer model
  then paired them wrongly. The same question had passed locally, so one passing run proved little. Fix: the prompt
  now asks the vision model to decide the image type first, keep each box's text on one line, and write every
  connection as a sentence naming both ends. The question then passed twice locally and on the live site.
- **A false alarm.** A stray "¹.59" next to the chart title looked like a misread number. It was my test chart:
  the West bar's label was drawn on top of the title. The transcription was faithful.
- **Kept the tests runnable.** The first layout put the vision call in the same module as the pure image helpers,
  which the unit tests import without API keys. They were split: `images.ts` (decoding, sizing, lines) and
  `imageText.ts` (the model call).
