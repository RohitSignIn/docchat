/**
 * Picks, for each citation, the sentence of the cited passage that best supports the answer sentences
 * that cite it, so the UI can highlight *where* in the passage the claim comes from. Purely lexical
 * (word and number overlap): it's a reading aid, not a proof of support.
 */
const STOP = new Set(
  "the a an and or of to in on for is are was were be by with as at from that this it its which their there than then also not no".split(" "),
);

function tokens(s: string): string[] {
  return (s.toLowerCase().match(/[\p{L}\p{N}$][\p{L}\p{N}.,%$-]*/gu) ?? [])
    .map((t) => t.replace(/[.,]+$/, ""))
    .map((t) => (/\d/.test(t) ? t.replace(/[$,]/g, "") : t)) // "$184,500" and "184500" are the same figure
    .filter((t) => t.length > 2 || /\d/.test(t))
    .filter((t) => !STOP.has(t));
}

/** Tables often state figures in thousands: a claim of 254000 is supported by a cell "254". */
function numberMatches(claim: Set<string>, t: string): boolean {
  if (claim.has(t)) return true;
  if (!/^\d+$/.test(t) || t.length < 2) return false;
  for (const c of claim) if (/^\d+$/.test(c) && c.startsWith(t) && /^0{3}$|^0{6}$/.test(c.slice(t.length))) return true;
  return false;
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
  // Models often cite once at the end of a run of sentences: uncited sentences belong to the next citation.
  let pending: string[] = [];
  for (const sentence of splitSentences(answer)) {
    const clean = sentence.replace(/\[\d+\]/g, "").replace(/\s+([.,;:!?])/g, "$1").trim();
    const cited = [...sentence.matchAll(/\[(\d+)\]/g)].map((m) => Number(m[1]));
    if (!cited.length) {
      pending.push(clean);
      continue;
    }
    for (const n of cited) out.set(n, [...(out.get(n) ?? []), ...pending, clean]);
    pending = [];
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
    for (const t of new Set(tokens(s))) {
      if (/\d/.test(t)) score += numberMatches(claimTokens, t) ? 3 : 0; // figures matter most
      else if (claimTokens.has(t)) score += 1;
    }
    if (!best || score > best.score) best = { s, score };
  }
  return best && best.score >= 3 ? best.s : null;
}
