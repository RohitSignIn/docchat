"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { Icon, useUi } from "./ui";

/** User card at the foot of the sidebar: who is signed in, sign out, and delete account. */
export function AccountMenu({
  email,
  onSignOut,
  onDeleted,
  compact = false,
}: {
  email: string;
  onSignOut: () => void;
  onDeleted: () => void;
  compact?: boolean;
}) {
  const ui = useUi();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) =>
      !ref.current?.contains(e.target as Node) && setOpen(false);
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
          Your account, every document and version, the search index and all
          chats are permanently deleted.
          <strong className="mt-2 block text-stone-800">
            This can&apos;t be undone.
          </strong>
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
        title={compact ? email : undefined}
        className={`flex w-full items-center gap-2.5 rounded-xl text-left hover:bg-stone-200/60 ${compact ? "justify-center p-1" : "p-2"} focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${open ? "bg-stone-200/60" : ""}`}
      >
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-sm font-semibold uppercase text-indigo-700">
          {email[0]}
        </span>
        {!compact && (
          <>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium text-stone-900">
                {email.split("@")[0]}
              </span>
              <span className="block truncate text-xs text-stone-500">
                {email}
              </span>
            </span>
            <Icon name="dots" className="h-4 w-4 text-stone-400" />
          </>
        )}
      </button>
      {open && (
        <div
          role="menu"
          className={`absolute z-40 w-64 ${compact ? "bottom-0 left-full ml-2" : "bottom-full left-0 mb-2"} overflow-hidden rounded-xl border border-stone-200 bg-white py-1 shadow-lg`}
        >
          <div className="border-b border-stone-100 px-4 py-2.5">
            <div className="text-xs text-stone-500">Signed in as</div>
            <div className="truncate text-sm font-medium text-stone-900">
              {email}
            </div>
          </div>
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
          <button
            role="menuitem"
            onClick={() => void deleteAccount()}
            className="flex w-full items-center gap-2.5 px-4 py-2 text-left text-sm text-red-600 hover:bg-red-50"
          >
            <Icon name="trash" /> Delete account…
          </button>
        </div>
      )}
    </div>
  );
}
