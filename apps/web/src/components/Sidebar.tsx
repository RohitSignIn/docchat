"use client";

import { useState } from "react";
import { api, type Conversation } from "@/lib/api";
import { AccountMenu } from "./AccountMenu";
import { ActionsMenu, Icon, useUi, type IconName } from "./ui";

export type View = "chat" | "documents";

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

const kbd =
  "rounded border border-stone-200 bg-surface px-1 font-sans text-[10px] font-medium text-stone-400";

function NavItem({
  icon,
  label,
  active,
  collapsed,
  onClick,
  badge,
  hint,
}: {
  icon: IconName;
  label: string;
  active?: boolean;
  collapsed: boolean;
  onClick: () => void;
  badge?: number;
  hint?: string;
}) {
  return (
    <button
      onClick={onClick}
      title={collapsed ? label : undefined}
      aria-label={label}
      aria-current={active ? "page" : undefined}
      className={`group relative flex w-full items-center gap-3 rounded-lg text-sm transition focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
        collapsed ? "h-10 justify-center" : "px-2.5 py-2"
      } ${active ? "bg-surface font-medium text-stone-900 shadow-sm ring-1 ring-stone-200" : "text-stone-600 hover:bg-stone-200/60 hover:text-stone-900"}`}
    >
      <Icon
        name={icon}
        className={`h-[18px] w-[18px] shrink-0 ${active ? "text-indigo-600" : ""}`}
      />
      {!collapsed && <span className="flex-1 text-left">{label}</span>}
      {!collapsed && badge !== undefined && (
        <span className="rounded-full bg-stone-200 px-1.5 text-[11px] text-stone-600">
          {badge}
        </span>
      )}
      {!collapsed && hint && <kbd className={kbd}>{hint}</kbd>}
      {collapsed && (
        <span className="pointer-events-none absolute left-full z-40 ml-2 hidden whitespace-nowrap rounded-md bg-stone-900 px-2 py-1 text-xs text-white group-hover:block dark:bg-stone-300 dark:text-stone-900">
          {label}
          {hint ? ` · ${hint}` : ""}
        </span>
      )}
    </button>
  );
}

