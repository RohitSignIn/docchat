"use client";

import { useEffect, useRef, useState } from "react";
import { api, ask, type AskResult, type Citation, type Doc, type Message, type Stage } from "@/lib/api";

function pages(c: Citation) {
  if (c.pageStart == null) return null;
  return c.pageStart === c.pageEnd ? `p. ${c.pageStart}` : `pp. ${c.pageStart}–${c.pageEnd}`;
}

function stageText(s: Stage | null) {
  if (!s || s.stage === "searching") return "Searching your documents…";
  if (s.stage === "reading") return `Reading ${s.passages} passage${s.passages === 1 ? "" : "s"} from ${s.documents} document${s.documents === 1 ? "" : "s"}…`;
  return "Checking every claim has a source…";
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
            title={`Show source ${n}`}
            className="mx-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded bg-stone-200 px-1 align-text-top text-[11px] font-semibold text-stone-800 hover:bg-stone-900 hover:text-white"
          >
            {n}
          </button>
        );
      })}
    </p>
  );
}

/** The passage, with the sentence that best supports the answer highlighted. */
function Passage({ c }: { c: Citation }) {
  const at = c.highlight ? c.snippet.indexOf(c.highlight) : -1;
  const ref = useRef<HTMLElement>(null);
  useEffect(() => ref.current?.scrollIntoView({ block: "nearest" }), []);
  return (
    <pre className="mx-3 mb-3 max-h-72 overflow-auto whitespace-pre-wrap rounded bg-white p-3 font-mono text-xs leading-relaxed text-stone-700 ring-1 ring-stone-200">
      {at < 0 ? (
        c.snippet
      ) : (
        <>
          {c.snippet.slice(0, at)}
          <mark ref={ref} className="rounded bg-yellow-200 px-0.5 text-stone-900">
            {c.highlight}
          </mark>
          {c.snippet.slice(at + c.highlight!.length)}
        </>
      )}
    </pre>
  );
}

function SourceCard({ c, open, toggle, idPrefix }: { c: Citation; open: boolean; toggle: () => void; idPrefix: string }) {
  return (
    <div id={`${idPrefix}-${c.n}`} className="rounded-lg border border-stone-200 bg-stone-50">
      <button className="flex w-full items-start gap-2 px-3 py-2 text-left text-sm" onClick={toggle}>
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
          {!open && c.highlight && <span className="mt-0.5 line-clamp-1 block text-xs text-stone-500">“{c.highlight}”</span>}
        </span>
        <span className="shrink-0 text-xs text-stone-400">{open ? "hide" : "show passage"}</span>
      </button>
      {c.suspicious && (
        <div className="mx-3 mb-2 rounded bg-amber-100 px-2 py-1 text-xs text-amber-900">
          This passage contains text that looks like instructions to an AI. It was treated as document content only, but double-check this source.
        </div>
      )}
      {open && <Passage c={c} />}
    </div>
  );
}

function Feedback({ m }: { m: Message }) {
  const [rating, setRating] = useState<1 | -1 | null>(m.feedback ?? null);
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState("");
  const [thanks, setThanks] = useState(false);

  async function send(r: 1 | -1 | 0, why?: string) {
    setRating(r === 0 ? null : r);
    await api(`/chat/messages/${m.id}/feedback`, { method: "POST", body: JSON.stringify({ rating: r, reason: why }) }).catch(() => {});
  }
  return (
    <span className="inline-flex items-center gap-1">
      <button
        title="Helpful"
        onClick={() => void send(rating === 1 ? 0 : 1).then(() => setThanks(rating !== 1))}
        className={`rounded px-1.5 py-0.5 hover:bg-stone-100 ${rating === 1 ? "bg-green-100 text-green-800" : ""}`}
      >
        👍
      </button>
      <button
        title="Not helpful"
        onClick={() => {
          if (rating === -1) void send(0);
          else {
            void send(-1);
            setAsking(true);
          }
        }}
        className={`rounded px-1.5 py-0.5 hover:bg-stone-100 ${rating === -1 ? "bg-red-100 text-red-800" : ""}`}
      >
        👎
      </button>
      {asking && (
        <form
          className="ml-1 inline-flex items-center gap-1"
          onSubmit={(e) => {
            e.preventDefault();
            void send(-1, reason).then(() => {
              setAsking(false);
              setThanks(true);
            });
          }}
        >
          <input
            autoFocus
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={500}
            placeholder="What was wrong? (optional)"
            className="w-52 rounded border border-stone-300 px-2 py-0.5 text-xs outline-none focus:border-stone-900"
          />
          <button className="rounded bg-stone-900 px-2 py-0.5 text-xs text-white">Send</button>
        </form>
      )}
      {thanks && !asking && <span className="text-stone-400">Thanks for the feedback</span>}
    </span>
  );
}

