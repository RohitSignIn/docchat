"use client";

import {
  Fragment,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  api,
  ask,
  type AskResult,
  type Citation,
  type Doc,
  type Message,
  type Stage,
} from "@/lib/api";
import { Icon, useUi } from "./ui";

function pages(c: Citation) {
  if (c.pageStart == null) return null;
  return c.pageStart === c.pageEnd
    ? `p. ${c.pageStart}`
    : `pp. ${c.pageStart}–${c.pageEnd}`;
}

function stageText(s: Stage | null) {
  if (!s || s.stage === "searching") return "Searching your documents…";
  if (s.stage === "reading")
    return `Reading ${s.passages} passage${s.passages === 1 ? "" : "s"} from ${s.documents} document${s.documents === 1 ? "" : "s"}…`;
  return "Checking every claim has a source…";
}
const STAGES = ["searching", "reading", "checking"] as const;

function time(iso: string) {
  return iso
    ? new Date(iso).toLocaleTimeString([], {
        hour: "numeric",
        minute: "2-digit",
      })
    : "";
}

// ------------------------------------------------------------------ answer text

/** Inline text: our own [n] markers become citation buttons; everything else stays plain text. */
function Inline({
  text,
  onCite,
}: {
  text: string;
  onCite: (n: number) => void;
}) {
  return (
    <>
      {text.split(/(\[\d+\])/g).map((p, i) => {
        const m = /^\[(\d+)\]$/.exec(p);
        if (!m) return <Fragment key={i}>{p}</Fragment>;
        const n = Number(m[1]);
        return (
          <button
            key={i}
            onClick={() => onCite(n)}
            title={`Show source ${n}`}
            className="mx-0.5 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-md bg-indigo-50 px-1 align-[1px] text-[11px] font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-200 hover:bg-indigo-600 hover:text-white"
          >
            {n}
          </button>
        );
      })}
    </>
  );
}

/**
 * Answers are deliberately NOT rendered as markdown/HTML: a document could smuggle in an image
 * or link that leaks data when rendered. We only give plain text some structure: paragraphs,
 * and lines starting with "-", "•" or "1." shown as list items. No links, images or HTML.
 */
function AnswerText({
  text,
  onCite,
}: {
  text: string;
  onCite: (n: number) => void;
}) {
  const blocks: ReactNode[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  const flush = () => {
    if (!list) return;
    const L = list;
    const cls = `space-y-1 pl-5 ${L.ordered ? "list-decimal" : "list-disc"} marker:text-stone-400`;
    const items = L.items.map((t, i) => (
      <li key={i}>
        <Inline text={t} onCite={onCite} />
      </li>
    ));
    blocks.push(
      L.ordered ? (
        <ol key={blocks.length} className={cls}>
          {items}
        </ol>
      ) : (
        <ul key={blocks.length} className={cls}>
          {items}
        </ul>
      ),
    );
    list = null;
  };
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    const bullet = /^(?:[-•*])\s+(.*)$/.exec(line);
    const numbered = /^\d+[.)]\s+(.*)$/.exec(line);
    if (bullet || numbered) {
      const ordered = !!numbered;
      if (list && list.ordered !== ordered) flush();
      list ??= { ordered, items: [] };
      list.items.push((bullet ?? numbered)![1]);
      continue;
    }
    flush();
    if (line)
      blocks.push(
        <p key={blocks.length}>
          <Inline text={line} onCite={onCite} />
        </p>,
      );
  }
  flush();
  return (
    <div className="space-y-3 text-[15px] leading-7 text-stone-800">
      {blocks}
    </div>
  );
}

// ------------------------------------------------------------------ sources

