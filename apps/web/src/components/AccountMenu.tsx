"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { Icon, useUi } from "./ui";

/** Avatar button in the header: shows who is signed in, sign out, and delete account. */
export function AccountMenu({ email, onSignOut, onDeleted }: { email: string; onSignOut: () => void; onDeleted: () => void }) {
  const ui = useUi();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function deleteAccount() {
    setOpen(false);
    const ok = await ui.confirm({
      title: "Delete your account?",
      body: (
        <>
          Your account, every document and version, the search index and all chats are permanently deleted.
          <strong className="mt-2 block text-stone-800">This can&apos;t be undone.</strong>
        </>
      ),
      confirmLabel: "Delete account",
      danger: true,
    });
    if (!ok) return;
    try {
      await api("/auth/account", { method: "DELETE" });
      onDeleted();
    } catch (e) {
      ui.toast("error", (e as Error).message);
    }
  }

  return (
    <div className="relative" ref={ref}>
      <button
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={`flex items-center gap-2 rounded-full py-1 pl-1 pr-3 text-sm text-stone-700 ring-1 ring-stone-200 hover:bg-stone-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-stone-900 ${open ? "bg-stone-100" : ""}`}
      >
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-stone-200 text-xs font-semibold uppercase text-stone-700">{email[0]}</span>
        <span className="hidden max-w-48 truncate sm:inline">{email}</span>
        <svg viewBox="0 0 20 20" className="h-4 w-4 text-stone-400" fill="currentColor" aria-hidden>
          <path d="M5.3 7.3a1 1 0 0 1 1.4 0L10 10.6l3.3-3.3a1 1 0 1 1 1.4 1.4l-4 4a1 1 0 0 1-1.4 0l-4-4a1 1 0 0 1 0-1.4Z" />
        </svg>
      </button>
      {open && (
        <div role="menu" className="absolute right-0 z-30 mt-2 w-64 overflow-hidden rounded-xl border border-stone-200 bg-white shadow-lg">
          <div className="border-b border-stone-100 px-4 py-3">
            <div className="text-xs text-stone-500">Signed in as</div>
            <div className="truncate text-sm font-medium text-stone-900">{email}</div>
          </div>
          <div className="py-1">
            <button
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onSignOut();
              }}
              className="flex w-full items-center gap-2.5 px-4 py-2 text-left text-sm text-stone-700 hover:bg-stone-100"
            >
              <Icon name="logout" /> Sign out
            </button>
            <button role="menuitem" onClick={() => void deleteAccount()} className="flex w-full items-center gap-2.5 px-4 py-2 text-left text-sm text-red-600 hover:bg-red-50">
              <Icon name="trash" /> Delete account…
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
