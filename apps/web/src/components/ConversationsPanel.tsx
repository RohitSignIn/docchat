"use client";

import { useState } from "react";
import { api, type Conversation } from "@/lib/api";

function ago(iso: string) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return new Date(iso).toLocaleDateString();
}

export function ConversationsPanel({
  conversations,
  activeId,
  onSelect,
  onNew,
  refresh,
}: {
  conversations: Conversation[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onNew: () => void;
  refresh: () => Promise<void>;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const [title, setTitle] = useState("");

  async function rename(id: string) {
    if (title.trim()) await api(`/chat/conversations/${id}`, { method: "PATCH", body: JSON.stringify({ title: title.trim() }) }).catch(() => {});
    setEditing(null);
    await refresh();
  }

  async function remove(c: Conversation) {
    if (!window.confirm(`Delete the chat "${c.title}"? Its messages are permanently deleted.`)) return;
    await api(`/chat/conversations/${c.id}`, { method: "DELETE" }).catch(() => {});
    if (c.id === activeId) onNew();
    await refresh();
  }

  return (
    <div className="flex h-full flex-col">
      <div className="p-4">
        <button onClick={onNew} className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm font-medium hover:border-stone-900">
          + New chat
        </button>
      </div>
      <ul className="flex-1 space-y-0.5 overflow-y-auto px-2 pb-4">
        {conversations.length === 0 && <li className="px-2 text-sm text-stone-500">No chats yet. Ask a question to start one.</li>}
        {conversations.map((c) => (
          <li
            key={c.id}
            className={`group flex items-center gap-1 rounded-lg px-2 py-2 text-sm ${c.id === activeId ? "bg-stone-100" : "hover:bg-stone-50"}`}
          >
            {editing === c.id ? (
              <form
                className="flex-1"
                onSubmit={(e) => {
                  e.preventDefault();
                  void rename(c.id);
                }}
              >
                <input
                  autoFocus
                  value={title}
                  maxLength={120}
                  onChange={(e) => setTitle(e.target.value)}
                  onBlur={() => void rename(c.id)}
                  className="w-full rounded border border-stone-300 px-2 py-0.5 outline-none focus:border-stone-900"
                />
              </form>
            ) : (
              <button className="min-w-0 flex-1 text-left" onClick={() => onSelect(c.id)}>
                <div className="truncate font-medium">{c.title}</div>
                <div className="text-xs text-stone-500">
                  {ago(c.updatedAt)} · {Math.ceil(c.messageCount / 2)} question{c.messageCount === 2 ? "" : "s"}
                </div>
              </button>
            )}
            {editing !== c.id && (
              <div className="flex shrink-0 gap-1 text-xs opacity-60 group-hover:opacity-100">
                <button
                  title="Rename"
                  className="rounded px-1 hover:bg-stone-200"
                  onClick={() => {
                    setEditing(c.id);
                    setTitle(c.title);
                  }}
                >
                  ✎
                </button>
                <button title="Delete chat" className="rounded px-1 text-red-600 hover:bg-red-50" onClick={() => void remove(c)}>
                  ✕
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
