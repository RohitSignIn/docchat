"use client";

import { useState } from "react";
import type { Doc } from "@/lib/api";
import { fileKind, fmtSize, MAX_MB, type DocActions } from "./docActions";
import { ActionsMenu, Badge, Button, Icon } from "./ui";

const KIND_STYLE = {
  pdf: "bg-red-50 text-red-600",
  word: "bg-blue-50 text-blue-600",
  text: "bg-stone-100 text-stone-600",
};
const KIND_LABEL = { pdf: "PDF", word: "DOCX", text: "TXT" };

type KindFilter = "all" | "pdf" | "word" | "text";
type StatusFilter = "all" | "ready" | "processing" | "failed";

function status(d: Doc): Exclude<StatusFilter, "all"> | "none" {
  if (d.latest?.status === "processing") return "processing";
  if (d.latest?.status === "failed") return "failed";
  return d.current ? "ready" : "none";
}

function StatusBadge({ d }: { d: Doc }) {
  const s = status(d);
  if (s === "processing")
    return (
      <Badge tone="blue" pulse>
        Indexing v{d.latest!.version}
      </Badge>
    );
  if (s === "failed")
    return <Badge tone="red">v{d.latest!.version} failed</Badge>;
  if (s === "ready") return <Badge tone="green">Ready</Badge>;
  return <Badge>Unavailable</Badge>;
}

function Segmented<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { v: T; label: string; n?: number }[];
}) {
  return (
    <div className="inline-flex rounded-lg bg-stone-100 p-0.5 text-xs">
      {options.map((o) => (
        <button
          key={o.v}
          onClick={() => onChange(o.v)}
          className={`rounded-md px-2.5 py-1 font-medium transition ${value === o.v ? "bg-surface text-stone-900 shadow-sm" : "text-stone-500 hover:text-stone-800"}`}
        >
          {o.label}
          {o.n !== undefined && (
            <span className="ml-1 text-stone-400">{o.n}</span>
          )}
        </button>
      ))}
    </div>
  );
}

