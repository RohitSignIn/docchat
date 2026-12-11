"use client";

import { useRef, useState } from "react";
import { api, type Doc } from "@/lib/api";
import { useUi } from "./ui";

export const ACCEPT = ".pdf,.docx,.txt,.md,.markdown,.csv";
// Hosted on serverless functions, request bodies are capped (Vercel: 4.5 MB); check before sending.
export const MAX_MB = Number(process.env.NEXT_PUBLIC_MAX_UPLOAD_MB ?? 20);

export function fmtSize(b: number) {
  return b > 1e6
    ? `${(b / 1e6).toFixed(1)} MB`
    : `${Math.max(1, Math.round(b / 1e3))} KB`;
}
export function fileKind(name: string): "pdf" | "word" | "text" {
  const e = name.split(".").pop()?.toLowerCase();
  return e === "pdf" ? "pdf" : e === "docx" ? "word" : "text";
}

export type DocActions = ReturnType<typeof useDocActions>;

/** Upload / rename / delete, shared by the sidebar, the documents page and the composer. */
export function useDocActions(
  refresh: () => Promise<void>,
  onDeleted: (id: string) => void,
) {
  const ui = useUi();
  const input = useRef<HTMLInputElement>(null);
  const target = useRef<Doc | null>(null);
  const [uploading, setUploading] = useState<string[]>([]);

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

  function pickFile(into: Doc | null = null) {
    target.current = into;
    if (input.current) {
      input.current.multiple = !into;
      input.current.click();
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
      onDeleted(doc.id);
      ui.toast(
        "success",
        `Deleted "${doc.name}": ${r.deletedChunks} indexed passages${r.deletedAnswers ? ` and ${r.deletedAnswers} chat answer(s) that used it` : ""}.`,
      );
    } catch (e) {
      ui.toast("error", (e as Error).message);
    }
    await refresh();
  }

  const fileInput = (
    <input
      ref={input}
      type="file"
      accept={ACCEPT}
      className="hidden"
      onChange={(e) => {
        if (e.target.files?.length) void upload(e.target.files, target.current);
        e.target.value = "";
      }}
    />
  );

  return { upload, pickFile, rename, remove, uploading, fileInput };
}
