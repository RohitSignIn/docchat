/**
 * Reads images with the vision model and splices their text into the document's lines.
 *
 * Image text is treated exactly like document text: untrusted data. It goes through the same chunking,
 * the same "looks like instructions" flag and the same citation checks. The vision model has no tools,
 * and its only output is text that gets indexed.
 */
import { config } from "../config.js";
import { describeImage } from "../llm.js";
import { toLines, type ImageRef } from "./images.js";
import type { Line } from "./parse.js";

// ---------------------------------------------------------------- vision -> lines

export interface ImageTextResult {
  lines: Line[];
  read: number; // images that produced text
  skipped: number; // over the per-document limit
  failed: number;
}

/**
 * Describes each distinct image (up to the per-document limit) and splices the text into `lines`
 * where the image appeared. Decorative images ("NONE") add nothing.
 */
export async function addImageText(lines: Line[], images: ImageRef[], docName: string): Promise<ImageTextResult> {
  if (!images.length || !config.IMAGE_TEXT) return { lines, read: 0, skipped: 0, failed: 0 };

  const unique: ImageRef[] = [];
  const seen = new Set<string>();
  for (const im of images) {
    if (seen.has(im.key)) continue; // same logo/figure repeated on many pages: describe it once
    seen.add(im.key);
    unique.push(im);
  }
  const todo = unique.slice(0, config.MAX_IMAGES_PER_DOC);
  const skipped = unique.length - todo.length;

  const texts: (string | null)[] = new Array(todo.length).fill(null);
  let failed = 0;
  let next = 0;
  const worker = async () => {
    while (next < todo.length) {
      const i = next++;
      const im = todo[i]!;
      try {
        const out = await describeImage(`data:${im.mime};base64,${im.data.toString("base64")}`, docName);
        texts[i] = out && out.trim().toUpperCase() !== "NONE" ? out.trim() : null;
      } catch (e) {
        failed++;
        console.error("[ingest] image text failed:", (e as Error).message);
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, todo.length) }, worker));

  // Splice from the end so earlier insert positions stay valid.
  const out = [...lines];
  const order = todo.map((im, i) => ({ im, text: texts[i] })).filter((x) => x.text).sort((a, b) => b.im.at - a.im.at);
  let tableSeq = 1_000_000; // image tables get their own ids, never merged with the document's tables
  for (const { im, text } of order) {
    out.splice(im.at, 0, ...toLines(text!, im.page, () => ++tableSeq));
  }
  return { lines: out, read: order.length, skipped, failed };
}