export function DocumentsPage({
  docs,
  actions,
  selected,
  setSelected,
  onOpen,
  onAskOnly,
}: {
  docs: Doc[];
  actions: DocActions;
  selected: Set<string>;
  setSelected: (s: Set<string>) => void;
  onOpen: (d: Doc) => void;
  onAskOnly: (d: Doc) => void;
}) {
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<KindFilter>("all");
  const [st, setSt] = useState<StatusFilter>("all");
  const [dragging, setDragging] = useState(false);
  const [history, setHistory] = useState<string | null>(null);

  const visible = docs.filter(
    (d) =>
      (!query || d.name.toLowerCase().includes(query.toLowerCase())) &&
      (kind === "all" || fileKind(d.name) === kind) &&
      (st === "all" || status(d) === st),
  );
  const count = (k: KindFilter) =>
    docs.filter((d) => fileKind(d.name) === k).length;
  const toggle = (id: string) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
  };

  return (
    <div
      className="relative h-full overflow-y-auto"
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => e.currentTarget === e.target && setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        if (e.dataTransfer.files.length)
          void actions.upload(e.dataTransfer.files, null);
      }}
    >
      {dragging && (
        <div className="pointer-events-none absolute inset-3 z-20 flex items-center justify-center rounded-2xl border-2 border-dashed border-indigo-400 bg-indigo-50/90 text-sm font-medium text-indigo-700">
          Drop files to upload
        </div>
      )}
      <div className="mx-auto max-w-4xl px-6 py-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-stone-900">
              Documents
            </h1>
            <p className="mt-1 text-sm text-stone-500">
              {docs.length} document{docs.length === 1 ? "" : "s"} · PDF, DOCX,
              TXT or Markdown up to {MAX_MB} MB · same name uploads a new
              version
            </p>
          </div>
          <Button
            variant="primary"
            icon="upload"
            onClick={() => actions.pickFile(null)}
          >
            Upload files
          </Button>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <label className="flex min-w-60 flex-1 items-center gap-2 rounded-xl border border-stone-200 bg-surface px-3 py-2 text-sm shadow-sm focus-within:border-indigo-400 focus-within:ring-4 focus-within:ring-indigo-100">
            <Icon name="search" className="h-4 w-4 text-stone-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by name"
              aria-label="Search documents by name"
              className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-stone-400"
            />
          </label>
          <Segmented
            value={kind}
            onChange={setKind}
            options={[
              { v: "all", label: "All" },
              { v: "pdf", label: "PDF", n: count("pdf") },
              { v: "word", label: "Word", n: count("word") },
              { v: "text", label: "Text", n: count("text") },
            ]}
          />
          <Segmented
            value={st}
            onChange={setSt}
            options={[
              { v: "all", label: "Any status" },
              { v: "ready", label: "Ready" },
              { v: "processing", label: "Indexing" },
              { v: "failed", label: "Failed" },
            ]}
          />
        </div>

        {selected.size > 0 && (
          <div className="mt-4 flex items-center justify-between rounded-xl bg-indigo-50 px-4 py-2.5 text-sm text-indigo-900 ring-1 ring-indigo-200">
            <span>
              Chat questions only search <strong>{selected.size}</strong> ticked
              document{selected.size === 1 ? "" : "s"}.
            </span>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setSelected(new Set())}
            >
              Search all instead
            </Button>
          </div>
        )}

        <ul className="mt-4 space-y-2">
          {actions.uploading.map((name, i) => (
            <li
              key={name + i}
              className="flex items-center gap-4 rounded-2xl border border-stone-200 bg-surface px-4 py-3.5 opacity-80"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-stone-100">
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-stone-300 border-t-indigo-600" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium text-stone-800">
                  {name}
                </div>
                <Badge tone="indigo" pulse>
                  Uploading
                </Badge>
              </div>
            </li>
          ))}

          {docs.length === 0 && !actions.uploading.length && (
            <li>
              <button
                onClick={() => actions.pickFile(null)}
                className="flex w-full flex-col items-center rounded-2xl border-2 border-dashed border-stone-300 bg-surface px-6 py-14 text-center hover:border-indigo-400 hover:bg-indigo-50/30"
              >
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
                  <Icon name="upload" className="h-6 w-6" />
                </span>
                <span className="mt-3 text-sm font-semibold text-stone-800">
                  Upload your first document
                </span>
                <span className="mt-1 text-xs text-stone-500">
                  Drop files anywhere on this page, or click to choose
                </span>
              </button>
            </li>
          )}
          {docs.length > 0 && visible.length === 0 && (
            <li className="px-2 py-6 text-center text-sm text-stone-500">
              No documents match these filters.
            </li>
          )}

          {visible.map((d) => {
            const cur = d.current;
            const latest = d.latest;
            const k = fileKind(d.name);
            const isSel = selected.has(d.id);
            return (
              <li
                key={d.id}
                className={`group rounded-2xl border bg-surface px-3 py-3 shadow-sm sm:px-4 sm:py-3.5 transition ${isSel ? "border-indigo-300 ring-2 ring-indigo-100" : "border-stone-200 hover:border-stone-300 hover:shadow"}`}
              >
                <div className="flex items-center gap-3 sm:gap-4">
                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[10px] font-bold ${KIND_STYLE[k]}`}
                  >
                    {KIND_LABEL[k]}
                  </span>
                  <button
                    className="min-w-0 flex-1 text-left"
                    onClick={() => cur && onOpen(d)}
                    disabled={!cur}
                    title={cur ? "Open document" : undefined}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="line-clamp-2 text-sm font-semibold text-stone-900 [overflow-wrap:anywhere] group-hover:text-indigo-700 sm:line-clamp-1">
                        {d.name}
                      </span>
                      <StatusBadge d={d} />
                      {cur?.summary && <Badge tone="indigo">AI overview</Badge>}
                    </div>
                    <div className="mt-0.5 text-xs text-stone-500">
                      {cur
                        ? `v${cur.version} · ${cur.pageCount ? `${cur.pageCount} pages · ` : ""}${fmtSize(cur.sizeBytes)} · `
                        : ""}
                      updated {new Date(d.updatedAt).toLocaleDateString()}
                    </div>
                  </button>
                  <div className="flex shrink-0 items-center gap-1">
                    <label
                      className={`hidden cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1 text-xs sm:flex ${isSel ? "bg-indigo-50 text-indigo-700" : "text-stone-500 hover:bg-stone-100"}`}
                      title="Limit chat questions to ticked documents"
                    >
                      <input
                        type="checkbox"
                        className="accent-indigo-600"
                        checked={isSel}
                        disabled={!cur}
                        onChange={() => toggle(d.id)}
                      />
                      In chat scope
                    </label>
                    {/* on phones the row itself opens the document */}
                    <span className="hidden sm:block">
                      <Button
                        size="sm"
                        variant="ghost"
                        icon="book"
                        disabled={!cur}
                        onClick={() => onOpen(d)}
                      >
                        Open
                      </Button>
                    </span>
                    <ActionsMenu
                      label={`Actions for ${d.name}`}
                      items={[
                        {
                          label: "Ask only this document",
                          icon: "chat",
                          disabled: !cur,
                          onSelect: () => onAskOnly(d),
                        },
                        {
                          label: "Rename",
                          icon: "pencil",
                          onSelect: () => void actions.rename(d),
                        },
                        latest?.status === "failed"
                          ? {
                              label: "Retry: upload again",
                              icon: "retry",
                              onSelect: () => actions.pickFile(d),
                            }
                          : {
                              label: "Upload new version",
                              icon: "upload",
                              onSelect: () => actions.pickFile(d),
                            },
                        {
                          label: `Version history (${d.versions.length})`,
                          icon: "history",
                          onSelect: () =>
                            setHistory(history === d.id ? null : d.id),
                        },
                        {
                          label: "Delete…",
                          icon: "trash",
                          danger: true,
                          onSelect: () => void actions.remove(d),
                        },
                      ]}
                    />
                  </div>
                </div>
                {cur?.summary && (
                  <p className="ml-14 mt-2 line-clamp-2 text-xs leading-5 text-stone-600">
                    {cur.summary}
                  </p>
                )}
                {latest?.status === "failed" && (
                  <p className="ml-14 mt-2 text-xs text-red-700">
                    {latest.error}
                    {cur ? ` Still answering from v${cur.version}.` : ""}{" "}
                    <button
                      className="font-medium underline"
                      onClick={() => actions.pickFile(d)}
                    >
                      Upload again
                    </button>
                  </p>
                )}
                {cur?.warnings && (
                  <p className="ml-14 mt-2 text-xs text-amber-700">
                    {cur.warnings}
                  </p>
                )}
                {history === d.id && (
                  <div className="ml-14 mt-3 rounded-xl bg-stone-50 px-3 py-2 text-xs text-stone-700 ring-1 ring-stone-200">
                    <div className="mb-1 font-semibold text-stone-500">
                      Version history
                    </div>
                    <ol className="space-y-1">
                      {d.versions.map((v) => (
                        <li
                          key={v.id}
                          className="flex items-center justify-between gap-2"
                        >
                          <span>
                            <strong>v{v.version}</strong> ·{" "}
                            {new Date(v.createdAt).toLocaleString()}
                            {v.pageCount ? ` · ${v.pageCount} pages` : ""}
                          </span>
                          {v.id === d.currentVersionId ? (
                            <Badge tone="green">current</Badge>
                          ) : v.status === "superseded" ? (
                            <Badge>replaced, content deleted</Badge>
                          ) : v.status === "failed" ? (
                            <Badge tone="red">failed</Badge>
                          ) : (
                            <Badge tone="blue">{v.status}</Badge>
                          )}
                        </li>
                      ))}
                    </ol>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
