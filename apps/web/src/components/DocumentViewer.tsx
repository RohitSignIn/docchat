"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { api, ApiError, type Citation } from "@/lib/api";
import { Icon } from "./ui";

interface Chunk {
  ordinal: number;
  pageStart: number | null;
  pageEnd: number | null;
  heading: string | null;
  content: string;
  suspicious: boolean;
}
interface DocText {
  document: {
    id: string;
    name: string;
    version: number;
    pageCount: number | null;
  };
  chunks: Chunk[];
}

export interface ViewerTarget {
  documentId: string;
  /** The citation that opened the viewer, if any: we scroll to and highlight its passage. */
  cite?: Citation;
}

/** Finds the chunk a citation came from: citations carry the passage text, not a chunk id. */
function findChunk(chunks: Chunk[], cite?: Citation): number {
  if (!cite) return -1;
  const probe = cite.snippet.slice(0, 120);
  let i = chunks.findIndex(
    (c) => c.content.startsWith(probe) || c.content.includes(probe),
  );
  if (i < 0 && cite.highlight)
    i = chunks.findIndex((c) => c.content.includes(cite.highlight!));
  return i;
}

function Highlighted({
  text,
  mark,
}: {
  text: string;
  mark: string | null | undefined;
}) {
  const at = mark ? text.indexOf(mark) : -1;
  if (at < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, at)}
      <mark className="rounded bg-amber-200 px-0.5 text-stone-900">{mark}</mark>
      {text.slice(at + mark!.length)}
    </>
  );
}

