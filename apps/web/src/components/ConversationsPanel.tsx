"use client";

import { useState } from "react";
import { api, type Conversation } from "@/lib/api";
import { ActionsMenu, Icon, useUi } from "./ui";

function group(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diff =
    (today.getTime() -
      new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) /
    86400000;
  return diff <= 0
    ? "Today"
    : diff <= 1
      ? "Yesterday"
      : diff <= 7
        ? "Previous 7 days"
        : "Older";
}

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
  const ui = useUi();
  const [query, setQuery] = useState("");
  const visible = query
    ? conversations.filter((c) =>
        c.title.toLowerCase().includes(query.toLowerCase()),
      )
    : conversations;

  async function rename(c: Conversation) {
    const title = await ui.prompt({
      title: "Rename chat",
      label: "Title",
      initial: c.title,
      confirmLabel: "Rename",
      maxLength: 120,
    });
    if (!title || title === c.title) return;
    await api(`/chat/conversations/${c.id}`, {
      method: "PATCH",
      body: JSON.stringify({ title }),
    }).catch((e) => ui.toast("error", e.message));
    await refresh();
  }

  async function remove(c: Conversation) {
    const ok = await ui.confirm({
      title: `Delete "${c.title}"?`,
      body: "All questions and answers in this chat are permanently deleted. Your documents aren't affected.",
      confirmLabel: "Delete chat",
      danger: true,
    });
    if (!ok) return;
    await api(`/chat/conversations/${c.id}`, { method: "DELETE" }).catch((e) =>
      ui.toast("error", e.message),
    );
    if (c.id === activeId) onNew();
    ui.toast("success", "Chat deleted.");
    await refresh();
  }

  return (
    <div className="flex h-full flex-col">
      <div className="px-4 pb-2 pt-3">
        <label className="flex items-center gap-2 rounded-lg border border-stone-300 px-2.5 py-1.5 text-sm focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-100">
          <Icon name="search" className="h-4 w-4 text-stone-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search chats"
            aria-label="Search chats"
            className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-stone-400"
          />
        </label>
      </div>
      <ul className="flex-1 space-y-0.5 overflow-y-auto px-2 pb-4">
        {conversations.length === 0 && (
          <li className="px-4 py-8 text-center text-sm text-stone-500">
            <Icon name="chat" className="mx-auto h-8 w-8 text-stone-300" />
            <p className="mt-2">No chats yet.</p>
            <p className="text-xs">Ask a question to start one.</p>
          </li>
        )}
        {query && visible.length === 0 && (
          <li className="px-3 py-2 text-sm text-stone-500">
            No chats match “{query}”.
          </li>
        )}
        {visible.map((c, i) => (
          <li key={c.id} className="list-none">
            {(i === 0 ||
              group(visible[i - 1].updatedAt) !== group(c.updatedAt)) && (
              <div className="px-2 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wide text-stone-400">
                {group(c.updatedAt)}
              </div>
            )}
            <div
              key={c.id}
              className={`flex items-center gap-1 rounded-xl px-2 py-2 text-sm ${c.id === activeId ? "bg-indigo-50 ring-1 ring-indigo-200" : "hover:bg-stone-50"}`}
            >
              <button
                className="min-w-0 flex-1 px-1 text-left"
                onClick={() => onSelect(c.id)}
              >
                <div className="truncate font-medium text-stone-900">
                  {c.title}
                </div>
                <div className="text-xs text-stone-500">
                  {ago(c.updatedAt)} · {Math.ceil(c.messageCount / 2)} question
                  {Math.ceil(c.messageCount / 2) === 1 ? "" : "s"}
                </div>
              </button>
              <ActionsMenu
                label={`Actions for ${c.title}`}
                items={[
                  {
                    label: "Rename",
                    icon: "pencil",
                    onSelect: () => void rename(c),
                  },
                  {
                    label: "Delete…",
                    icon: "trash",
                    danger: true,
                    onSelect: () => void remove(c),
                  },
                ]}
              />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
