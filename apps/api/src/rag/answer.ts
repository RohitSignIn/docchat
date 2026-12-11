import { config } from "../config.js";
import { complete } from "../llm.js";
import { retrieve, type Retrieved } from "./retrieve.js";
import { buildUserPrompt, parseAnswer, SYSTEM_PROMPT } from "./prompt.js";
import { bestSupportingSentence, claimsByCitation } from "./highlight.js";

export interface Citation {
  n: number;
  documentId: string;
  documentName: string;
  version: number;
  pageStart: number | null;
  pageEnd: number | null;
  heading: string | null;
  snippet: string;
  /** sentence within snippet that best matches the claims citing it (UI highlights it) */
  highlight: string | null;
  suspicious: boolean;
}
export interface Answer {
  found: boolean;
  text: string;
  citations: Citation[];
  /** for "not found" answers: nearby passages, clearly labelled as NOT an answer */
  closest: Citation[];
  reason?: "no_documents" | "weak_retrieval" | "model_not_found" | "no_valid_citations";
}

export type Stage =
  | { stage: "searching" }
  | { stage: "reading"; passages: number; documents: number }
  | { stage: "checking" };

export const NOT_FOUND_TEXT =
  "I couldn't find this in your documents. Try rephrasing, or check that the right document is uploaded and finished processing.";

/** Below this, "closest" passages are just noise (e.g. a question about a different topic entirely). */
const CLOSEST_FLOOR = 0.18;

/**
 * Follow-ups like "and in 2024?" need context to retrieve well. We rewrite them into a standalone
 * question using ONLY the user's own previous questions (never previous answers, which contain
 * document text and could carry injected instructions forward).
 */
async function standaloneQuestion(question: string, previousQuestions: string[]): Promise<string> {
  if (!previousQuestions.length || question.length > 300) return question;
  const out = await complete(
    "Rewrite the user's latest question into a standalone search query, resolving references to earlier questions. Output only the rewritten question. If it is already standalone, output it unchanged.",
    `Earlier questions:\n${previousQuestions.slice(-3).map((q) => `- ${q}`).join("\n")}\n\nLatest question: ${question}`,
    { maxTokens: 120 },
  ).catch(() => question);
  return out && out.length < 600 ? out : question;
}

function toCitation(c: Retrieved, n: number, highlight: string | null = null): Citation {
  return {
    n,
    documentId: c.documentId,
    documentName: c.documentName,
    version: c.version,
    pageStart: c.pageStart,
    pageEnd: c.pageEnd,
    heading: c.heading,
    snippet: c.content.slice(0, 1500),
    highlight,
    suspicious: c.suspicious,
  };
}

export async function answerQuestion(
  userId: string,
  question: string,
  previousQuestions: string[],
  documentIds: string[] | null,
  onStage: (s: Stage) => void = () => {},
): Promise<Answer> {
  onStage({ stage: "searching" });
  const query = await standaloneQuestion(question, previousQuestions);
  const { chunks, bestSimilarity } = await retrieve(userId, query, documentIds);

  const notFound = (reason: Answer["reason"]): Answer => ({
    found: false,
    text: NOT_FOUND_TEXT,
    citations: [],
    closest: bestSimilarity >= CLOSEST_FLOOR ? chunks.slice(0, 3).map((c, i) => toCitation(c, i + 1)) : [],
    reason,
  });

  if (!chunks.length) return { ...notFound("no_documents"), closest: [] };
  // Gate 1: retrieval confidence. If nothing is even close, don't give the model a chance to improvise.
  if (bestSimilarity < config.MIN_SIMILARITY) return notFound("weak_retrieval");

  onStage({ stage: "reading", passages: chunks.length, documents: new Set(chunks.map((c) => c.documentId)).size });
  const { prompt } = buildUserPrompt(query === question ? question : `${question}\n(Interpreted as: ${query})`, chunks);
  const raw = await complete(SYSTEM_PROMPT, prompt);

  // Gate 2: the model must either say NOT_FOUND or cite real sources.
  onStage({ stage: "checking" });
  const parsed = parseAnswer(raw, chunks.length);
  if (!parsed.found) return notFound(/NOT_FOUND/.test(raw) ? "model_not_found" : "no_valid_citations");

  const claims = claimsByCitation(parsed.text);
  return {
    found: true,
    text: parsed.text,
    citations: parsed.used.map((idx, i) => {
      const c = chunks[idx]!;
      return toCitation(c, i + 1, bestSupportingSentence(c.content.slice(0, 1500), claims.get(i + 1) ?? []));
    }),
    closest: [],
  };
}
