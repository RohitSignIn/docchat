/**
 * Images inside documents: charts, scanned pages, screenshots, diagrams. Their content is turned into
 * text with a vision model and indexed like any other passage, at the place the image appeared.
 *
 * This file holds the pure parts (decoding, sizing, turning image text into lines); imageText.ts calls
 * the vision model.
 */
import { createHash } from "node:crypto";
import jpeg from "jpeg-js";
import type { Line } from "./parse.js";

export interface ImageRef {
  page: number | null;
  /** Insert the image's text before lines[at] (i.e. after the text that preceded the image). */
  at: number;
  mime: "image/jpeg" | "image/png" | "image/gif" | "image/webp";
  data: Buffer;
  key: string; // content hash, to describe a repeated image only once
}

/** Below this an image is almost always an icon, bullet, rule or logo. */
const MIN_SIDE = 120;
const MIN_AREA = 120 * 220;
/** Longest side sent to the vision model; larger images are scaled down (text stays readable). */
const MAX_SIDE = 1600;

export function bigEnough(width: number, height: number) {
  return Math.min(width, height) >= MIN_SIDE && width * height >= MIN_AREA;
}

export function hashKey(buf: Uint8Array | Buffer) {
  return createHash("sha1").update(buf).digest("hex");
}

// ---------------------------------------------------------------- raw pixels (pdf.js) -> JPEG

/** pdf.js ImageKind: 1 = 1-bit grayscale (packed), 2 = RGB, 3 = RGBA. */
export function rawToJpeg(img: { width: number; height: number; kind: number; data: Uint8Array | Uint8ClampedArray }): Buffer | null {
  const { width: w, height: h, kind, data } = img;
  if (!w || !h || !data) return null;
  const rgba = new Uint8Array(w * h * 4);
  if (kind === 2 || kind === 3) {
    const step = kind === 2 ? 3 : 4;
    if (data.length < w * h * step) return null;
    for (let i = 0, j = 0; i < w * h; i++, j += step) {
      rgba[i * 4] = data[j]!;
      rgba[i * 4 + 1] = data[j + 1]!;
      rgba[i * 4 + 2] = data[j + 2]!;
      rgba[i * 4 + 3] = 255;
    }
  } else if (kind === 1) {
    const rowBytes = (w + 7) >> 3;
    if (data.length < rowBytes * h) return null;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const v = (data[y * rowBytes + (x >> 3)]! >> (7 - (x & 7))) & 1 ? 255 : 0;
        const o = (y * w + x) * 4;
        rgba[o] = rgba[o + 1] = rgba[o + 2] = v;
        rgba[o + 3] = 255;
      }
    }
  } else return null;

  const scaled = downscale(rgba, w, h);
  return Buffer.from(jpeg.encode({ data: scaled.data, width: scaled.w, height: scaled.h }, 85).data);
}

/** Box-filter downscale so the longest side is at most MAX_SIDE. */
function downscale(src: Uint8Array, w: number, h: number) {
  const f = Math.max(w, h) / MAX_SIDE;
  if (f <= 1) return { data: src, w, h };
  const nw = Math.max(1, Math.round(w / f));
  const nh = Math.max(1, Math.round(h / f));
  const out = new Uint8Array(nw * nh * 4);
  for (let y = 0; y < nh; y++) {
    const y0 = Math.floor(y * f);
    const y1 = Math.min(h, Math.max(y0 + 1, Math.floor((y + 1) * f)));
    for (let x = 0; x < nw; x++) {
      const x0 = Math.floor(x * f);
      const x1 = Math.min(w, Math.max(x0 + 1, Math.floor((x + 1) * f)));
      let r = 0, g = 0, b = 0, n = 0;
      for (let yy = y0; yy < y1; yy++) {
        for (let xx = x0; xx < x1; xx++) {
          const o = (yy * w + xx) * 4;
          r += src[o]!;
          g += src[o + 1]!;
          b += src[o + 2]!;
          n++;
        }
      }
      const o = (y * nw + x) * 4;
      out[o] = r / n;
      out[o + 1] = g / n;
      out[o + 2] = b / n;
      out[o + 3] = 255;
    }
  }
  return { data: out, w: nw, h: nh };
}

/** Width/height from a PNG or JPEG header, without decoding. Null if unknown. */
export function imageSize(buf: Buffer): { width: number; height: number } | null {
  if (buf.length > 24 && buf.readUInt32BE(0) === 0x89504e47) return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) return null;
      const marker = buf[i + 1]!;
      const len = buf.readUInt16BE(i + 2);
      // SOF0..SOF15 except DHT(C4), JPG(C8), DAC(CC)
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
      }
      i += 2 + len;
    }
  }
  return null;
}

/** Image text -> Lines. Markdown-style rows become table lines so the chunker keeps them together. */
export function toLines(text: string, page: number | null, newTableId: () => number): Line[] {
  const res: Line[] = [];
  let tableId: number | null = null;
  const rows = text.replace(/\r\n?/g, "\n").split("\n").map((s) => s.trim()).filter(Boolean);
  rows.forEach((row, i) => {
    if (/^\|?\s*:?-{3,}/.test(row) && row.includes("-")) return; // markdown separator row
    const isTable = row.startsWith("|") && row.endsWith("|");
    if (isTable) {
      tableId ??= newTableId();
      res.push({ text: row, page, kind: "table", tableId });
    } else {
      tableId = null;
      res.push({ text: i === 0 ? `[Image] ${row}` : row, page, kind: "text" });
    }
  });
  if (res.length && !res[0]!.text.startsWith("[Image]")) res.unshift({ text: "[Image]", page, kind: "text" });
  return res;
}