export function Sidebar({
  collapsed,
  onToggle,
  view,
  setView,
  conversations,
  activeId,
  onSelectChat,
  onNewChat,
  refreshChats,
  docCount,
  email,
  onSearch,
  onSignOut,
  onAccountDeleted,
  onClose,
}: {
  collapsed: boolean;
  onToggle: () => void;
  view: View;
  setView: (v: View) => void;
  conversations: Conversation[];
  activeId: string | null;
  onSelectChat: (id: string) => void;
  onNewChat: () => void;
  refreshChats: () => Promise<void>;
  docCount: number;
  email: string;
  onSearch: () => void;
  onSignOut: () => void;
  onAccountDeleted: () => void;
  /** Present on small screens, where the sidebar is a drawer. */
  onClose?: () => void;
}) {
  const ui = useUi();
  const [showAll, setShowAll] = useState(false);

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
    await refreshChats();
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
    if (c.id === activeId) onNewChat();
    ui.toast("success", "Chat deleted.");
    await refreshChats();
  }

  const shown = showAll ? conversations : conversations.slice(0, 12);
  const mod =
    typeof navigator !== "undefined" && /Mac/.test(navigator.platform)
      ? "⌘"
      : "Ctrl";

  return (
    <div
      className={`flex h-full flex-col bg-stone-100/80 ${collapsed ? "w-[68px] items-center px-2" : "w-[272px] px-3"} py-3 transition-[width] duration-200`}
    >
      {/* brand + collapse */}
      <div
        className={`flex items-center ${collapsed ? "flex-col gap-2" : "gap-2.5 px-1"} pb-3`}
      >
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-sm">
          <Icon name="sparkle" />
        </div>
        {!collapsed && (
          <span className="flex-1 text-lg font-semibold tracking-tight text-indigo-700">
            DocChat
          </span>
        )}
        <button
          onClick={onClose ?? onToggle}
          title={
            onClose
              ? "Close"
              : collapsed
                ? `Expand sidebar (${mod}+B)`
                : `Collapse sidebar (${mod}+B)`
          }
          aria-label={
            onClose
              ? "Close sidebar"
              : collapsed
                ? "Expand sidebar"
                : "Collapse sidebar"
          }
          className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-200 hover:text-stone-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
        >
          <Icon name={onClose ? "x" : "panel"} className="h-[18px] w-[18px]" />
        </button>
      </div>

      {/* search */}
      {collapsed ? (
        <NavItem
          icon="search"
          label="Search"
          hint={`${mod} K`}
          collapsed
          onClick={onSearch}
        />
      ) : (
        <button
          onClick={onSearch}
          className="mb-3 flex w-full items-center gap-2 rounded-lg border border-stone-200 bg-surface px-2.5 py-2 text-sm text-stone-500 shadow-sm hover:border-stone-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
        >
          <Icon name="search" className="h-4 w-4" />
          <span className="flex-1 text-left">Search</span>
          <kbd className={kbd}>{mod} K</kbd>
        </button>
      )}

      <nav className={`space-y-0.5 ${collapsed ? "mt-1 w-full" : "w-full"}`}>
        <NavItem
          icon="plus"
          label="New chat"
          collapsed={collapsed}
          onClick={onNewChat}
          active={view === "chat" && !activeId}
        />
        <NavItem
          icon="doc"
          label="Documents"
          collapsed={collapsed}
          onClick={() => setView("documents")}
          active={view === "documents"}
          badge={docCount}
        />
      </nav>

      {!collapsed && (
        <>
          <div className="mx-1 mb-1 mt-5 flex items-center justify-between border-t border-stone-200 pt-4 text-[11px] font-semibold uppercase tracking-wider text-stone-400">
            Chats
            <span className="font-normal normal-case tracking-normal">
              {conversations.length}
            </span>
          </div>
          <ul className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1">
            {conversations.length === 0 && (
              <li className="px-2 py-2 text-sm text-stone-500">
                No chats yet. Ask a question to start one.
              </li>
            )}
            {shown.map((c, i) => (
              <li key={c.id}>
                {(i === 0 ||
                  group(shown[i - 1].updatedAt) !== group(c.updatedAt)) && (
                  <div className="px-2 pb-1 pt-2 text-[11px] font-medium text-stone-400">
                    {group(c.updatedAt)}
                  </div>
                )}
                <div
                  className={`group flex items-center rounded-lg text-sm ${
                    c.id === activeId && view === "chat"
                      ? "bg-surface text-stone-900 shadow-sm ring-1 ring-stone-200"
                      : "text-stone-700 hover:bg-stone-200/60"
                  }`}
                >
                  <button
                    className="min-w-0 flex-1 truncate px-2.5 py-1.5 text-left"
                    title={c.title}
                    onClick={() => onSelectChat(c.id)}
                  >
                    {c.title}
                  </button>
                  <div
                    className={`pr-1 ${c.id === activeId ? "" : "opacity-0 focus-within:opacity-100 group-hover:opacity-100"}`}
                  >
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
                </div>
              </li>
            ))}
            {conversations.length > 12 && (
              <li>
                <button
                  className="px-2.5 py-1.5 text-xs font-medium text-indigo-600 hover:underline"
                  onClick={() => setShowAll(!showAll)}
                >
                  {showAll ? "Show fewer" : `Show all ${conversations.length}`}
                </button>
              </li>
            )}
          </ul>
        </>
      )}
      {collapsed && <div className="flex-1" />}

      <div className={`pt-3 ${collapsed ? "w-full" : ""}`}>
        <AccountMenu
          email={email}
          compact={collapsed}
          onSignOut={onSignOut}
          onDeleted={onAccountDeleted}
        />
      </div>
    </div>
  );
}
