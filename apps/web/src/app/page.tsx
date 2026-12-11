"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api, ApiError, type Doc, type Message } from "@/lib/api";
import { DocumentsPanel } from "@/components/DocumentsPanel";
import { ChatPanel } from "@/components/ChatPanel";

export default function Home() {
  const router = useRouter();
  const [user, setUser] = useState<{ email: string } | null>(null);
  const [docs, setDocs] = useState<Doc[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());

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

  useEffect(() => {
    (async () => {
      try {
        const me = await api<{ user: { email: string } }>("/auth/me");
        setUser(me.user);
        await refreshDocs();
        setMessages((await api<{ messages: Message[] }>("/chat/messages")).messages);
      } catch (e) {
        onAuthError(e);
      }
    })();
  }, [refreshDocs, onAuthError]);

  // Poll while anything is indexing.
  const indexing = docs.some((d) => d.latest?.status === "processing");
  useEffect(() => {
    if (!indexing) return;
    const t = setInterval(() => void refreshDocs(), 2000);
    return () => clearInterval(t);
  }, [indexing, refreshDocs]);

  // Deleting a document can delete chat answers that cited it; re-sync the chat when docs change.
  const docIds = docs.map((d) => d.id).join(",");
  useEffect(() => {
    if (!user) return;
    api<{ messages: Message[] }>("/chat/messages")
      .then((r) => setMessages(r.messages))
      .catch(onAuthError);
  }, [docIds, user, onAuthError]);

  async function logout() {
    await api("/auth/logout", { method: "POST" }).catch(() => {});
    router.replace("/login");
  }

  if (!user) return <div className="flex h-full items-center justify-center text-sm text-stone-500">Loading…</div>;

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center justify-between border-b border-stone-200 bg-white px-4 py-3">
        <div className="font-semibold">
          DocChat <span className="font-normal text-stone-500">· answers only from your documents</span>
        </div>
        <div className="flex items-center gap-3 text-sm text-stone-600">
          <span className="hidden sm:inline">{user.email}</span>
          <button onClick={() => void logout()} className="underline hover:text-stone-900">
            Sign out
          </button>
        </div>
      </header>
      <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[320px_1fr]">
        <div className="max-h-[40vh] min-h-0 md:max-h-none">
          <DocumentsPanel docs={docs} refresh={refreshDocs} selected={selected} setSelected={setSelected} />
        </div>
        <div className="min-h-0">
          <ChatPanel
            messages={messages}
            setMessages={setMessages}
            hasDocs={docs.some((d) => d.current)}
            selected={selected}
          />
        </div>
      </div>
    </div>
  );
}
