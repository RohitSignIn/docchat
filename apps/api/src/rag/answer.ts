import { config } from "../config.js";
import { complete } from "../llm.js";
import { retrieve, type Retrieved } from "./retrieve.js";
import { buildUserPrompt, parseAnswer, SYSTEM_PROMPT } from "./prompt.js";

export interface Citation {
  n: number;
  documentId: string;
  documentName: string;
  version: number;
  pageStart: number | null;
  pageEnd: number | null;
  heading: string | null;
  snippet: string;
  suspicious: boolean;
}
export interface Answer {
  found: boolean;
  text: string;
  citations: Citation[];
  reason?: "no_documents" | "weak_retrieval" | "model_not_found" | "no_valid_citations";
}

export const NOT_FOUND_TEXT =
  "I couldn't find this in your documents. Try rephrasing, or check that the right document is uploaded and finished processing.";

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

export async function answerQuestion(
  userId: string,
  question: string,
  previousQuestions: string[],
  documentIds: string[] | null,
): Promise<Answer & { usedChunks: Retrieved[] }> {
  const query = await standaloneQuestion(question, previousQuestions);
  const { chunks, bestSimilarity } = await retrieve(userId, query, documentIds);

  if (!chunks.length) return { found: false, text: NOT_FOUND_TEXT, citations: [], reason: "no_documents", usedChunks: [] };
  // Gate 1: retrieval confidence. If nothing is even close, don't give the model a chance to improvise.
  if (bestSimilarity < config.MIN_SIMILARITY) {
    return { found: false, text: NOT_FOUND_TEXT, citations: [], reason: "weak_retrieval", usedChunks: [] };
  }

  const { prompt } = buildUserPrompt(query === question ? question : `${question}\n(Interpreted as: ${query})`, chunks);
  const raw = await complete(SYSTEM_PROMPT, prompt);
  // Gate 2: the model must either say NOT_FOUND or cite real sources.
  const parsed = parseAnswer(raw, chunks.length);
  if (!parsed.found) {
    const reason = /NOT_FOUND/.test(raw) ? "model_not_found" : "no_valid_citations";
    return { found: false, text: NOT_FOUND_TEXT, citations: [], reason, usedChunks: [] };
  }

  const used = parsed.used.map((i) => chunks[i]!);
  return {
    found: true,
    text: parsed.text,
    citations: used.map((c, i) => ({
      n: i + 1,
      documentId: c.documentId,
      documentName: c.documentName,
      version: c.version,
      pageStart: c.pageStart,
      pageEnd: c.pageEnd,
      heading: c.heading,
      snippet: c.content.slice(0, 1500),
      suspicious: c.suspicious,
    })),
    usedChunks: used,
  };
}
