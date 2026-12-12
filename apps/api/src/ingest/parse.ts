/**
 * Turns an uploaded file into a flat list of "lines" that remember their page and whether they are
 * part of a table. Tables are the hard part of PDFs: text extraction usually emits cells in reading
 * order with no structure, so "Revenue 2023 4.1 2024 5.3" loses which number belongs to which year.
 * We rebuild rows from glyph positions and keep cells separated with " | ".
 */
export type LineKind = "text" | "heading" | "table";
export interface Line {
  text: string;
  page: number | null; // 1-based; null for formats without pages (docx/txt)
  kind: LineKind;
  tableId?: number; // consecutive table rows share an id
}
export interface ParsedDoc {
  lines: Line[];
  /** Images worth reading (big enough, deduplicated later); their text is added by images.ts. */
  images: ImageRef[];
  pageCount: number | null;
  warnings: string[];
}

import { bigEnough, hashKey, imageSize, rawToJpeg, type ImageRef } from "./images.js";

export class ParseError extends Error {}

export const SUPPORTED = {
  "application/pdf": "pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "text/plain": "txt",
  "text/markdown": "md",
} as const;

export function detectType(buf: Buffer, filename: string): "pdf" | "docx" | "txt" | "md" | null {
  const ext = filename.toLowerCase().split(".").pop() ?? "";
  // Trust magic bytes over the extension/mime the browser sent.
  if (buf.subarray(0, 5).toString("latin1") === "%PDF-") return "pdf";
  if (buf[0] === 0x50 && buf[1] === 0x4b && ext === "docx") return "docx";
  if (ext === "txt" || ext === "md" || ext === "markdown" || ext === "csv") {
    // Reject binary masquerading as text.
    if (buf.subarray(0, 8000).includes(0)) return null;
    return ext === "txt" || ext === "csv" ? "txt" : "md";
  }
  return null;
}

export async function parseFile(buf: Buffer, type: "pdf" | "docx" | "txt" | "md"): Promise<ParsedDoc> {
  if (type === "pdf") return parsePdf(buf);
  if (type === "docx") return parseDocx(buf);
  return parseText(buf.toString("utf8"), type === "md");
}

// ---------------------------------------------------------------- PDF

interface Glyph {
  str: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

async function parsePdf(buf: Buffer): Promise<ParsedDoc> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  // pdf.js loads its worker with a runtime dynamic import that serverless bundlers can't trace.
  // Importing it statically here bundles it, and exposing it on globalThis makes pdf.js run it in-process.
  const g = globalThis as { pdfjsWorker?: unknown };
  g.pdfjsWorker ??= await import("pdfjs-dist/legacy/build/pdf.worker.mjs");
  let doc;
  try {
    doc = await pdfjs.getDocument({
      data: new Uint8Array(buf),
      useSystemFonts: false,
      enableXfa: false,
      disableFontFace: true,
      verbosity: 0,
    }).promise;
  } catch (e: any) {
    if (e?.name === "PasswordException") throw new ParseError("This PDF is password-protected.");
    console.error("[parse] pdf open failed:", e?.name, e?.message);
    throw new ParseError("Could not read this PDF (it may be corrupted).");
  }

  const lines: Line[] = [];
  const images: ImageRef[] = [];
  const warnings: string[] = [];
  let tableSeq = 0;
  let emptyPages = 0;

  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const pageImages = await pdfPageImages(page, pdfjs.OPS, p, images.length);
    const content = await page.getTextContent();
    const glyphs: Glyph[] = [];
    for (const it of content.items as any[]) {
      if (typeof it.str !== "string" || !it.str.trim()) continue;
      const [, , , d, e, f] = it.transform as number[];
      glyphs.push({ str: it.str, x: e!, y: f!, w: it.width ?? 0, h: Math.abs(it.height || d || 10) });
    }
    const pageWidth = (page.view[2] ?? 612) - (page.view[0] ?? 0);
    page.cleanup();
    if (glyphs.length === 0) {
      if (pageImages.length) images.push(...pageImages.map((im) => ({ ...im, at: lines.length })));
      else emptyPages++;
      continue;
    }
    const pageLines = readingOrder(groupIntoLines(glyphs), pageWidth);
    const medianH = median(glyphs.map((g) => g.h));

    let prevWasTable = false;
    for (const row of pageLines) {
      const { text, cells } = joinRow(row);
      if (!text) continue;
      const isTable = cells >= 3; // 3+ separated cells on one baseline => table row
      if (isTable) {
        if (!prevWasTable) tableSeq++;
        lines.push({ text: `| ${text} |`, page: p, kind: "table", tableId: tableSeq });
      } else {
        const rowH = Math.max(...row.map((g) => g.h));
        const heading = rowH > medianH * 1.25 && text.length < 120 && cells === 1 && !/[.:;,]$/.test(text);
        lines.push({ text, page: p, kind: heading ? "heading" : "text" });
      }
      prevWasTable = isTable;
    }
    // Images go after the page's text (their position on the page isn't tracked).
    images.push(...pageImages.map((im) => ({ ...im, at: lines.length })));
  }
  await doc.cleanup();
  await doc.loadingTask?.destroy?.();

  if (emptyPages === doc.numPages) {
    throw new ParseError("No text or readable images found in this PDF.");
  }
  if (emptyPages > 0) warnings.push(`${emptyPages} page(s) had no text or readable images.`);
  return { lines, images, pageCount: doc.numPages, warnings };
}

