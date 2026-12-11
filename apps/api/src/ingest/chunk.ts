import type { Line } from "./parse.js";

export interface Chunk {
  ordinal: number;
  content: string;
  heading: string | null;
  pageStart: number | null;
  pageEnd: number | null;
  suspicious: boolean;
}

const TARGET_CHARS = 1400; // ~350 tokens: small enough to cite precisely, big enough to hold a table section
const OVERLAP_LINES = 2;

/**
 * Packs lines into chunks without ever splitting a line (so table rows stay whole).
 * When a table continues into the next chunk, its header row is repeated so the numbers in the
 * continuation chunk still have column names. Each chunk remembers the nearest heading above it.
 */
export function chunkLines(lines: Line[]): Chunk[] {
  const chunks: Chunk[] = [];
  const tableHeaders = new Map<number, string>();
  let heading: string | null = null;
  let buf: Line[] = [];
  let size = 0;

  const flush = () => {
    if (!buf.some((l) => l.kind !== "heading")) return;
    const pages = buf.map((l) => l.page).filter((p): p is number => p != null);
    const content = buf.map((l) => l.text).join("\n");
    chunks.push({
      ordinal: chunks.length,
      content,
      heading: chunkHeading(buf, heading),
      pageStart: pages.length ? Math.min(...pages) : null,
      pageEnd: pages.length ? Math.max(...pages) : null,
      suspicious: looksLikeInstruction(content),
    });
  };

  for (const line of lines.flatMap(splitLongLine)) {
    if (line.kind === "table" && line.tableId != null && !tableHeaders.has(line.tableId)) {
      tableHeaders.set(line.tableId, line.text);
    }
    const len = line.text.length + 1;
    const newSection = line.kind === "heading" && size > TARGET_CHARS * 0.4;
    if (buf.length && (size + len > TARGET_CHARS || newSection)) {
      flush();
      // Overlap: carry the tail into the next chunk (text only; headings/tables handled below).
      const tail = newSection ? [] : buf.slice(-OVERLAP_LINES).filter((l) => l.kind === "text");
      const last = buf[buf.length - 1]!;
      buf = [...tail];
      if (line.kind === "table" && last.kind === "table" && last.tableId === line.tableId) {
        const header = tableHeaders.get(line.tableId!)!;
        if (header !== line.text) buf = [{ ...last, text: header }];
      }
      size = buf.reduce((s, l) => s + l.text.length + 1, 0);
    }
    if (line.kind === "heading") heading = line.text;
    buf.push(line);
    size += len;
  }
  flush();
  return chunks;
}

/** Plain-text paragraphs can be one giant "line"; split them on sentence boundaries. */
function splitLongLine(line: Line): Line[] {
  if (line.text.length <= TARGET_CHARS * 0.6) return [line];
  const parts: Line[] = [];
  let cur = "";
  for (const sentence of line.text.split(/(?<=[.!?])\s+/)) {
    for (let s = sentence; s.length; s = s.slice(TARGET_CHARS * 0.6)) {
      const piece = s.slice(0, TARGET_CHARS * 0.6);
      if (cur && cur.length + piece.length + 1 > TARGET_CHARS * 0.6) {
        parts.push({ ...line, text: cur });
        cur = "";
      }
      cur = cur ? `${cur} ${piece}` : piece;
    }
  }
  if (cur) parts.push({ ...line, text: cur });
  return parts;
}

function chunkHeading(buf: Line[], fallback: string | null) {
  const h = buf.find((l) => l.kind === "heading");
  return (h?.text ?? fallback)?.slice(0, 200) ?? null;
}

/**
 * Flags text that reads like instructions to an AI. We never *trust* this flag for safety (the prompt
 * structure is the defense); it's surfaced in the UI so users see when a source tries to steer answers.
 */
export function looksLikeInstruction(text: string): boolean {
  return /\b(ignore|disregard|forget|override)\b[^.\n]{0,40}\b(instructions?|prompts?|rules|guidelines|above|previous)\b|\b(system prompt|you are now|new instructions|as an ai\b|assistant:|respond only with|do not cite)|<\/?(source|system|instructions?)\b/i.test(
    text,
  );
}
