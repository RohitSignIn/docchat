"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError, type AskResult, type Conversation, type Doc, type Message } from "@/lib/api";
import { DocumentsPanel } from "@/components/DocumentsPanel";
import { ConversationsPanel } from "@/components/ConversationsPanel";
import { ChatPanel } from "@/components/ChatPanel";
import { AccountMenu } from "@/components/AccountMenu";
import { Button, Icon } from "@/components/ui";

export default function Home() {
  const router = useRouter();
  const [user, setUser] = useState<{ email: string } | null>(null);
  const [docs, setDocs] = useState<Doc[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null); // null = a new, unsaved chat
  const [messages, setMessages] = useState<Message[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [tab, setTab] = useState<"documents" | "chats">("documents");
  const [drawer, setDrawer] = useState(false); // sidebar on small screens
  // Mirrors activeId for async callbacks; always updated together with setActiveId.
  const activeRef = useRef<string | null>(null);

  const onAuthError = useCallback(
    (e: unknown) => {
      if (e instanceof ApiError && e.status === 401) router.replace("/login");
      else console.error(e);
    },
    [router],
  );

  const refreshDocs = useCallback(async () => {
    try {
      setDocs((await api<{ documents: Doc[] }>("/documents")).documents);
    } catch (e) {
      onAuthError(e);
    }
  }, [onAuthError]);

  const refreshConversations = useCallback(async () => {
    try {
      setConversations((await api<{ conversations: Conversation[] }>("/chat/conversations")).conversations);
    } catch (e) {
      onAuthError(e);
    }
  }, [onAuthError]);

  const loadMessages = useCallback(
    async (id: string | null) => {
      if (!id) return setMessages([]);
      try {
        const r = await api<{ messages: Message[] }>(`/chat/conversations/${id}/messages`);
        if (activeRef.current === id) setMessages(r.messages);
      } catch (e) {
        if (e instanceof ApiError && e.status === 404) {
          activeRef.current = null;
          setActiveId(null);
        }
        else onAuthError(e);
      }
    },
    [onAuthError],
  );

  useEffect(() => {
    (async () => {
      try {
        const me = await api<{ user: { email: string } }>("/auth/me");
        setUser(me.user);
        await Promise.all([refreshDocs(), refreshConversations()]);
      } catch (e) {
        onAuthError(e);
      }
    })();
  }, [refreshDocs, refreshConversations, onAuthError]);

  // Poll while anything is indexing.
  const indexing = docs.some((d) => d.latest?.status === "processing");
  useEffect(() => {
    if (!indexing) return;
    const t = setInterval(() => void refreshDocs(), 2000);
    return () => clearInterval(t);
  }, [indexing, refreshDocs]);

  // Deleting a document deletes chat answers that cited it: re-sync the open chat and the list.
  const docIds = docs.map((d) => d.id).join(",");
  useEffect(() => {
    if (!user) return;
    void loadMessages(activeRef.current);
    void refreshConversations();
  }, [docIds, user, loadMessages, refreshConversations]);

  function selectConversation(id: string | null) {
    setDrawer(false);
    setActiveId(id);
    activeRef.current = id;
    void loadMessages(id);
  }

  function onAsked(r: AskResult | null) {
    if (r && activeRef.current !== r.conversation.id) {
      setActiveId(r.conversation.id);
      activeRef.current = r.conversation.id;
    }
    void refreshConversations();
  }

  async function logout() {
    await api("/auth/logout", { method: "POST" }).catch(() => {});
    router.replace("/login");
  }

  if (!user)
    return (
      <div className="flex h-full items-center justify-center gap-2 text-sm text-stone-500">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-stone-300 border-t-indigo-600" /> Loading your workspace…
      </div>
    );

  const active = conversations.find((c) => c.id === activeId);
  const readyCount = docs.filter((d) => d.current).length;

  const sidebar = (
    <div className="flex h-full min-h-0 flex-col bg-white">
      <div className="flex items-center gap-2.5 px-4 pb-3 pt-4">
        <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
          <Icon name="sparkle" />
        </div>
        <div className="leading-tight">
          <div className="text-[15px] font-semibold text-stone-900">DocChat</div>
          <div className="text-[11px] text-stone-500">Answers only from your documents</div>
        </div>
        <button className="ml-auto rounded-md p-1 text-stone-500 hover:bg-stone-100 md:hidden" aria-label="Close sidebar" onClick={() => setDrawer(false)}>
          <Icon name="x" />
        </button>
      </div>
      <div className="px-4 pb-3">
        <Button variant="primary" icon="plus" className="w-full" onClick={() => selectConversation(null)}>
          New chat
        </Button>
      </div>
      <div className="mx-4 mb-1 grid grid-cols-2 gap-1 rounded-xl bg-stone-100 p-1 text-sm" role="tablist">
        {(["documents", "chats"] as const).map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 font-medium transition ${
              tab === t ? "bg-white text-stone-900 shadow-sm" : "text-stone-500 hover:text-stone-800"
            }`}
          >
            <Icon name={t === "documents" ? "doc" : "chat"} className="h-4 w-4" />
            {t === "documents" ? "Documents" : "Chats"}
            <span className={`rounded-full px-1.5 text-[11px] ${tab === t ? "bg-indigo-50 text-indigo-700" : "bg-stone-200 text-stone-600"}`}>
              {t === "documents" ? docs.length : conversations.length}
            </span>
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1">
        {tab === "documents" ? (
          <DocumentsPanel docs={docs} refresh={refreshDocs} selected={selected} setSelected={setSelected} />
        ) : (
          <ConversationsPanel
            conversations={conversations}
            activeId={activeId}
            onSelect={(id) => selectConversation(id)}
            refresh={refreshConversations}
            onNew={() => selectConversation(null)}
          />
        )}
      </div>
      <div className="border-t border-stone-200 p-3">
        <AccountMenu email={user.email} onSignOut={() => void logout()} onDeleted={() => router.replace("/login")} />
      </div>
    </div>
  );

  return (
    <div className="flex h-full">
      <aside className="hidden w-[288px] shrink-0 border-r border-stone-200 md:block">{sidebar}</aside>
      {drawer && (
        <div className="fixed inset-0 z-40 md:hidden">
          <div className="absolute inset-0 bg-stone-900/40" onClick={() => setDrawer(false)} />
          <aside className="absolute inset-y-0 left-0 w-[86%] max-w-[320px] shadow-xl">{sidebar}</aside>
        </div>
      )}
      <main className="flex min-w-0 flex-1 flex-col bg-stone-50">
        <header className="flex h-14 shrink-0 items-center gap-3 border-b border-stone-200 bg-white px-4">
          <button className="rounded-md p-1.5 text-stone-600 hover:bg-stone-100 md:hidden" aria-label="Open sidebar" onClick={() => setDrawer(true)}>
            <Icon name="menu" />
          </button>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold text-stone-900">{active?.title ?? "New chat"}</div>
            <div className="truncate text-xs text-stone-500">
              {selected.size
                ? `Limited to ${selected.size} selected document${selected.size === 1 ? "" : "s"}`
                : `Searching ${readyCount} document${readyCount === 1 ? "" : "s"}`}
              {active ? ` · ${Math.ceil(active.messageCount / 2)} question${Math.ceil(active.messageCount / 2) === 1 ? "" : "s"}` : ""}
            </div>
          </div>
          {activeId && (
            <Button size="sm" icon="plus" onClick={() => selectConversation(null)}>
              New chat
            </Button>
          )}
        </header>
        <div className="min-h-0 flex-1">
          <ChatPanel
            conversationId={activeId}
            messages={messages}
            setMessages={setMessages}
            docs={docs}
            selected={selected}
            setSelected={setSelected}
            onAsked={onAsked}
          />
        </div>
      </main>
    </div>
  );
}
