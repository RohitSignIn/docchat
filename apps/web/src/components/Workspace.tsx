"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  api,
  ApiError,
  type AskResult,
  type Citation,
  type Conversation,
  type Doc,
  type Message,
} from "@/lib/api";
import { ChatPanel } from "@/components/ChatPanel";
import { CommandPalette } from "@/components/CommandPalette";
import { DocumentsPage } from "@/components/DocumentsPage";
import { DocumentViewer, type ViewerTarget } from "@/components/DocumentViewer";
import { Sidebar, type View } from "@/components/Sidebar";
import { useDocActions } from "@/components/docActions";
import { Button, Icon } from "@/components/ui";

const COLLAPSE_KEY = "docchat.sidebar.collapsed";

export function Workspace() {
  const router = useRouter();
  const [user, setUser] = useState<{
    email: string;
    name?: string | null;
  } | null>(null);
  const [docs, setDocs] = useState<Doc[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null); // null = a new, unsaved chat
  const [messages, setMessages] = useState<Message[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [view, setView] = useState<View>("chat");
  const [collapsed, setCollapsed] = useState(
    () =>
      typeof window !== "undefined" &&
      localStorage.getItem(COLLAPSE_KEY) === "1",
  );
  const [drawer, setDrawer] = useState(false); // sidebar on small screens
  const [palette, setPalette] = useState(false);
  const [viewer, setViewer] = useState<ViewerTarget | null>(null);
  const [viewerWidth, setViewerWidth] = useState(460);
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
      setConversations(
        (await api<{ conversations: Conversation[] }>("/chat/conversations"))
          .conversations,
      );
    } catch (e) {
      onAuthError(e);
    }
  }, [onAuthError]);

  const loadMessages = useCallback(
    async (id: string | null) => {
      if (!id) return setMessages([]);
      try {
        const r = await api<{ messages: Message[] }>(
          `/chat/conversations/${id}/messages`,
        );
        if (activeRef.current === id) setMessages(r.messages);
      } catch (e) {
        if (e instanceof ApiError && e.status === 404) {
          activeRef.current = null;
          setActiveId(null);
        } else onAuthError(e);
      }
    },
    [onAuthError],
  );

  const actions = useDocActions(refreshDocs, (id) => {
    setSelected((s) => {
      const next = new Set(s);
      next.delete(id);
      return next;
    });
    setViewer((v) => (v?.documentId === id ? null : v));
  });

  useEffect(() => {
    (async () => {
      try {
        const me = await api<{ user: { email: string; name?: string | null } }>(
          "/auth/me",
        );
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

  const toggleSidebar = useCallback(() => {
    setCollapsed((c) => {
      localStorage.setItem(COLLAPSE_KEY, c ? "0" : "1");
      return !c;
    });
  }, []);

  const selectConversation = useCallback(
    (id: string | null) => {
      setDrawer(false);
      setView("chat");
      setActiveId(id);
      activeRef.current = id;
      void loadMessages(id);
    },
    [loadMessages],
  );

  // Keyboard: Ctrl/⌘+K search, Ctrl/⌘+B sidebar, Esc closes the document viewer.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPalette((p) => !p);
      } else if (mod && e.key.toLowerCase() === "b") {
        e.preventDefault();
        toggleSidebar();
      } else if (
        e.key === "Escape" &&
        !document.querySelector('[role="dialog"]')
      )
        setViewer(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [toggleSidebar]);

  function onAsked(r: AskResult | null) {
    if (r && activeRef.current !== r.conversation.id) {
      setActiveId(r.conversation.id);
      activeRef.current = r.conversation.id;
    }
    void refreshConversations();
  }

  const openDoc = useCallback((d: Doc) => {
    setDrawer(false);
    setViewer({ documentId: d.id });
  }, []);
  const openSource = (c: Citation) =>
    setViewer({ documentId: c.documentId, cite: c });
  const askOnly = (id: string) => {
    setSelected(new Set([id]));
    selectConversation(null);
  };

  async function logout() {
    await api("/auth/logout", { method: "POST" }).catch(() => {});
    router.replace("/login");
  }

  /** Drag the divider to resize the document viewer. */
  function startResize(e: React.PointerEvent) {
    e.preventDefault();
    const startX = e.clientX;
    const startW = viewerWidth;
    const move = (ev: PointerEvent) =>
      setViewerWidth(
        Math.min(
          Math.max(startW - (ev.clientX - startX), 320),
          Math.min(900, window.innerWidth - 480),
        ),
      );
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      document.body.style.cursor = "";
    };
    document.body.style.cursor = "col-resize";
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }

  if (!user)
    return (
      <div className="flex h-full items-center justify-center gap-2 text-sm text-stone-500">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-stone-300 border-t-indigo-600" />{" "}
        Loading your workspace…
      </div>
    );

  const name =
    user.name?.trim().split(/\s+/)[0] ||
    user.email.split("@")[0].split(/[._-]/)[0];
  const displayName = name.charAt(0).toUpperCase() + name.slice(1);
  const active = conversations.find((c) => c.id === activeId);
  const readyCount = docs.filter((d) => d.current).length;

  const sidebarProps = {
    view,
    setView: (v: View) => {
      setView(v);
      setDrawer(false);
    },
    conversations,
    activeId,
    onSelectChat: (id: string) => selectConversation(id),
    onNewChat: () => selectConversation(null),
    refreshChats: refreshConversations,
    docCount: docs.length,
    email: user.email,
    onSearch: () => {
      setDrawer(false);
      setPalette(true);
    },
    onSignOut: () => void logout(),
    onAccountDeleted: () => router.replace("/login"),
  };

  return (
    <div className="flex h-full bg-stone-100">
      {actions.fileInput}

      <aside className="hidden shrink-0 md:block">
        <Sidebar
          {...sidebarProps}
          collapsed={collapsed}
          onToggle={toggleSidebar}
        />
      </aside>
      {drawer && (
        <div className="fixed inset-0 z-40 md:hidden">
          <div
            className="absolute inset-0 animate-fade-in bg-black/40"
            onClick={() => setDrawer(false)}
          />
          <aside className="absolute inset-y-0 left-0 animate-[drawer-in_0.22s_cubic-bezier(0.2,0.7,0.2,1)_both] bg-stone-100 shadow-xl">
            <Sidebar
              {...sidebarProps}
              collapsed={false}
              onToggle={toggleSidebar}
              onClose={() => setDrawer(false)}
            />
          </aside>
        </div>
      )}

      {/* main card */}
      <main className="flex min-w-0 flex-1 flex-col overflow-hidden bg-surface md:my-2 md:mr-2 md:rounded-2xl md:border md:border-stone-200 md:shadow-sm">
        <header className="flex h-14 shrink-0 items-center gap-3 border-b border-stone-100 px-4 sm:px-5">
          <button
            className="rounded-lg p-1.5 text-stone-600 hover:bg-stone-100 md:hidden"
            aria-label="Open sidebar"
            onClick={() => setDrawer(true)}
          >
            <Icon name="menu" />
          </button>
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-[15px] font-semibold text-stone-900">
              {view === "documents"
                ? "Documents"
                : (active?.title ?? "New chat")}
            </h2>
            {view === "chat" && (
              <div className="truncate text-xs text-stone-500">
                {selected.size
                  ? `Searching ${selected.size} selected document${selected.size === 1 ? "" : "s"}`
                  : `Searching all ${readyCount} document${readyCount === 1 ? "" : "s"}`}
                {active
                  ? ` · ${Math.ceil(active.messageCount / 2)} question${Math.ceil(active.messageCount / 2) === 1 ? "" : "s"}`
                  : ""}
              </div>
            )}
          </div>
          {view === "documents" ? (
            <Button icon="chat" className="h-9 shrink-0" onClick={() => setView("chat")}>
              <span className="hidden sm:inline">Back to chat</span>
              <span className="sm:hidden">Chat</span>
            </Button>
          ) : (
            <Button
              icon="plus"
              className="h-9 shrink-0"
              title="New chat (start a fresh conversation)"
              aria-label="New chat"
              onClick={() => selectConversation(null)}
            >
              <span className="hidden sm:inline">New chat</span>
            </Button>
          )}
        </header>

        <div className="flex min-h-0 flex-1">
          <div className={`min-w-0 flex-1 ${viewer ? "hidden xl:block" : ""}`}>
            {view === "documents" ? (
              <DocumentsPage
                docs={docs}
                actions={actions}
                selected={selected}
                setSelected={setSelected}
                onOpen={openDoc}
                onAskOnly={(d) => askOnly(d.id)}
              />
            ) : (
              <ChatPanel
                conversationId={activeId}
                messages={messages}
                setMessages={setMessages}
                docs={docs}
                selected={selected}
                setSelected={setSelected}
                onAsked={onAsked}
                userName={displayName}
                onAttach={() => actions.pickFile(null)}
                onOpenSource={openSource}
              />
            )}
          </div>
          {viewer && (
            <>
              <div
                role="separator"
                aria-orientation="vertical"
                aria-label="Resize document viewer"
                onPointerDown={startResize}
                className="hidden w-1.5 shrink-0 cursor-col-resize bg-stone-100 transition hover:bg-indigo-200 xl:block"
              />
              <div
                // side by side only when there's room; the chat column keeps at least 440px
                className="min-w-0 flex-1 border-l border-stone-200 xl:max-w-[calc(100%-440px)] xl:flex-none"
              >
                <div
                  className="h-full xl:w-[var(--vw)] xl:max-w-full"
                  style={{ ["--vw" as string]: `${viewerWidth}px` }}
                >
                  <DocumentViewer
                    key={viewer.documentId + (viewer.cite?.n ?? "")}
                    target={viewer}
                    onClose={() => setViewer(null)}
                    onAsk={(id) => askOnly(id)}
                  />
                </div>
              </div>
            </>
          )}
        </div>
      </main>

      {palette && (
        <CommandPalette
          open
          onClose={() => setPalette(false)}
          conversations={conversations}
          docs={docs}
          onOpenChat={(id) => selectConversation(id)}
          onOpenDoc={openDoc}
          actions={[
            {
              label: "New chat",
              icon: "plus",
              run: () => selectConversation(null),
            },
            {
              label: "Upload documents",
              icon: "upload",
              run: () => actions.pickFile(null),
            },
            {
              label: "Go to documents",
              icon: "doc",
              run: () => setView("documents"),
            },
            {
              label: collapsed ? "Expand sidebar" : "Collapse sidebar",
              icon: "panel",
              hint: "Ctrl B",
              run: toggleSidebar,
            },
          ]}
        />
      )}
    </div>
  );
}