function CopyButton({ m }: { m: Message }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    const sources = m.citations
      .map((c) => `[${c.n}] ${c.documentName} (v${c.version}${pages(c) ? `, ${pages(c)}` : ""})`)
      .join("\n");
    await navigator.clipboard.writeText(`${m.content}\n\nSources:\n${sources}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }
  return (
    <button onClick={() => void copy()} className="rounded px-1.5 py-0.5 hover:bg-stone-100">
      {copied ? "Copied ✓" : "Copy"}
    </button>
  );
}

function AssistantMessage({ m, stage }: { m: Message; stage: Stage | null }) {
  const [open, setOpen] = useState<number | null>(null);
  const [openClosest, setOpenClosest] = useState<number | null>(null);
  if (m.pending) {
    return (
      <div className="flex items-center gap-2 text-sm text-stone-500">
        <span className="h-2 w-2 animate-ping rounded-full bg-stone-400" />
        {stageText(stage)}
      </div>
    );
  }
  if (!m.grounded) {
    const closest = m.closest ?? [];
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
        <div className="font-medium">Not found in your documents</div>
        <div className="mt-1">{m.content}</div>
        {closest.length > 0 && (
          <div className="mt-3 space-y-1.5 border-t border-amber-200 pt-3 text-stone-900">
            <div className="text-xs font-medium uppercase tracking-wide text-amber-800">
              Closest passages I found (they don&apos;t answer the question)
            </div>
            {closest.map((c) => (
              <SourceCard key={c.n} c={c} idPrefix={`close-${m.id}`} open={openClosest === c.n} toggle={() => setOpenClosest(openClosest === c.n ? null : c.n)} />
            ))}
          </div>
        )}
      </div>
    );
  }
  return (
    <div className="rounded-xl border border-stone-200 bg-white px-4 py-3 text-sm shadow-sm">
      <AnswerText
        text={m.content}
        onCite={(n) => {
          setOpen(n);
          setTimeout(() => document.getElementById(`cite-${m.id}-${n}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 0);
        }}
      />
      <div className="mt-3 space-y-1.5 border-t border-stone-200 pt-3">
        <div className="text-xs font-medium uppercase tracking-wide text-stone-500">Sources</div>
        {m.citations.map((c) => (
          <SourceCard key={c.n} c={c} idPrefix={`cite-${m.id}`} open={open === c.n} toggle={() => setOpen(open === c.n ? null : c.n)} />
        ))}
      </div>
      <div className="mt-2 flex items-center gap-1 text-xs text-stone-500">
        <CopyButton m={m} />
        <Feedback m={m} />
      </div>
    </div>
  );
}

function StarterPanel({ docs, onAsk }: { docs: Doc[]; onAsk: (q: string) => void }) {
  const ready = docs.filter((d) => d.current);
  if (!ready.length) return <p className="mt-2 text-sm">Upload a document on the left to get started.</p>;
  return (
    <div className="mx-auto mt-6 max-w-2xl space-y-3 text-left">
      {ready.slice(0, 4).map((d) => (
        <div key={d.id} className="rounded-xl border border-stone-200 bg-white p-4">
          <div className="text-sm font-medium text-stone-900">{d.name}</div>
          {d.current?.summary ? (
            <p className="mt-1 text-sm text-stone-600">
              {d.current.summary} <span className="text-xs text-stone-400">(AI summary)</span>
            </p>
          ) : (
            <p className="mt-1 text-sm text-stone-500">
              Ready to search
              {d.current?.pageCount ? ` · ${d.current.pageCount} pages` : ""}. Ask anything about it below.
            </p>
          )}
          {!!d.current?.suggestedQuestions?.length && (
            <div className="mt-3 flex flex-wrap gap-2">
              {d.current.suggestedQuestions.map((q) => (
                <button
                  key={q}
                  onClick={() => onAsk(q)}
                  className="rounded-full border border-stone-300 bg-stone-50 px-3 py-1 text-left text-xs text-stone-700 hover:border-stone-900 hover:bg-white"
                >
                  {q}
                </button>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

export function ChatPanel({
  conversationId,
  messages,
  setMessages,
  docs,
  selected,
  onAsked,
}: {
  conversationId: string | null;
  messages: Message[];
  setMessages: React.Dispatch<React.SetStateAction<Message[]>>;
  docs: Doc[];
  selected: Set<string>;
  onAsked: (r: AskResult) => void;
}) {
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState<Stage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const hasDocs = docs.some((d) => d.current);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, stage]);

  async function submit(q: string) {
    q = q.trim();
    if (!q || busy) return;
    setBusy(true);
    setError(null);
    setStage(null);
    setQuestion("");
    setMessages((ms) => [
      ...ms,
      { id: "tmp-q", role: "user", content: q, citations: [], createdAt: "" },
      { id: "tmp-a", role: "assistant", content: "", citations: [], createdAt: "", pending: true },
    ]);
    try {
      const res = await ask({ question: q, documentIds: [...selected], conversationId: conversationId ?? undefined }, setStage);
      setMessages((ms) => [...ms.filter((m) => !m.id.startsWith("tmp-")), res.question, res.answer]);
      onAsked(res);
    } catch (err) {
      setMessages((ms) => ms.filter((m) => !m.id.startsWith("tmp-")));
      setQuestion(q);
      setError((err as Error).message);
    } finally {
      setBusy(false);
      setStage(null);
    }
  }

  return (
    <section className="flex h-full min-w-0 flex-col">
      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-3xl space-y-5 px-4 py-6">
          {messages.length === 0 && (
            <div className="mt-10 text-center text-stone-500">
              <h2 className="text-lg font-semibold text-stone-800">Ask your documents anything</h2>
              <p className="mt-2 text-sm">
                Every answer links to the passages it came from. If your documents don&apos;t say, I&apos;ll tell you instead of guessing.
              </p>
              <StarterPanel docs={docs} onAsk={(q) => void submit(q)} />
            </div>
          )}
          {messages.map((m) =>
            m.role === "user" ? (
              <div key={m.id} className="flex justify-end">
                <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl bg-stone-900 px-4 py-2 text-sm text-white">{m.content}</div>
              </div>
            ) : (
              <AssistantMessage key={m.id} m={m} stage={stage} />
            ),
          )}
          <div ref={bottom} />
        </div>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit(question);
        }}
        className="border-t border-stone-200 bg-white p-4"
      >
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
          {selected.size > 0 && <p className="mt-2 text-xs text-amber-700">Only searching {selected.size} selected document(s).</p>}
        </div>
      </form>
    </section>
  );
}