/** The passage, with the sentence that best supports the answer highlighted. */
function Passage({ c }: { c: Citation }) {
  const at = c.highlight ? c.snippet.indexOf(c.highlight) : -1;
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    ref.current?.scrollIntoView({ block: "nearest" });
  }, []);
  return (
    <div className="max-h-72 overflow-auto whitespace-pre-wrap border-t border-stone-200 bg-surface px-4 py-3 font-mono text-xs leading-relaxed text-stone-700">
      {at < 0 ? (
        c.snippet
      ) : (
        <>
          {c.snippet.slice(0, at)}
          <mark
            ref={ref}
            className="rounded bg-amber-200/80 px-0.5 text-stone-900"
          >
            {c.highlight}
          </mark>
          {c.snippet.slice(at + c.highlight!.length)}
        </>
      )}
    </div>
  );
}

function SourceCard({
  c,
  open,
  toggle,
  id,
  onOpenDoc,
}: {
  c: Citation;
  open: boolean;
  toggle: () => void;
  id: string;
  onOpenDoc: (c: Citation) => void;
}) {
  return (
    <div
      id={id}
      className={`overflow-hidden rounded-xl border bg-stone-50 transition ${open ? "border-indigo-300 ring-2 ring-indigo-100" : "border-stone-200"}`}
    >
      <button
        className="flex w-full items-start gap-2.5 px-3 py-2.5 text-left text-sm hover:bg-stone-100/70 sm:gap-3"
        onClick={toggle}
        aria-expanded={open}
      >
        <span className="mt-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-md bg-indigo-600 px-1 text-[11px] font-semibold text-white">
          {c.n}
        </span>
        <span className="min-w-0 flex-1">
          <span className="font-medium text-stone-900">{c.documentName}</span>
          <span className="text-stone-500">
            {" "}
            · v{c.version}
            {pages(c) ? ` · ${pages(c)}` : ""}
          </span>
          {c.heading && (
            <span className="block truncate text-xs text-stone-500">
              {c.heading}
            </span>
          )}
          {!open && c.highlight && (
            <span className="mt-1 line-clamp-1 block text-xs italic text-stone-600">
              “{c.highlight}”
            </span>
          )}
        </span>
        <span className="mt-0.5 shrink-0 text-xs font-medium text-indigo-600">
          {open ? (
            "Hide"
          ) : (
            <>
              <span className="hidden sm:inline">View passage</span>
              <span className="sm:hidden">View</span>
            </>
          )}
        </span>
      </button>
      {c.suspicious && (
        <div className="mx-3 mb-2 rounded-lg bg-amber-100 px-2.5 py-1.5 text-xs text-amber-900">
          ⚠ This passage contains text that looks like instructions to an AI. It
          was treated as document content only, but double-check this source.
        </div>
      )}
      {open && (
        <>
          <Passage c={c} />
          <div className="flex justify-end border-t border-stone-200 bg-surface px-3 py-1.5">
            <button
              onClick={() => onOpenDoc(c)}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-indigo-600 hover:bg-indigo-50"
            >
              <Icon name="book" className="h-3.5 w-3.5" /> Open in document
            </button>
          </div>
        </>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ actions

function IconButton({
  title,
  onClick,
  active,
  children,
}: {
  title: string;
  onClick: () => void;
  active?: string;
  children: ReactNode;
}) {
  return (
    <button
      title={title}
      aria-label={title}
      onClick={onClick}
      className={`inline-flex h-7 items-center gap-1 rounded-md px-1.5 text-stone-500 hover:bg-stone-100 hover:text-stone-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${active ?? ""}`}
    >
      {children}
    </button>
  );
}

function Feedback({ m }: { m: Message }) {
  const ui = useUi();
  const [rating, setRating] = useState<1 | -1 | null>(m.feedback ?? null);
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState("");

  async function send(r: 1 | -1 | 0, why?: string) {
    setRating(r === 0 ? null : r);
    await api(`/chat/messages/${m.id}/feedback`, {
      method: "POST",
      body: JSON.stringify({ rating: r, reason: why }),
    }).catch(() => {});
  }
  return (
    <>
      <IconButton
        title="Helpful"
        active={rating === 1 ? "!text-green-700 bg-green-50" : ""}
        onClick={() => {
          void send(rating === 1 ? 0 : 1);
          if (rating !== 1) ui.toast("success", "Thanks for the feedback.");
        }}
      >
        <Icon name="up" />
      </IconButton>
      <IconButton
        title="Not helpful"
        active={rating === -1 ? "!text-red-700 bg-red-50" : ""}
        onClick={() => {
          if (rating === -1) {
            void send(0);
            setAsking(false);
          } else {
            void send(-1);
            setAsking(true);
          }
        }}
      >
        <Icon name="down" />
      </IconButton>
      {asking && (
        <form
          className="ml-1 flex items-center gap-1"
          onSubmit={(e) => {
            e.preventDefault();
            void send(-1, reason).then(() => {
              setAsking(false);
              ui.toast("success", "Thanks, that helps us improve.");
            });
          }}
        >
          <input
            autoFocus
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={500}
            placeholder="What was wrong? (optional)"
            className="w-56 rounded-md border border-stone-300 px-2 py-1 text-xs outline-none focus:border-indigo-500"
          />
          <button className="rounded-md bg-indigo-600 px-2 py-1 text-xs font-medium text-white hover:bg-indigo-700">
            Send
          </button>
        </form>
      )}
    </>
  );
}

function CopyButton({ m }: { m: Message }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    const sources = m.citations
      .map(
        (c) =>
          `[${c.n}] ${c.documentName} (v${c.version}${pages(c) ? `, ${pages(c)}` : ""})`,
      )
      .join("\n");
    await navigator.clipboard.writeText(
      sources ? `${m.content}\n\nSources:\n${sources}` : m.content,
    );
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }
  return (
    <IconButton
      title={copied ? "Copied" : "Copy answer with sources"}
      onClick={() => void copy()}
      active={copied ? "!text-green-700" : ""}
    >
      <Icon name={copied ? "check" : "copy"} />
      <span className="text-xs">{copied ? "Copied" : "Copy"}</span>
    </IconButton>
  );
}

// ------------------------------------------------------------------ messages

function BotAvatar() {
  return (
    <div className="mt-0.5 hidden h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-white shadow-sm sm:flex">
      <Icon name="sparkle" className="h-4 w-4" />
    </div>
  );
}

function Progress({ stage }: { stage: Stage | null }) {
  const at = STAGES.indexOf(stage?.stage ?? "searching");
  return (
    <div className="rounded-2xl border border-stone-200 bg-surface px-4 py-3 shadow-sm">
      <div className="flex items-center gap-2 text-sm text-stone-700">
        <span className="relative flex h-2.5 w-2.5">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-indigo-400 opacity-75" />
          <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-indigo-600" />
        </span>
        {stageText(stage)}
      </div>
      <div className="mt-3 flex gap-1.5">
        {STAGES.map((s, i) => (
          <div
            key={s}
            className={`h-1 flex-1 rounded-full ${i <= at ? "bg-indigo-500" : "bg-stone-200"}`}
          />
        ))}
      </div>
    </div>
  );
}

function AssistantMessage({
  m,
  stage,
  onOpenDoc,
}: {
  m: Message;
  stage: Stage | null;
  onOpenDoc: (c: Citation) => void;
}) {
  const [open, setOpen] = useState<number | null>(null);
  const [openClosest, setOpenClosest] = useState<number | null>(null);

  let body: ReactNode;
  if (m.pending) body = <Progress stage={stage} />;
  else if (!m.grounded) {
    const closest = m.closest ?? [];
    body = (
      <div className="rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-sm text-amber-950">
        <div className="flex items-center gap-2 font-semibold">
          <Icon name="search" /> Not found in your documents
        </div>
        <p className="mt-1 text-amber-900">{m.content}</p>
        {closest.length > 0 && (
          <div className="mt-3 space-y-2 border-t border-amber-200 pt-3 text-stone-900">
            <div className="text-xs font-semibold uppercase tracking-wide text-amber-800">
              Closest passages (they don&apos;t answer the question)
            </div>
            {closest.map((c) => (
              <SourceCard
                key={c.n}
                c={c}
                id={`close-${m.id}-${c.n}`}
                open={openClosest === c.n}
                toggle={() => setOpenClosest(openClosest === c.n ? null : c.n)}
                onOpenDoc={onOpenDoc}
              />
            ))}
          </div>
        )}
      </div>
    );
  } else {
    body = (
      <div className="rounded-2xl border border-stone-200 bg-surface px-5 py-4 shadow-sm">
        <AnswerText
          text={m.content}
          onCite={(n) => {
            setOpen(n);
            setTimeout(
              () =>
                document
                  .getElementById(`cite-${m.id}-${n}`)
                  ?.scrollIntoView({ behavior: "smooth", block: "nearest" }),
              0,
            );
          }}
        />
        <div className="mt-4 space-y-2 border-t border-stone-100 pt-3">
          <div className="text-xs font-semibold uppercase tracking-wide text-stone-500">
            Sources · {m.citations.length}
          </div>
          {m.citations.map((c) => (
            <SourceCard
              key={c.n}
              c={c}
              id={`cite-${m.id}-${c.n}`}
              open={open === c.n}
              toggle={() => setOpen(open === c.n ? null : c.n)}
              onOpenDoc={onOpenDoc}
            />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="flex gap-3">
      <BotAvatar />
      <div className="min-w-0 flex-1">
        {/* keyed so the finished answer fades in when it replaces the progress card */}
        <div key={m.pending ? "pending" : "done"} className="animate-fade-up [animation-duration:0.35s]">
          {body}
        </div>
        {!m.pending && (
          <div className="mt-1.5 flex flex-wrap items-center gap-0.5 text-xs text-stone-400">
            <span className="mr-1">{time(m.createdAt)}</span>
            <CopyButton m={m} />
            <Feedback m={m} />
          </div>
        )}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ welcome screen

/**
 * Quick prompts come only from the AI overview generated from each document's own text at
 * upload. Documents without one (older uploads, overview failed) get no invented questions.
 */
function quickPrompts(pool: Doc[]) {
  const out: { doc: Doc; q: string }[] = [];
  for (let i = 0; i < 3 && out.length < 5; i++)
    for (const d of pool) {
      const q = d.current?.suggestedQuestions?.[i];
      if (q && out.length < 5) out.push({ doc: d, q });
    }
  return out;
}

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

function Welcome({
  name,
  docs,
  scoped,
  onAsk,
  composer,
}: {
  name: string;
  docs: Doc[];
  scoped: Doc[];
  onAsk: (q: string) => void;
  composer: ReactNode;
}) {
  const ready = docs.filter((d) => d.current);
  const prompts = quickPrompts(scoped.length ? scoped : ready);
  return (
    <div className="flex min-h-full flex-col items-center justify-center px-4 py-10">
      <h1 className="text-center text-2xl font-semibold tracking-tight text-stone-900 sm:text-4xl">
        {greeting()},{" "}
        <span className="whitespace-nowrap">
          {name} <span aria-hidden>👋</span>
        </span>
      </h1>
      <p className="mt-3 max-w-md text-center text-[15px] leading-6 text-stone-500">
        Ask anything about your documents. Every answer cites its sources, and
        if your documents don&apos;t say, DocChat tells you.
      </p>
      <div className="mt-8 w-full max-w-2xl">{composer}</div>
      {prompts.length > 0 && (
        <div className="mt-8 w-full max-w-2xl text-center">
          <div className="mb-3 text-sm font-semibold text-stone-800">
            Choose a quick prompt
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            {prompts.map(({ doc, q }) => (
              <button
                key={doc.id + q}
                onClick={() => onAsk(q)}
                title={`From ${doc.name}`}
                className="inline-flex max-w-full items-center gap-2 rounded-full border border-stone-200 bg-surface px-3.5 py-2 text-left text-sm text-stone-700 shadow-sm transition hover:border-indigo-300 hover:text-indigo-700 hover:shadow focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              >
                <Icon
                  name="sparkle"
                  className="h-3.5 w-3.5 shrink-0 text-indigo-500"
                />
                <span className="line-clamp-1">{q}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      {!ready.length && (
        <p className="mt-6 text-center text-xs text-stone-500">
          {docs.some((d) => d.latest?.status === "processing")
            ? "Your document is indexing. Quick prompts appear when it's ready."
            : "Attach a document to get started."}
        </p>
      )}
    </div>
  );
}

/** "Documents" button in the composer: choose which documents this chat searches. */
function ScopePicker({
  docs,
  selected,
  setSelected,
}: {
  docs: Doc[];
  selected: Set<string>;
  setSelected: (s: Set<string>) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const ready = docs.filter((d) => d.current);
  const scoped = ready.filter((d) => selected.has(d.id));
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) =>
      !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  const label = !ready.length
    ? "No documents"
    : scoped.length
      ? scoped.length === 1
        ? scoped[0].name
        : `${scoped.length} documents`
      : `All documents (${ready.length})`;
  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        disabled={!ready.length}
        onClick={() => setOpen(!open)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={`inline-flex h-8 min-w-0 max-w-40 items-center sm:max-w-56 gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition disabled:opacity-50 ${
          scoped.length
            ? "border-indigo-200 bg-indigo-50 text-indigo-700"
            : "border-stone-200 bg-surface text-stone-600 hover:border-stone-300"
        }`}
      >
        <Icon name="layers" className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate">{label}</span>
        <Icon name="chevron" className="h-3.5 w-3.5 shrink-0" />
      </button>
      {open && (
        <div className="absolute bottom-full left-0 z-30 mb-2 w-72 overflow-hidden rounded-xl border border-stone-200 bg-surface shadow-lg">
          <div className="border-b border-stone-100 px-3 py-2 text-xs text-stone-500">
            Search these documents when answering
          </div>
          <button
            type="button"
            onClick={() => setSelected(new Set())}
            className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm hover:bg-stone-50"
          >
            <input
              type="radio"
              readOnly
              checked={!scoped.length}
              className="accent-indigo-600"
            />
            <span className="font-medium">All documents</span>
            <span className="ml-auto text-xs text-stone-400">
              {ready.length}
            </span>
          </button>
          <ul className="max-h-60 overflow-y-auto border-t border-stone-100 py-1">
            {ready.map((d) => (
              <li key={d.id}>
                <label className="flex cursor-pointer items-center gap-2.5 px-3 py-1.5 text-sm hover:bg-stone-50">
                  <input
                    type="checkbox"
                    className="accent-indigo-600"
                    checked={selected.has(d.id)}
                    onChange={() => {
                      const next = new Set(selected);
                      if (next.has(d.id)) next.delete(d.id);
                      else next.add(d.id);
                      setSelected(next);
                    }}
                  />
                  <span className="min-w-0 flex-1 truncate">{d.name}</span>
                </label>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ composer

function Composer({
  docs,
  selected,
  setSelected,
  busy,
  onSubmit,
  onStop,
  onAttach,
  value,
  setValue,
  hero,
}: {
  docs: Doc[];
  selected: Set<string>;
  setSelected: (s: Set<string>) => void;
  busy: boolean;
  onSubmit: (q: string) => void;
  onStop: () => void;
  onAttach: () => void;
  value: string;
  setValue: (v: string) => void;
  /** The big centred card on the welcome screen, rather than the bar docked at the bottom. */
  hero?: boolean;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const ready = docs.filter((d) => d.current);
  const indexing = docs.some((d) => d.latest?.status === "processing");

  // auto-grow up to ~8 lines
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(Math.max(el.scrollHeight, hero ? 72 : 0), 200)}px`;
  }, [value, hero]);

  // "/" focuses the question box from anywhere
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (
        e.key === "/" &&
        !e.ctrlKey &&
        !e.metaKey &&
        !/INPUT|TEXTAREA|SELECT/.test(t.tagName) &&
        !t.isContentEditable
      ) {
        e.preventDefault();
        ref.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const disabledReason = !ready.length
    ? indexing
      ? "Your document is still indexing. You can ask once it's ready."
      : "Attach a document to start asking questions."
    : null;

  const card = (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!busy) onSubmit(value);
      }}
      className={`@container overflow-visible rounded-2xl border bg-surface transition focus-within:border-indigo-300 focus-within:ring-4 focus-within:ring-indigo-100 ${
        hero
          ? "border-stone-200 shadow-[0_8px_30px_rgb(0,0,0,0.06)]"
          : "border-stone-300 shadow-sm"
      }`}
    >
      {hero && (
        <div className="flex items-center gap-2 border-b border-stone-100 px-4 py-2.5 text-sm font-medium text-stone-800">
          <Icon name="chat" className="h-4 w-4 text-indigo-600" /> Start a new
          chat
        </div>
      )}
      <textarea
        ref={ref}
        value={value}
        autoFocus={hero}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            if (!busy) e.currentTarget.form?.requestSubmit();
          }
        }}
        rows={1}
        maxLength={2000}
        aria-label="Your question"
        placeholder={
          disabledReason ??
          (hero
            ? "What would you like to know from your documents?"
            : "Ask a follow-up…")
        }
        disabled={!!disabledReason}
        className="block max-h-[200px] w-full resize-none bg-transparent px-4 pt-3 text-[15px] leading-6 outline-none placeholder:text-stone-400 disabled:cursor-not-allowed"
      />
      <div className="flex items-center gap-2 px-3 pb-3 pt-2">
        <button
          type="button"
          onClick={onAttach}
          title="Upload a document"
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-stone-200 bg-surface px-2.5 text-xs font-medium text-stone-600 hover:border-stone-300 hover:text-stone-900"
        >
          <Icon name="paperclip" className="h-3.5 w-3.5" /> Attach
        </button>
        <ScopePicker
          docs={docs}
          selected={selected}
          setSelected={setSelected}
        />
        <span className="ml-auto hidden whitespace-nowrap text-[11px] text-stone-400 @2xl:inline">
          <kbd className="font-sans">Enter</kbd> to send ·{" "}
          <kbd className="font-sans">Shift+Enter</kbd> new line
        </span>
        {busy ? (
          <button
            type="button"
            onClick={onStop}
            title="Stop waiting for this answer"
            className="ml-auto inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-stone-900 px-3 text-sm font-medium text-white hover:bg-stone-700 @2xl:ml-0 dark:bg-stone-300 dark:text-stone-900 dark:hover:bg-stone-400"
          >
            <Icon name="stop" className="h-3.5 w-3.5" /> Stop
          </button>
        ) : (
          <button
            disabled={!value.trim() || !!disabledReason}
            aria-label="Send question"
            title="Send (Enter)"
            className="ml-auto inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-indigo-600 px-2.5 text-sm sm:px-3.5 font-medium text-white shadow-sm hover:bg-indigo-700 disabled:bg-stone-200 disabled:text-stone-400 disabled:shadow-none @2xl:ml-0"
          >
            <span className="hidden sm:inline">Send</span>
            <Icon name="arrowUp" className="h-4 w-4" />
          </button>
        )}
      </div>
    </form>
  );

  if (hero) return card;
  return (
    <div className="px-4 pb-4 pt-2">
      <div className="mx-auto max-w-3xl">{card}</div>
      <p className="mt-2 text-center text-[11px] text-stone-400">
        Answers are generated only from your documents. Check the cited sources
        for anything important.
      </p>
    </div>
  );
}

// ------------------------------------------------------------------ panel

export function ChatPanel({
  conversationId,
  messages,
  setMessages,
  docs,
  selected,
  setSelected,
  onAsked,
  userName,
  onAttach,
  onOpenSource,
}: {
  conversationId: string | null;
  messages: Message[];
  setMessages: React.Dispatch<React.SetStateAction<Message[]>>;
  docs: Doc[];
  selected: Set<string>;
  setSelected: (s: Set<string>) => void;
  /** Called with the result, or null when the user stopped waiting. */
  onAsked: (r: AskResult | null) => void;
  userName: string;
  onAttach: () => void;
  onOpenSource: (c: Citation) => void;
}) {
  const ui = useUi();
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState<Stage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, stage]);

  async function submit(q: string) {
    q = q.trim();
    if (!q || busy) return;
    setBusy(true);
    setError(null);
    setStage(null);
    setQuestion("");
    const now = new Date().toISOString();
    setMessages((ms) => [
      ...ms,
      { id: "tmp-q", role: "user", content: q, citations: [], createdAt: now },
      {
        id: "tmp-a",
        role: "assistant",
        content: "",
        citations: [],
        createdAt: now,
        pending: true,
      },
    ]);
    const ctrl = new AbortController();
    abort.current = ctrl;
    try {
      const res = await ask(
        {
          question: q,
          documentIds: [...selected],
          conversationId: conversationId ?? undefined,
        },
        setStage,
        ctrl.signal,
      );
      setMessages((ms) => [
        ...ms.filter((m) => !m.id.startsWith("tmp-")),
        res.question,
        res.answer,
      ]);
      onAsked(res);
    } catch (err) {
      setMessages((ms) => ms.filter((m) => !m.id.startsWith("tmp-")));
      setQuestion(q);
      if (ctrl.signal.aborted) {
        // The server may still finish and save the answer; refresh the chat list so it shows up.
        ui.toast(
          "info",
          "Stopped waiting. If the answer was nearly done, it may still appear in your chats.",
        );
        onAsked(null);
      } else setError((err as Error).message);
    } finally {
      abort.current = null;
      setBusy(false);
      setStage(null);
    }
  }

  const scoped = docs.filter((d) => d.current && selected.has(d.id));

  const composer = (hero: boolean) => (
    <Composer
      hero={hero}
      docs={docs}
      selected={selected}
      setSelected={setSelected}
      busy={busy}
      value={question}
      setValue={setQuestion}
      onSubmit={(q) => void submit(q)}
      onStop={() => abort.current?.abort()}
      onAttach={onAttach}
    />
  );
  const errorBox = error && (
    <div className="mx-auto w-full max-w-3xl px-4">
      <div
        role="alert"
        className="mb-2 flex items-start gap-2 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800 ring-1 ring-red-200"
      >
        <Icon name="x" className="mt-0.5 h-4 w-4 shrink-0" />
        <span className="flex-1">{error}</span>
        <button
          className="text-xs font-medium underline"
          onClick={() => void submit(question)}
        >
          Try again
        </button>
      </div>
    </div>
  );

  if (messages.length === 0)
    return (
      <section className="h-full overflow-y-auto">
        {errorBox && <div className="pt-4">{errorBox}</div>}
        <Welcome
          name={userName}
          docs={docs}
          scoped={scoped}
          onAsk={(q) => void submit(q)}
          composer={composer(true)}
        />
      </section>
    );

  return (
    <section className="flex h-full min-w-0 flex-col">
      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-3xl space-y-6 px-4 py-6">
          {messages.map((m) =>
            m.role === "user" ? (
              <div key={m.id} className="flex animate-fade-up flex-col items-end [animation-duration:0.35s]">
                <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-stone-900 px-4 py-2.5 text-[15px] leading-6 text-white shadow-sm dark:bg-stone-200 dark:text-stone-900">
                  {m.content}
                </div>
                <span className="mt-1 text-xs text-stone-400">
                  {time(m.createdAt)}
                </span>
              </div>
            ) : (
              <AssistantMessage
                key={m.id}
                m={m}
                stage={stage}
                onOpenDoc={onOpenSource}
              />
            ),
          )}
          <div ref={bottom} />
        </div>
      </div>
      {errorBox}
      {composer(false)}
    </section>
  );
}
