import { OpenAI } from "openai";
import { config } from "./config.js";

export const openai = new OpenAI({ apiKey: config.OPENAI_API_KEY, maxRetries: 4, timeout: 60_000 });

export async function embed(texts: string[]): Promise<number[][]> {
  const out: number[][] = [];
  for (let i = 0; i < texts.length; i += 96) {
    const batch = texts.slice(i, i + 96).map((t) => t.slice(0, 8000));
    const res = await openai.embeddings.create({ model: config.OPENAI_EMBED_MODEL, input: batch });
    for (const d of res.data.sort((a, b) => a.index - b.index)) out.push(d.embedding);
  }
  return out;
}

export async function complete(system: string, user: string, opts: { maxTokens?: number } = {}): Promise<string> {
  const res = await openai.chat.completions.create({
    model: config.OPENAI_CHAT_MODEL,
    temperature: 0,
    max_completion_tokens: opts.maxTokens ?? 900,
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
  });
  return res.choices[0]?.message?.content?.trim() ?? "";
}

export async function completeJson<T>(system: string, user: string, maxTokens = 400): Promise<T | null> {
  const res = await openai.chat.completions.create({
    model: config.OPENAI_CHAT_MODEL,
    temperature: 0,
    max_completion_tokens: maxTokens,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
  });
  try {
    return JSON.parse(res.choices[0]?.message?.content ?? "") as T;
  } catch {
    return null;
  }
}

/** User-facing message for AI provider failures (never leaks keys or raw provider payloads). */
export function providerErrorMessage(err: unknown): string | null {
  if (!(err instanceof OpenAI.APIError) && !(err instanceof OpenAI.APIConnectionError)) return null;
  if (err instanceof OpenAI.APIError && (err.code === "insufficient_quota" || err.code === "credit_balance_exhausted" || err.type === "insufficient_quota"))
    return "The AI provider account is out of credits. Please contact the app owner.";
  if (err instanceof OpenAI.APIError && err.status === 429) return "The AI provider is rate-limiting us. Please try again in a minute.";
  return "The AI provider is unavailable right now. Please try again shortly.";
}
