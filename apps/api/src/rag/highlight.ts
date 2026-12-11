/**
 * Picks, for each citation, the sentence of the cited passage that best supports the answer sentences
 * that cite it, so the UI can highlight *where* in the passage the claim comes from. Purely lexical
 * (word and number overlap): it's a reading aid, not a proof of support.
 */
const STOP = new Set(
  "the a an and or of to in on for is are was were be by with as at from that this it its which their there than then also not no".split(" "),
);

function tokens(s: string): string[] {
  return (s.toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}.,%$-]*/gu) ?? [])
    .map((t) => t.replace(/[.,]+$/, ""))
    .filter((t) => t.length > 2 || /\d/.test(t))
    .filter((t) => !STOP.has(t));
}

export function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+(?=[A-Z0-9"(])|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

/** Answer sentences grouped by the citation numbers they carry, e.g. "Rev grew [1][2]." -> {1:[..],2:[..]} */
export function claimsByCitation(answer: string): Map<number, string[]> {
  const out = new Map<number, string[]>();
  for (const sentence of splitSentences(answer)) {
    const clean = sentence.replace(/\[\d+\]/g, "").replace(/\s+([.,;:!?])/g, "$1").trim();
    for (const m of sentence.matchAll(/\[(\d+)\]/g)) {
      const n = Number(m[1]);
      out.set(n, [...(out.get(n) ?? []), clean]);
    }
  }
  return out;
}

export function bestSupportingSentence(passage: string, claims: string[]): string | null {
  const claimTokens = new Set(claims.flatMap(tokens));
  if (!claimTokens.size) return null;
  let best: { s: string; score: number } | null = null;
  for (const s of splitSentences(passage)) {
    if (s.length < 15) continue;
    let score = 0;
    for (const t of new Set(tokens(s))) if (claimTokens.has(t)) score += /\d/.test(t) ? 3 : 1; // figures matter most
    if (!best || score > best.score) best = { s, score };
  }
  return best && best.score >= 3 ? best.s : null;
}