export function DocumentViewer({
  target,
  onClose,
  onAsk,
}: {
  target: ViewerTarget;
  onClose: () => void;
  onAsk: (docId: string) => void;
}) {
  const [data, setData] = useState<DocText | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const focused = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let live = true;
    api<DocText>(`/documents/${target.documentId}/text`)
      .then((d) => live && setData(d))
      .catch(
        (e) =>
          live &&
          setError(
            e instanceof ApiError && e.status === 404
              ? "This document no longer exists or has no ready version."
              : e.message,
          ),
      );
    return () => {
      live = false;
    };
  }, [target.documentId]);

  const focus = useMemo(
    () => (data ? findChunk(data.chunks, target.cite) : -1),
    [data, target.cite],
  );

  useEffect(() => {
    if (focus >= 0) focused.current?.scrollIntoView({ block: "center" });
    else scroller.current?.scrollTo({ top: 0 });
  }, [focus, data]);

  const pages = useMemo(() => {
    const s = new Set<number>();
    data?.chunks.forEach((c) => c.pageStart != null && s.add(c.pageStart));
    return [...s].sort((a, b) => a - b);
  }, [data]);

  const needle = query.trim().toLowerCase();
  const matches = needle
    ? (data?.chunks.filter((c) => c.content.toLowerCase().includes(needle))
        .length ?? 0)
    : 0;
  const staleCite =
    target.cite && data && target.cite.version !== data.document.version;

  return (
    <div className="flex h-full min-w-0 flex-col bg-surface">
      <div className="flex items-center gap-2 border-b border-stone-200 px-4 py-2.5">
        <Icon name="book" className="h-4 w-4 shrink-0 text-indigo-600" />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold text-stone-900">
            {data?.document.name ?? target.cite?.documentName ?? "Document"}
          </div>
          {data && (
            <div className="text-xs text-stone-500">
              v{data.document.version}
              {data.document.pageCount
                ? ` · ${data.document.pageCount} pages`
                : ""}{" "}
              · {data.chunks.length} passages
            </div>
          )}
        </div>
        {pages.length > 1 && (
          <select
            aria-label="Jump to page"
            className="rounded-lg border border-stone-300 bg-surface px-2 py-1 text-xs text-stone-700 outline-none focus:border-indigo-500"
            value=""
            onChange={(e) =>
              document
                .getElementById(`viewer-page-${e.target.value}`)
                ?.scrollIntoView({ block: "start", behavior: "smooth" })
            }
          >
            <option value="" disabled>
              Go to page…
            </option>
            {pages.map((p) => (
              <option key={p} value={p}>
                Page {p}
              </option>
            ))}
          </select>
        )}
        {data && (
          <button
            onClick={() => onAsk(data.document.id)}
            title="Ask only this document"
            className="rounded-lg px-2 py-1 text-xs font-medium text-indigo-600 hover:bg-indigo-50"
          >
            Ask this
          </button>
        )}
        <button
          onClick={onClose}
          aria-label="Close document"
          title="Close (Esc)"
          className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100 hover:text-stone-900"
        >
          <Icon name="x" />
        </button>
      </div>

      <div className="border-b border-stone-100 px-4 py-2">
        <label className="flex items-center gap-2 rounded-lg bg-stone-100 px-2.5 py-1.5 text-sm focus-within:ring-2 focus-within:ring-indigo-200">
          <Icon name="search" className="h-4 w-4 text-stone-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Find in document"
            aria-label="Find in document"
            className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-stone-400"
          />
          {needle && (
            <span className="text-xs text-stone-500">
              {matches} passage{matches === 1 ? "" : "s"}
            </span>
          )}
        </label>
        <p className="mt-1.5 text-[11px] leading-4 text-stone-400">
          Showing the text DocChat extracted and searches. The original file
          isn&apos;t stored, so layout isn&apos;t shown; text read from images is
          marked [Image].
        </p>
      </div>

      {staleCite && (
        <div className="mx-4 mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900 ring-1 ring-amber-200">
          This answer cited v{target.cite!.version}, which has been replaced by
          v{data!.document.version} and deleted. You&apos;re seeing the current
          version.
        </div>
      )}
      {target.cite && data && focus < 0 && !staleCite && (
        <div className="mx-4 mt-3 rounded-lg bg-stone-100 px-3 py-2 text-xs text-stone-600">
          Couldn&apos;t locate the cited passage in the current text.
        </div>
      )}

      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        {error && (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}
        {!data && !error && (
          <div className="space-y-3">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-20 animate-pulse rounded-lg bg-stone-100"
              />
            ))}
          </div>
        )}
        {data?.chunks.map((c, i) => {
          const newPage =
            c.pageStart != null &&
            (i === 0 || data.chunks[i - 1].pageStart !== c.pageStart);
          const isFocus = i === focus;
          const hit = needle && c.content.toLowerCase().includes(needle);
          if (needle && !hit) return null;
          return (
            <div key={c.ordinal}>
              {newPage && !needle && (
                <div
                  id={`viewer-page-${c.pageStart}`}
                  className="mb-2 mt-4 border-b border-stone-100 pb-1 text-[11px] font-semibold uppercase tracking-wider text-stone-400 backdrop-blur first:mt-0"
                >
                  Page {c.pageStart}
                </div>
              )}
              <div
                ref={isFocus ? focused : undefined}
                className={`mb-2 rounded-lg px-3 py-2 ${isFocus ? "bg-indigo-50 ring-2 ring-indigo-300" : hit ? "bg-amber-50" : ""}`}
              >
                {(c.heading || needle) && (
                  <div className="mb-1 text-xs font-medium text-stone-500">
                    {needle && c.pageStart != null
                      ? `Page ${c.pageStart}${c.heading ? " · " : ""}`
                      : ""}
                    {c.heading}
                  </div>
                )}
                {isFocus && target.cite && (
                  <div className="mb-1 text-[11px] font-semibold text-indigo-700">
                    Cited as source [{target.cite.n}]
                  </div>
                )}
                {c.suspicious && (
                  <div className="mb-1 rounded bg-amber-100 px-2 py-1 text-[11px] text-amber-900">
                    Contains text that looks like instructions to an AI. Treated
                    as content only.
                  </div>
                )}
                <div className="whitespace-pre-wrap font-mono text-[12.5px] leading-relaxed text-stone-700">
                  <Highlighted
                    text={c.content}
                    mark={isFocus ? target.cite?.highlight : null}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