/** Max images collected per document before deduplication; the rest are never decoded. */
const MAX_COLLECT = 60;

/** Images drawn on a page, as JPEG. Icons and tiny images are skipped here. */
async function pdfPageImages(page: any, OPS: Record<string, number>, p: number, already: number): Promise<Omit<ImageRef, "at">[]> {
  if (already >= MAX_COLLECT) return [];
  let ops: { fnArray: number[]; argsArray: any[][] };
  try {
    ops = await page.getOperatorList();
  } catch {
    return [];
  }
  const out: Omit<ImageRef, "at">[] = [];
  const ids = new Set<string>();
  for (let i = 0; i < ops.fnArray.length && already + out.length < MAX_COLLECT; i++) {
    const fn = ops.fnArray[i];
    if (fn !== OPS.paintImageXObject && fn !== OPS.paintInlineImageXObject) continue;
    const arg = ops.argsArray[i]?.[0];
    let img: any = arg;
    if (typeof arg === "string") {
      if (ids.has(arg)) continue;
      ids.add(arg);
      img = await pdfObject(arg.startsWith("g_") ? page.commonObjs : page.objs, arg);
    }
    if (!img?.data || !bigEnough(img.width, img.height)) continue;
    const data = rawToJpeg(img);
    if (data) out.push({ page: p, mime: "image/jpeg", data, key: hashKey(data) });
  }
  return out;
}

/** pdf.js resolves image objects asynchronously; some never resolve (unsupported encodings). */
function pdfObject(store: any, id: string): Promise<any> {
  return new Promise((resolve) => {
    const t = setTimeout(() => resolve(null), 5000);
    try {
      store.get(id, (o: unknown) => {
        clearTimeout(t);
        resolve(o);
      });
    } catch {
      clearTimeout(t);
      resolve(null);
    }
  });
}

function groupIntoLines(glyphs: Glyph[]): Glyph[][] {
  // PDF y grows upward: sort top-to-bottom, then left-to-right.
  const sorted = [...glyphs].sort((a, b) => b.y - a.y || a.x - b.x);
  const rows: Glyph[][] = [];
  for (const g of sorted) {
    const row = rows[rows.length - 1];
    const tol = Math.max(2, g.h * 0.5);
    if (row && Math.abs(row[0]!.y - g.y) <= tol) row.push(g);
    else rows.push([g]);
  }
  for (const r of rows) r.sort((a, b) => a.x - b.x);
  return rows;
}

type G = { str: string; x: number; w: number; h: number };

function bigGap(prev: G, g: G) {
  const gap = g.x - (prev.x + prev.w);
  const charW = prev.w / Math.max(1, prev.str.length) || prev.h * 0.5;
  return gap > Math.max(charW * 2.5, prev.h * 1.2);
}

/**
 * Multi-column pages (reports, papers, IRS publications) put two unrelated lines on one baseline.
 * Find a vertical gutter shared by many rows; then, within runs of rows that can be split at that
 * gutter, emit the whole left column before the right column. Rows that cross the gutter (titles,
 * full-width tables) stay intact and act as band boundaries.
 */
export function readingOrder<T extends G>(rows: T[][], pageWidth: number): T[][] {
  const bins = new Map<number, number>();
  for (const r of rows) {
    for (let i = 1; i < r.length; i++) {
      if (!bigGap(r[i - 1]!, r[i]!)) continue;
      const mid = (r[i - 1]!.x + r[i - 1]!.w + r[i]!.x) / 2;
      if (mid < pageWidth * 0.3 || mid > pageWidth * 0.7) continue;
      const b = Math.round(mid / 12);
      bins.set(b, (bins.get(b) ?? 0) + 1);
    }
  }
  const [bestBin, count] = [...bins.entries()].sort((a, b) => b[1] - a[1])[0] ?? [0, 0];
  if (count < Math.max(6, rows.length * 0.2)) return rows;
  const split = bestBin * 12;

  const splittable = (r: T[]) => {
    if (r.some((g) => g.x < split - 8 && g.x + g.w > split + 8)) return false; // crosses the gutter
    const left = r.filter((g) => g.x + g.w <= split + 8);
    const right = r.filter((g) => g.x >= split - 8);
    // a 3+ cell table row inside one side is fine; a row with extra gaps spanning both sides is a table
    const gapsL = left.slice(1).filter((g, i) => bigGap(left[i]!, g)).length;
    const gapsR = right.slice(1).filter((g, i) => bigGap(right[i]!, g)).length;
    return !(left.length && right.length && gapsL + gapsR >= 2);
  };

  const out: T[][] = [];
  let bandL: T[][] = [];
  let bandR: T[][] = [];
  const flush = () => {
    out.push(...bandL, ...bandR);
    bandL = [];
    bandR = [];
  };
  for (const r of rows) {
    if (!splittable(r)) {
      flush();
      out.push(r);
      continue;
    }
    const left = r.filter((g) => g.x + g.w <= split + 8);
    const right = r.filter((g) => !left.includes(g));
    if (left.length) bandL.push(left);
    if (right.length) bandR.push(right);
  }
  flush();
  return out;
}

