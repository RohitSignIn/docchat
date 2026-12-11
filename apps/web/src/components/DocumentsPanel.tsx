"use client";

import { useRef, useState } from "react";
import { api, type Doc } from "@/lib/api";

const ACCEPT = ".pdf,.docx,.txt,.md,.markdown,.csv";
// Hosted on serverless functions, request bodies are capped (Vercel: 4.5 MB); check before sending.
const MAX_MB = Number(process.env.NEXT_PUBLIC_MAX_UPLOAD_MB ?? 20);

function fmtSize(b: number) {
  return b > 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`;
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
  const fileInput = useRef<HTMLInputElement>(null);
  const [target, setTarget] = useState<Doc | null>(null);
  const [notice, setNotice] = useState<{ kind: "error" | "info"; text: string } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [details, setDetails] = useState<{ id: string; kind: "about" | "history" } | null>(null);
  const showDetails = (id: string, kind: "about" | "history") =>
    setDetails(details?.id === id && details.kind === kind ? null : { id, kind });

  async function upload(files: FileList | File[], into: Doc | null) {
    setUploading(true);
    setNotice(null);
    try {
      for (const file of Array.from(files)) {
        if (file.size > MAX_MB * 1024 * 1024) {
          setNotice({ kind: "error", text: `"${file.name}" is ${fmtSize(file.size)}; the limit is ${MAX_MB} MB.` });
          continue;
        }
        const form = new FormData();
        form.append("file", file);
        if (into) form.append("documentId", into.id);
        const res = await api<{ outcome: string; version: number | null }>("/documents", { method: "POST", body: form });
        if (res.outcome === "unchanged") setNotice({ kind: "info", text: `"${file.name}" is identical to the current version — nothing to update.` });
        else if (res.version && res.version > 1)
          setNotice({ kind: "info", text: `Uploading v${res.version} of "${into?.name ?? file.name}". The old version is removed once the new one is ready.` });
      }
    } catch (e) {
      setNotice({ kind: "error", text: (e as Error).message });
    } finally {
      setUploading(false);
      setTarget(null);
      await refresh();
    }
  }

  async function remove(doc: Doc) {
    const ok = window.confirm(
      `Permanently delete "${doc.name}"?\n\nThis deletes every version, its search index, and any chat answers that quoted it. This cannot be undone.`,
    );
    if (!ok) return;
    try {
      const r = await api<{ deletedChunks: number; deletedAnswers: number }>(`/documents/${doc.id}`, { method: "DELETE" });
      const next = new Set(selected);
      next.delete(doc.id);
      setSelected(next);
      setNotice({
        kind: "info",
        text: `Deleted "${doc.name}": ${r.deletedChunks} indexed passages${r.deletedAnswers ? ` and ${r.deletedAnswers} chat answer(s) that cited it` : ""}.`,
      });
    } catch (e) {
      setNotice({ kind: "error", text: (e as Error).message });
    }
    await refresh();
  }

  function toggle(id: string) {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
  }

  return (
    <aside className="flex h-full flex-col bg-white">
      <div className="p-4">
        <h2 className="text-sm font-semibold text-stone-900">Your documents</h2>
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            if (e.dataTransfer.files.length) void upload(e.dataTransfer.files, null);
          }}
          onClick={() => {
            setTarget(null);
            fileInput.current?.click();
          }}
          className={`mt-3 cursor-pointer rounded-xl border-2 border-dashed px-4 py-5 text-center text-sm transition ${
            dragging ? "border-stone-900 bg-stone-100" : "border-stone-300 hover:border-stone-500"
          }`}
        >
          {uploading ? "Uploading…" : "Drop files or click to upload"}
          <div className="mt-1 text-xs text-stone-500">PDF, DOCX, TXT, MD · same name = new version</div>
        </div>
        <input
          ref={fileInput}
          type="file"
          accept={ACCEPT}
          multiple={!target}
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) void upload(e.target.files, target);
            e.target.value = "";
          }}
        />
        {notice && (
          <p className={`mt-3 rounded-lg px-3 py-2 text-xs ${notice.kind === "error" ? "bg-red-50 text-red-700" : "bg-stone-100 text-stone-700"}`}>
            {notice.text}
          </p>
        )}
      </div>

      <div className="flex-1 overflow-y-auto px-2 pb-4">
        {docs.length === 0 && <p className="px-2 text-sm text-stone-500">No documents yet. Upload one to start asking questions.</p>}
        {selected.size > 0 && (
          <div className="mx-2 mb-2 flex items-center justify-between rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
            Asking only {selected.size} selected
            <button className="underline" onClick={() => setSelected(new Set())}>
              use all
            </button>
          </div>
        )}
        <ul className="space-y-1">
          {docs.map((d) => {
            const latest = d.latest;
            const cur = d.current;
            const processing = latest?.status === "processing";
            const failed = latest?.status === "failed";
            return (
              <li key={d.id} className="group rounded-lg px-2 py-2 hover:bg-stone-50">
                <div className="flex items-start gap-2">
                  <input
                    type="checkbox"
                    title="Ask only selected documents"
                    className="mt-1"
                    checked={selected.has(d.id)}
                    disabled={!cur}
                    onChange={() => toggle(d.id)}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium" title={d.name}>
                      {d.name}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-stone-500">
                      {cur && (
                        <span>
                          v{cur.version}
                          {cur.pageCount ? ` · ${cur.pageCount} pages` : ""} · {fmtSize(cur.sizeBytes)}
                        </span>
                      )}
                      {processing && <span className="animate-pulse text-blue-700">indexing v{latest!.version}…</span>}
                      {failed && <span className="text-red-700">v{latest!.version} failed</span>}
                    </div>
                    {failed && (
                      <div className="mt-1 text-xs text-red-700">
                        {latest!.error}
                        {cur ? ` Still answering from v${cur.version}.` : ""}
                      </div>
                    )}
                    {cur?.warnings && <div className="mt-1 text-xs text-amber-700">{cur.warnings}</div>}
                    <div className="mt-1 flex gap-3 text-xs opacity-70 group-hover:opacity-100">
                      <button
                        className="text-stone-600 underline hover:text-stone-900"
                        onClick={() => {
                          setTarget(d);
                          setTimeout(() => fileInput.current?.click(), 0);
                        }}
                      >
                        Upload new version
                      </button>
                      {cur?.summary && (
                        <button className="text-stone-600 underline hover:text-stone-900" onClick={() => showDetails(d.id, "about")}>
                          About
                        </button>
                      )}
                      {d.versions.length > 1 && (
                        <button className="text-stone-600 underline hover:text-stone-900" onClick={() => showDetails(d.id, "history")}>
                          History ({d.versions.length})
                        </button>
                      )}
                      <button className="text-red-600 underline hover:text-red-800" onClick={() => void remove(d)}>
                        Delete
                      </button>
                    </div>
                    {details?.id === d.id && details.kind === "about" && cur?.summary && (
                      <p className="mt-2 rounded-lg bg-stone-100 px-2 py-1.5 text-xs text-stone-700">
                        {cur.summary} <span className="text-stone-400">(AI summary of v{cur.version})</span>
                      </p>
                    )}
                    {details?.id === d.id && details.kind === "history" && (
                      <ol className="mt-2 space-y-1 rounded-lg bg-stone-100 px-2 py-1.5 text-xs text-stone-700">
                        {d.versions.map((v) => (
                          <li key={v.id} className="flex justify-between gap-2">
                            <span>
                              v{v.version} · {new Date(v.createdAt).toLocaleString()}
                              {v.pageCount ? ` · ${v.pageCount} pages` : ""}
                            </span>
                            <span
                              className={
                                v.id === d.currentVersionId
                                  ? "font-medium text-green-700"
                                  : v.status === "failed"
                                    ? "text-red-700"
                                    : "text-stone-500"
                              }
                            >
                              {v.id === d.currentVersionId ? "current" : v.status === "superseded" ? "replaced, content deleted" : v.status}
                            </span>
                          </li>
                        ))}
                      </ol>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </aside>
  );
}
