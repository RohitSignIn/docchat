export interface Version {
  id: string;
  documentId: string;
  version: number;
  status: "processing" | "ready" | "failed" | "superseded";
  error: string | null;
  warnings: string | null;
  pageCount: number | null;
  chunkCount: number | null;
  sizeBytes: number;
  summary: string | null;
  suggestedQuestions: string[] | null;
  createdAt: string;
}
export interface Doc {
  id: string;
  name: string;
  currentVersionId: string | null;
  updatedAt: string;
  current: Version | null;
  latest: Version | null;
  versions: Version[];
}
export interface Citation {
  n: number;
  documentId: string;
  documentName: string;
  version: number;
  pageStart: number | null;
  pageEnd: number | null;
  heading: string | null;
  snippet: string;
  highlight?: string | null;
  suspicious: boolean;
}
export interface Message {
  id: string;
  conversationId?: string;
  role: "user" | "assistant";
  content: string;
  citations: Citation[];
  closest?: Citation[];
  grounded?: boolean | null;
  feedback?: 1 | -1 | null;
  createdAt: string;
  pending?: boolean;
}
export interface Conversation {
  id: string;
  title: string;
  updatedAt: string;
  messageCount: number;
}
export type Stage =
  | { stage: "searching" }
  | { stage: "reading"; passages: number; documents: number }
  | { stage: "checking" };

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const isForm = init.body instanceof FormData;
  const res = await fetch(`/api${path}`, {
    ...init,
    credentials: "same-origin",
    headers: isForm
      ? init.headers
      : { "content-type": "application/json", ...init.headers },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok)
    throw new ApiError(
      res.status,
      data.error ?? `Request failed (${res.status})`,
    );
  return data as T;
}

export interface AskResult {
  conversation: Conversation;
  question: Message;
  answer: Message;
}

/** Asks a question and reports progress stages as they arrive (server-sent events over fetch). */
export async function ask(
  body: { question: string; documentIds: string[]; conversationId?: string },
  onStage: (s: Stage) => void,
  signal?: AbortSignal,
): Promise<AskResult> {
  const res = await fetch("/api/chat/ask", {
    signal,
    method: "POST",
    credentials: "same-origin",
    headers: {
      "content-type": "application/json",
      accept: "text/event-stream",
    },
    body: JSON.stringify(body),
  });
  if (
    !res.ok ||
    !res.headers.get("content-type")?.includes("text/event-stream") ||
    !res.body
  ) {
    const data = await res.json().catch(() => ({}));
    throw new ApiError(
      res.status,
      data.error ?? `Request failed (${res.status})`,
    );
  }
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buf = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += value;
    let i;
    while ((i = buf.indexOf("\n\n")) >= 0) {
      const raw = buf.slice(0, i);
      buf = buf.slice(i + 2);
      const event = /^event: (.*)$/m.exec(raw)?.[1];
      const data = /^data: (.*)$/m.exec(raw)?.[1];
      if (!event || !data) continue;
      const parsed = JSON.parse(data);
      if (event === "stage") onStage(parsed as Stage);
      else if (event === "done") return parsed as AskResult;
      else if (event === "error")
        throw new ApiError(500, parsed.error ?? "Something went wrong");
    }
  }
  throw new ApiError(
    500,
    "The connection closed before the answer arrived. Please try again.",
  );
}