/** Joins glyphs on one baseline. Large horizontal gaps become cell separators. */
export function joinRow(row: { str: string; x: number; w: number; h: number }[]): { text: string; cells: number } {
  let out = "";
  let cells = 1;
  for (let i = 0; i < row.length; i++) {
    const g = row[i]!;
    if (i > 0) {
      const prev = row[i - 1]!;
      const gap = g.x - (prev.x + prev.w);
      const charW = prev.w / Math.max(1, prev.str.length) || prev.h * 0.5;
      if (bigGap(prev, g)) {
        out += " | ";
        cells++;
      } else if (gap > charW * 0.25 && !out.endsWith(" ") && !g.str.startsWith(" ")) {
        out += " ";
      }
    }
    out += g.str;
  }
  return { text: out.replace(/\s+/g, " ").trim(), cells };
}

function median(xs: number[]) {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)] ?? 10;
}

// ---------------------------------------------------------------- DOCX

async function parseDocx(buf: Buffer): Promise<ParsedDoc> {
  const mammoth = await import("mammoth");
  let html: string;
  // Pictures are swapped for numbered placeholders; their bytes are kept for images.ts.
  const pics: { mime: ImageRef["mime"]; data: Buffer }[] = [];
  const OK = new Set(["image/png", "image/jpeg", "image/gif", "image/webp"]);
  try {
    html = (
      await mammoth.convertToHtml(
        { buffer: buf },
        {
          convertImage: mammoth.images.imgElement(async (image: any) => {
            const type = String(image.contentType ?? "").toLowerCase().replace("image/jpg", "image/jpeg");
            if (!OK.has(type)) return { src: "" };
            const data = Buffer.from(await image.read());
            const size = imageSize(data);
            if (size && !bigEnough(size.width, size.height)) return { src: "" };
            pics.push({ mime: type as ImageRef["mime"], data });
            return { src: `docchat-image:${pics.length - 1}` };
          }),
        },
      )
    ).value;
  } catch {
    throw new ParseError("Could not read this Word document.");
  }
  const lines: Line[] = [];
  const images: ImageRef[] = [];
  const takeImages = (html: string) => {
    for (const m of html.matchAll(/docchat-image:(\d+)/g)) {
      const pic = pics[Number(m[1])];
      if (pic) images.push({ page: null, at: lines.length, mime: pic.mime, data: pic.data, key: hashKey(pic.data) });
    }
  };
  let tableSeq = 0;
  // mammoth emits simple, predictable HTML: <h1-6>, <p>, <ul>/<ol>/<li>, <table><tr><td>.
  const blockRe = /<table>([\s\S]*?)<\/table>|<(h[1-6]|p|li)>([\s\S]*?)<\/\2>/g;
  for (const m of html.matchAll(blockRe)) {
    if (m[1] !== undefined) {
      tableSeq++;
      for (const tr of m[1].matchAll(/<tr>([\s\S]*?)<\/tr>/g)) {
        const cells = [...tr[1]!.matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map((c) => htmlText(c[1]!));
        if (cells.some(Boolean)) lines.push({ text: `| ${cells.join(" | ")} |`, page: null, kind: "table", tableId: tableSeq });
      }
      takeImages(m[1]);
    } else {
      const text = htmlText(m[3]!);
      if (text) lines.push({ text: m[2] === "li" ? `- ${text}` : text, page: null, kind: m[2]!.startsWith("h") ? "heading" : "text" });
      takeImages(m[3]!);
    }
  }
  if (!lines.length && !images.length) throw new ParseError("This Word document has no text or readable images.");
  return { lines, images, pageCount: null, warnings: [] };
}

function htmlText(s: string) {
  return s
    .replace(/<br\s*\/?>/g, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

// ---------------------------------------------------------------- TXT / MD

function parseText(src: string, markdown: boolean): ParsedDoc {
  const lines: Line[] = [];
  let tableSeq = 0;
  let prevTable = false;
  for (const raw of src.replace(/\r\n?/g, "\n").split("\n")) {
    const text = raw.trim();
    if (!text) {
      prevTable = false;
      continue;
    }
    if (markdown && /^\|?\s*:?-{3,}/.test(text)) continue; // md table separator row
    const isTable = text.startsWith("|") && text.endsWith("|");
    if (isTable && !prevTable) tableSeq++;
    const heading = markdown && /^#{1,6}\s/.test(text);
    lines.push({
      text: heading ? text.replace(/^#+\s*/, "") : text,
      page: null,
      kind: isTable ? "table" : heading ? "heading" : "text",
      tableId: isTable ? tableSeq : undefined,
    });
    prevTable = isTable;
  }
  if (!lines.length) throw new ParseError("This file is empty.");
  return { lines, images: [], pageCount: null, warnings: [] };
}
