"use client";

import { useRef, useState } from "react";
import { api, type Doc } from "@/lib/api";
import { ActionsMenu, Badge, Button, Icon, useUi } from "./ui";

const ACCEPT = ".pdf,.docx,.txt,.md,.markdown,.csv";
// Hosted on serverless functions, request bodies are capped (Vercel: 4.5 MB); check before sending.
const MAX_MB = Number(process.env.NEXT_PUBLIC_MAX_UPLOAD_MB ?? 20);

function fmtSize(b: number) {
  return b > 1e6
    ? `${(b / 1e6).toFixed(1)} MB`
    : `${Math.max(1, Math.round(b / 1e3))} KB`;
}
function ext(name: string) {
  return (name.split(".").pop() ?? "").slice(0, 4).toUpperCase();
}

function StatusBadge({ d }: { d: Doc }) {
  const latest = d.latest;
  if (latest?.status === "processing")
    return (
      <Badge tone="blue" pulse>
        Indexing v{latest.version}
      </Badge>
    );
  if (latest?.status === "failed")
    return <Badge tone="red">v{latest.version} failed</Badge>;
  if (d.current) return <Badge tone="green">Ready</Badge>;
  return <Badge>Unavailable</Badge>;
}

export function DocumentsPanel({
  docs,
  refresh,
  selected,
  setSelected,
}: {
  docs: Doc[];
  refresh: () => Promise<void>;
  selected: Set<string>;
  setSelected: (s: Set<string>) => void;
}) {
  const ui = useUi();
  const fileInput = useRef<HTMLInputElement>(null);
  const target = useRef<Doc | null>(null);
  const [uploading, setUploading] = useState<string[]>([]); // names of files being sent
  const [dragging, setDragging] = useState(false);
  const [details, setDetails] = useState<{
    id: string;
    kind: "about" | "history";
  } | null>(null);
  const [query, setQuery] = useState("");

  async function upload(files: FileList | File[], into: Doc | null) {
    const list = Array.from(files);
    setUploading((u) => [...u, ...list.map((f) => f.name)]);
    for (const file of list) {
      try {
        if (file.size > MAX_MB * 1024 * 1024) {
          ui.toast(
            "error",
            `"${file.name}" is ${fmtSize(file.size)}. The limit is ${MAX_MB} MB.`,
          );
          continue;
        }
        const form = new FormData();
        form.append("file", file);
        if (into) form.append("documentId", into.id);
        const res = await api<{ outcome: string; version: number | null }>(
          "/documents",
          { method: "POST", body: form },
        );
        if (res.outcome === "unchanged")
          ui.toast(
            "info",
            `"${file.name}" is identical to the current version, so nothing changed.`,
          );
        else if (res.version && res.version > 1)
          ui.toast(
            "info",
            `Indexing v${res.version} of "${into?.name ?? file.name}". v${res.version - 1} keeps answering until it's ready, then it's deleted.`,
          );
        else ui.toast("success", `Uploaded "${file.name}". Indexing now…`);
      } catch (e) {
        ui.toast("error", `${file.name}: ${(e as Error).message}`);
      } finally {
        setUploading((u) => {
          const i = u.indexOf(file.name);
          return i < 0 ? u : [...u.slice(0, i), ...u.slice(i + 1)];
        });
      }
    }
    target.current = null;
    await refresh();
  }

  function pickFile(into: Doc | null) {
    target.current = into;
    if (fileInput.current) {
      fileInput.current.multiple = !into;
      fileInput.current.click();
    }
  }

  async function rename(doc: Doc) {
    const name = await ui.prompt({
      title: "Rename document",
      label: "Name",
      initial: doc.name,
      confirmLabel: "Rename",
    });
    if (!name || name === doc.name) return;
    try {
      await api(`/documents/${doc.id}`, {
        method: "PATCH",
        body: JSON.stringify({ name }),
      });
      ui.toast(
        "success",
        `Renamed to "${name}". Uploads with this name now become new versions of it.`,
      );
      await refresh();
    } catch (e) {
      ui.toast("error", (e as Error).message);
    }
  }

  async function remove(doc: Doc) {
    const ok = await ui.confirm({
      title: `Delete "${doc.name}"?`,
      body: (
        <>
          This permanently deletes every version, its search index, and any chat
          answers that quoted it.
          <strong className="mt-2 block text-stone-800">
            This can&apos;t be undone.
          </strong>
        </>
      ),
      confirmLabel: "Delete permanently",
      danger: true,
    });
    if (!ok) return;
    try {
      const r = await api<{ deletedChunks: number; deletedAnswers: number }>(
        `/documents/${doc.id}`,
        { method: "DELETE" },
      );
      const next = new Set(selected);
      next.delete(doc.id);
      setSelected(next);
      ui.toast(
        "success",
        `Deleted "${doc.name}": ${r.deletedChunks} indexed passages${r.deletedAnswers ? ` and ${r.deletedAnswers} chat answer(s) that used it` : ""}.`,
      );
    } catch (e) {
      ui.toast("error", (e as Error).message);
    }
    await refresh();
  }

  const toggle = (id: string) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
  };
  const showDetails = (id: string, kind: "about" | "history") =>
    setDetails(
      details?.id === id && details.kind === kind ? null : { id, kind },
    );
  const visible = query
    ? docs.filter((d) => d.name.toLowerCase().includes(query.toLowerCase()))
    : docs;

  return (
    <aside className="flex h-full flex-col bg-white">
      <div className="space-y-3 p-4">
        <div
          role="button"
          tabIndex={0}
          onKeyDown={(e) =>
            (e.key === "Enter" || e.key === " ") && pickFile(null)
          }
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            if (e.dataTransfer.files.length)
              void upload(e.dataTransfer.files, null);
          }}
          onClick={() => pickFile(null)}
          className={`flex cursor-pointer flex-col items-center rounded-xl border-2 border-dashed px-4 py-4 text-center text-sm transition focus:outline-none focus-visible:border-indigo-500 ${
            dragging
              ? "border-indigo-500 bg-indigo-50"
              : "border-stone-300 hover:border-indigo-400 hover:bg-indigo-50/40"
          }`}
        >
          <Icon name="upload" className="h-5 w-5 text-indigo-500" />
          <span className="mt-1 font-medium text-stone-800">
            {uploading.length
              ? `Uploading ${uploading.length} file${uploading.length === 1 ? "" : "s"}…`
              : "Upload documents"}
          </span>
          <span className="mt-0.5 text-xs text-stone-500">
            Drop files or click · PDF, DOCX, TXT, MD · up to {MAX_MB} MB
          </span>
        </div>
        <input
          ref={fileInput}
          type="file"
          accept={ACCEPT}
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length)
              void upload(e.target.files, target.current);
            e.target.value = "";
          }}
        />
        {docs.length > 3 && (
          <label className="flex items-center gap-2 rounded-lg border border-stone-300 px-2.5 py-1.5 text-sm focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-100">
            <Icon name="search" className="h-4 w-4 text-stone-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search documents"
              aria-label="Search documents"
              className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-stone-400"
            />
          </label>
        )}
        {selected.size > 0 && (
          <div className="flex items-center justify-between rounded-lg bg-indigo-50 px-3 py-2 text-xs text-indigo-900 ring-1 ring-indigo-200">
            <span>
              Questions only search <strong>{selected.size}</strong> selected
              document{selected.size === 1 ? "" : "s"}
            </span>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setSelected(new Set())}
            >
              Search all
            </Button>
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto px-2 pb-4">
        {uploading.length > 0 && (
          <ul className="mb-1 space-y-1">
            {uploading.map((name, i) => (
              <li
                key={name + i}
                className="flex items-center gap-2.5 rounded-xl px-2 py-2 opacity-80"
              >
                <span className="ml-6 flex h-8 w-8 items-center justify-center rounded-lg bg-stone-100">
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-stone-300 border-t-indigo-600" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium text-stone-700">
                    {name}
                  </div>
                  <Badge tone="indigo" pulse>
                    Uploading
                  </Badge>
                </div>
              </li>
            ))}
          </ul>
        )}
        {docs.length === 0 && !uploading.length && (
          <div className="px-4 py-8 text-center text-sm text-stone-500">
            <Icon name="doc" className="mx-auto h-8 w-8 text-stone-300" />
            <p className="mt-2">No documents yet.</p>
            <p className="text-xs">
              Upload a PDF, Word or text file to start asking questions.
            </p>
          </div>
        )}
        <ul className="space-y-1">
          {visible.map((d) => {
            const cur = d.current;
            const latest = d.latest;
            return (
              <li
                key={d.id}
                className={`rounded-xl px-2 py-2 ${selected.has(d.id) ? "bg-indigo-50/70 ring-1 ring-indigo-200" : "hover:bg-stone-50"}`}
              >
                <div className="flex items-start gap-2.5">
                  <input
                    type="checkbox"
                    aria-label={`Only search ${d.name}`}
                    title="Only search selected documents"
                    className="mt-2.5 accent-indigo-600"
                    checked={selected.has(d.id)}
                    disabled={!cur}
                    onChange={() => toggle(d.id)}
                  />
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-stone-100 text-[9px] font-bold text-stone-600">
                    {ext(d.name)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start gap-1">
                      <button
                        className="min-w-0 flex-1 truncate text-left text-sm font-medium text-stone-900 hover:underline"
                        title={d.name}
                        onClick={() =>
                          cur?.summary && showDetails(d.id, "about")
                        }
                      >
                        {d.name}
                      </button>
                      <ActionsMenu
                        label={`Actions for ${d.name}`}
                        items={[
                          {
                            label: "Rename",
                            icon: "pencil",
                            onSelect: () => void rename(d),
                          },
                          latest?.status === "failed"
                            ? {
                                label: "Retry: upload the file again",
                                icon: "retry",
                                onSelect: () => pickFile(d),
                              }
                            : {
                                label: "Upload new version",
                                icon: "upload",
                                onSelect: () => pickFile(d),
                              },
                          {
                            label: selected.has(d.id)
                              ? "Stop searching only this"
                              : "Ask only this document",
                            icon: "target",
                            disabled: !cur,
                            onSelect: () =>
                              setSelected(
                                selected.has(d.id)
                                  ? new Set()
                                  : new Set([d.id]),
                              ),
                          },
                          {
                            label: "About",
                            icon: "info",
                            disabled: !cur?.summary,
                            onSelect: () => showDetails(d.id, "about"),
                          },
                          {
                            label: `Version history (${d.versions.length})`,
                            icon: "history",
                            onSelect: () => showDetails(d.id, "history"),
                          },
                          {
                            label: "Delete…",
                            icon: "trash",
                            danger: true,
                            onSelect: () => void remove(d),
                          },
                        ]}
                      />
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-stone-500">
                      <StatusBadge d={d} />
                      {cur && (
                        <span>
                          v{cur.version}
                          {cur.pageCount
                            ? ` · ${cur.pageCount} pages`
                            : ""} · {fmtSize(cur.sizeBytes)}
                        </span>
                      )}
                    </div>
                    {latest?.status === "failed" && (
                      <p className="mt-1 text-xs text-red-700">
                        {latest.error}
                        {cur
                          ? ` Still answering from v${cur.version}.`
                          : ""}{" "}
                        <button
                          className="font-medium underline"
                          onClick={() => pickFile(d)}
                        >
                          Upload again
                        </button>
                      </p>
                    )}
                    {cur?.warnings && (
                      <p className="mt-1 text-xs text-amber-700">
                        {cur.warnings}
                      </p>
                    )}
                    {details?.id === d.id &&
                      details.kind === "about" &&
                      cur?.summary && (
                        <div className="mt-2 rounded-lg bg-stone-100 px-3 py-2 text-xs text-stone-700">
                          <div className="mb-1 font-medium text-stone-500">
                            AI summary of v{cur.version}
                          </div>
                          {cur.summary}
                        </div>
                      )}
                    {details?.id === d.id && details.kind === "history" && (
                      <div className="mt-2 rounded-lg bg-stone-100 px-3 py-2 text-xs text-stone-700">
                        <div className="mb-1 font-medium text-stone-500">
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
                                {v.pageCount ? ` · ${v.pageCount}p` : ""}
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
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
        {query && visible.length === 0 && (
          <p className="px-4 text-sm text-stone-500">
            No documents match “{query}”.
          </p>
        )}
      </div>
    </aside>
  );
}
