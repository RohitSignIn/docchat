"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Conversation, Doc } from "@/lib/api";
import { Icon, type IconName } from "./ui";

interface Item {
  id: string;
  group: "Actions" | "Chats" | "Documents";
  label: string;
  hint?: string;
  icon: IconName;
  run: () => void;
}

/** Ctrl/⌘+K: jump to a chat or document, or run an action. Arrow keys + Enter. */
export function CommandPalette({
  open,
  onClose,
  conversations,
  docs,
  actions,
  onOpenChat,
  onOpenDoc,
}: {
  open: boolean;
  onClose: () => void;
  conversations: Conversation[];
  docs: Doc[];
  actions: { label: string; icon: IconName; hint?: string; run: () => void }[];
  onOpenChat: (id: string) => void;
  onOpenDoc: (d: Doc) => void;
}) {
  const [q, setQ] = useState("");
  const [at, setAt] = useState(0);
  const list = useRef<HTMLUListElement>(null);

  const items = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const match = (s: string) => !needle || s.toLowerCase().includes(needle);
    const out: Item[] = [
      ...actions
        .filter((a) => match(a.label))
        .map((a, i) => ({ id: `a${i}`, group: "Actions" as const, ...a })),
      ...docs
        .filter((d) => match(d.name))
        .slice(0, 6)
        .map((d) => ({
          id: d.id,
          group: "Documents" as const,
          label: d.name,
          hint: d.current
            ? `v${d.current.version}${d.current.pageCount ? ` · ${d.current.pageCount} pages` : ""}`
            : (d.latest?.status ?? ""),
          icon: "doc" as const,
          run: () => onOpenDoc(d),
        })),
      ...conversations
        .filter((c) => match(c.title))
        .slice(0, 8)
        .map((c) => ({
          id: c.id,
          group: "Chats" as const,
          label: c.title,
          icon: "chat" as const,
          run: () => onOpenChat(c.id),
        })),
    ];
    return out;
  }, [q, actions, docs, conversations, onOpenChat, onOpenDoc]);

  useEffect(() => {
    list.current
      ?.querySelector(`[data-i="${at}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [at]);

  if (!open) return null;

  const choose = (it: Item | undefined) => {
    if (!it) return;
    onClose();
    it.run();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex animate-fade-in items-start justify-center bg-black/30 p-4 pt-[12vh] backdrop-blur-[2px]"
      onMouseDown={onClose}
    >
      <div
        role="dialog"
        aria-label="Search"
        onMouseDown={(e) => e.stopPropagation()}
        className="w-full max-w-xl animate-scale-in overflow-hidden rounded-2xl border border-stone-200 bg-surface shadow-2xl"
      >
        <div className="flex items-center gap-3 border-b border-stone-100 px-4">
          <Icon name="search" className="h-5 w-5 text-stone-400" />
          <input
            autoFocus
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setAt(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setAt((i) => Math.min(i + 1, items.length - 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setAt((i) => Math.max(i - 1, 0));
              } else if (e.key === "Enter") {
                e.preventDefault();
                choose(items[at]);
              } else if (e.key === "Escape") onClose();
            }}
            placeholder="Search chats and documents, or type a command…"
            className="h-14 flex-1 bg-transparent text-[15px] outline-none placeholder:text-stone-400"
          />
          <kbd className="rounded border border-stone-200 px-1.5 text-[11px] text-stone-400">
            Esc
          </kbd>
        </div>
        <ul ref={list} className="max-h-[50vh] overflow-y-auto p-2">
          {items.length === 0 && (
            <li className="px-3 py-6 text-center text-sm text-stone-500">
              Nothing matches “{q}”.
            </li>
          )}
          {items.map((it, i) => (
            <li key={it.group + it.id}>
              {(i === 0 || items[i - 1].group !== it.group) && (
                <div className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-stone-400">
                  {it.group}
                </div>
              )}
              <button
                data-i={i}
                onMouseMove={() => setAt(i)}
                onClick={() => choose(it)}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm ${i === at ? "bg-indigo-50 text-indigo-900" : "text-stone-700"}`}
              >
                <Icon
                  name={it.icon}
                  className={`h-4 w-4 shrink-0 ${i === at ? "text-indigo-600" : "text-stone-400"}`}
                />
                <span className="min-w-0 flex-1 truncate">{it.label}</span>
                {it.hint && (
                  <span className="shrink-0 text-xs text-stone-400">
                    {it.hint}
                  </span>
                )}
                {i === at && (
                  <span className="shrink-0 text-xs text-indigo-500">↵</span>
                )}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
