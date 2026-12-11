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
  suspicious: boolean;
}
export interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  citations: Citation[];
  grounded?: boolean | null;
  createdAt: string;
  pending?: boolean;
}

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
    headers: isForm ? init.headers : { "content-type": "application/json", ...init.headers },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error ?? `Request failed (${res.status})`);
  return data as T;
}
