"use client";

import { useEffect, useRef, useState } from "react";
import { api, type Citation, type Message } from "@/lib/api";

function pages(c: Citation) {
  if (c.pageStart == null) return null;
  return c.pageStart === c.pageEnd ? `p. ${c.pageStart}` : `pp. ${c.pageStart}–${c.pageEnd}`;
}

/**
 * Answers are rendered as plain text on purpose (no markdown/HTML): if a document smuggled in
 * an image/link, it can't turn into a request that leaks data. Only our own [n] markers become UI.
 */
function AnswerText({ text, onCite }: { text: string; onCite: (n: number) => void }) {
  const parts = text.split(/(\[\d+\])/g);
  return (
    <p className="whitespace-pre-wrap leading-relaxed">
      {parts.map((p, i) => {
        const m = /^\[(\d+)\]$/.exec(p);
        if (!m) return <span key={i}>{p}</span>;
        const n = Number(m[1]);
        return (
          <button
            key={i}
            onClick={() => onCite(n)}
            className="mx-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded bg-stone-200 px-1 align-text-top text-[11px] font-semibold text-stone-800 hover:bg-stone-900 hover:text-white"
          >
            {n}
          </button>
        );
      })}
    </p>
  );
}

function Sources({ citations, open, setOpen }: { citations: Citation[]; open: number | null; setOpen: (n: number | null) => void }) {
  return (
    <div className="mt-3 space-y-1.5 border-t border-stone-200 pt-3">
      <div className="text-xs font-medium uppercase tracking-wide text-stone-500">Sources</div>
      {citations.map((c) => (
        <div key={c.n} id={`cite-${c.n}`} className="rounded-lg border border-stone-200 bg-stone-50">
          <button className="flex w-full items-start gap-2 px-3 py-2 text-left text-sm" onClick={() => setOpen(open === c.n ? null : c.n)}>
            <span className="mt-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded bg-stone-900 px-1 text-[11px] font-semibold text-white">
              {c.n}
            </span>
            <span className="min-w-0 flex-1">
              <span className="font-medium">{c.documentName}</span>
              <span className="text-stone-500">
                {" "}
                · v{c.version}
                {pages(c) ? ` · ${pages(c)}` : ""}
                {c.heading ? ` · ${c.heading}` : ""}
              </span>
            </span>
            <span className="text-xs text-stone-400">{open === c.n ? "hide" : "show passage"}</span>
          </button>
          {c.suspicious && (
            <div className="mx-3 mb-2 rounded bg-amber-100 px-2 py-1 text-xs text-amber-900">
              This passage contains text that looks like instructions to an AI. It was treated as document content only, but double-check this source.
            </div>
          )}
          {open === c.n && (
            <pre className="mx-3 mb-3 max-h-72 overflow-auto whitespace-pre-wrap rounded bg-white p-3 font-mono text-xs leading-relaxed text-stone-700 ring-1 ring-stone-200">
              {c.snippet}
            </pre>
          )}
        </div>
      ))}
    </div>
  );
}

function AssistantMessage({ m }: { m: Message }) {
  const [open, setOpen] = useState<number | null>(null);
  if (m.pending) {
    return <div className="animate-pulse text-sm text-stone-500">Searching your documents…</div>;
  }
  if (!m.grounded) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
        <div className="font-medium">Not found in your documents</div>
        <div className="mt-1">{m.content}</div>
      </div>
    );
  }
  return (
    <div className="rounded-xl border border-stone-200 bg-white px-4 py-3 text-sm shadow-sm">
      <AnswerText
        text={m.content}
        onCite={(n) => {
          setOpen(n);
          setTimeout(() => document.getElementById(`cite-${n}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 0);
        }}
      />
      <Sources citations={m.citations} open={open} setOpen={setOpen} />
    </div>
  );
}

export function ChatPanel({
  messages,
  setMessages,
  hasDocs,
  selected,
}: {
  messages: Message[];
  setMessages: React.Dispatch<React.SetStateAction<Message[]>>;
  hasDocs: boolean;
  selected: Set<string>;
}) {
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function ask(e: React.FormEvent) {
    e.preventDefault();
    const q = question.trim();
    if (!q || busy) return;
    setBusy(true);
    setError(null);
    setQuestion("");
    const tmp: Message[] = [
      { id: "tmp-q", role: "user", content: q, citations: [], createdAt: "" },
      { id: "tmp-a", role: "assistant", content: "", citations: [], createdAt: "", pending: true },
    ];
    setMessages((ms) => [...ms, ...tmp]);
    try {
      const res = await api<{ question: Message; answer: Message }>("/chat/ask", {
        method: "POST",
        body: JSON.stringify({ question: q, documentIds: [...selected] }),
      });
      setMessages((ms) => [...ms.filter((m) => !m.id.startsWith("tmp-")), res.question, res.answer]);
    } catch (err) {
      setMessages((ms) => ms.filter((m) => !m.id.startsWith("tmp-")));
      setQuestion(q);
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function clear() {
    if (!window.confirm("Clear the whole chat history?")) return;
    await api("/chat/messages", { method: "DELETE" });
    setMessages([]);
  }

  return (
    <section className="flex h-full min-w-0 flex-col">
      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-3xl space-y-5 px-4 py-6">
          {messages.length === 0 && (
            <div className="mt-16 text-center text-stone-500">
              <h2 className="text-lg font-semibold text-stone-800">Ask your documents anything</h2>
              <p className="mt-2 text-sm">
                {hasDocs
                  ? "Every answer links to the passages it came from. If your documents don't say, I'll tell you instead of guessing."
                  : "Upload a document on the left to get started."}
              </p>
            </div>
          )}
          {messages.map((m) =>
            m.role === "user" ? (
              <div key={m.id} className="flex justify-end">
                <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl bg-stone-900 px-4 py-2 text-sm text-white">{m.content}</div>
              </div>
            ) : (
              <AssistantMessage key={m.id} m={m} />
            ),
          )}
          <div ref={bottom} />
        </div>
      </div>
      <form onSubmit={ask} className="border-t border-stone-200 bg-white p-4">
        <div className="mx-auto max-w-3xl">
          {error && <p className="mb-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
          <div className="flex gap-2">
            <textarea
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  e.currentTarget.form?.requestSubmit();
                }
              }}
              rows={1}
              maxLength={2000}
              placeholder={hasDocs ? "Ask a question about your documents…" : "Upload a document first"}
              disabled={!hasDocs}
              className="max-h-40 flex-1 resize-none rounded-xl border border-stone-300 px-3 py-2 text-sm outline-none focus:border-stone-900 disabled:bg-stone-100"
            />
            <button
              disabled={busy || !question.trim() || !hasDocs}
              className="rounded-xl bg-stone-900 px-4 text-sm font-medium text-white hover:bg-stone-700 disabled:opacity-40"
            >
              Ask
            </button>
          </div>
          {messages.length > 0 && (
            <button type="button" onClick={() => void clear()} className="mt-2 text-xs text-stone-500 underline hover:text-stone-800">
              Clear chat history
            </button>
          )}
        </div>
      </form>
    </section>
  );
}
