"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError, type AskResult, type Conversation, type Doc, type Message } from "@/lib/api";
import { DocumentsPanel } from "@/components/DocumentsPanel";
import { ConversationsPanel } from "@/components/ConversationsPanel";
import { ChatPanel } from "@/components/ChatPanel";
import { AccountMenu } from "@/components/AccountMenu";

export default function Home() {
  const router = useRouter();
  const [user, setUser] = useState<{ email: string } | null>(null);
  const [docs, setDocs] = useState<Doc[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null); // null = a new, unsaved chat
  const [messages, setMessages] = useState<Message[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [tab, setTab] = useState<"documents" | "chats">("documents");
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
    setActiveId(id);
    activeRef.current = id;
    void loadMessages(id);
  }

  function onAsked(r: AskResult) {
    if (activeRef.current !== r.conversation.id) {
      setActiveId(r.conversation.id);
      activeRef.current = r.conversation.id;
    }
    void refreshConversations();
  }

  async function logout() {
    await api("/auth/logout", { method: "POST" }).catch(() => {});
    router.replace("/login");
  }

  if (!user) return <div className="flex h-full items-center justify-center text-sm text-stone-500">Loading…</div>;

  const activeTitle = conversations.find((c) => c.id === activeId)?.title ?? "New chat";

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center justify-between border-b border-stone-200 bg-white px-4 py-3">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-stone-900 text-xs font-bold text-white">DC</div>
          <div className="font-semibold">
            DocChat <span className="hidden font-normal text-stone-500 sm:inline">· answers only from your documents</span>
          </div>
        </div>
        <AccountMenu email={user.email} onSignOut={() => void logout()} onDeleted={() => router.replace("/login")} />
      </header>
      <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[320px_1fr]">
        <div className="flex max-h-[45vh] min-h-0 flex-col border-r border-stone-200 bg-white md:max-h-none">
          <div className="flex border-b border-stone-200 text-sm">
            {(["documents", "chats"] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`flex-1 py-2.5 font-medium capitalize ${tab === t ? "border-b-2 border-stone-900 text-stone-900" : "text-stone-500 hover:text-stone-800"}`}
              >
                {t === "documents" ? `Documents (${docs.length})` : `Chats (${conversations.length})`}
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
                onNew={() => selectConversation(null)}
                refresh={refreshConversations}
              />
            )}
          </div>
        </div>
        <div className="flex min-h-0 flex-col">
          <div className="flex items-center justify-between border-b border-stone-200 bg-white px-4 py-2 text-sm">
            <span className="truncate font-medium text-stone-700">{activeTitle}</span>
            {activeId && (
              <button onClick={() => selectConversation(null)} className="shrink-0 text-xs text-stone-500 underline hover:text-stone-900">
                New chat
              </button>
            )}
          </div>
          <div className="min-h-0 flex-1">
            <ChatPanel
              conversationId={activeId}
              messages={messages}
              setMessages={setMessages}
              docs={docs}
              selected={selected}
              onAsked={onAsked}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
