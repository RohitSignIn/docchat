"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { Icon, useUi } from "./ui";
import { setThemePref, useThemePref, type ThemePref } from "@/lib/theme";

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

  const handle = email.split("@")[0];
  const name = handle.charAt(0).toUpperCase() + handle.slice(1);
  const avatar = (size: string) => (
    <span
      className={`flex ${size} shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 text-sm font-semibold uppercase text-white shadow-sm`}
    >
      {email[0]}
    </span>
  );

  // keyboard: arrows move between items, focus goes to the first item on open
  const onMenuKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const items = [
      ...e.currentTarget.querySelectorAll<HTMLButtonElement>(
        '[role="menuitem"]',
      ),
    ];
    const i = items.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === "ArrowDown") {
      e.preventDefault();
      items[(i + 1) % items.length]?.focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      items[(i - 1 + items.length) % items.length]?.focus();
    }
  };

  return (
    <div className="relative" ref={ref}>
      <button
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Account: ${email}`}
        onClick={() => setOpen((o) => !o)}
        title={compact ? email : undefined}
        className={`group flex w-full items-center gap-2.5 rounded-xl text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
          compact
            ? "justify-center p-1 hover:bg-stone-200/60"
            : `border bg-surface p-2 shadow-sm ${open ? "border-indigo-300 ring-4 ring-indigo-100" : "border-stone-200 hover:border-stone-300 hover:shadow"}`
        }`}
      >
        {avatar("h-9 w-9")}
        {!compact && (
          <>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold text-stone-900">
                {name}
              </span>
              <span className="block truncate text-xs text-stone-500">
                {email}
              </span>
            </span>
            <span
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition ${
                open
                  ? "bg-indigo-50 text-indigo-600"
                  : "text-stone-400 group-hover:bg-stone-100 group-hover:text-stone-700"
              }`}
            >
              <Icon name="selector" className="h-4 w-4" />
            </span>
          </>
        )}
      </button>
      {open && (
        <div
          role="menu"
          aria-label="Account"
          onKeyDown={onMenuKey}
          className={`absolute z-40 animate-scale-in overflow-hidden rounded-xl border border-stone-200 bg-surface p-1 shadow-xl ${
            compact
              ? "bottom-0 left-full ml-3 w-64 origin-bottom-left"
              : "bottom-full left-0 right-0 mb-2 origin-bottom"
          }`}
        >
          <div className="flex items-center gap-2.5 px-2.5 py-2.5">
            {avatar("h-8 w-8")}
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold text-stone-900">
                {name}
              </div>
              <div className="truncate text-xs text-stone-500">{email}</div>
            </div>
          </div>
          <div className="my-1 h-px bg-stone-100" />
          <ThemeSwitch />
          <div className="my-1 h-px bg-stone-100" />
          <button
            role="menuitem"
            autoFocus
            onClick={() => {
              setOpen(false);
              onSignOut();
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm text-stone-700 outline-none hover:bg-stone-100 focus:bg-stone-100"
          >
            <Icon name="logout" className="h-4 w-4 text-stone-500" /> Sign out
          </button>
          <div className="my-1 h-px bg-stone-100" />
          <button
            role="menuitem"
            onClick={() => void deleteAccount()}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm text-red-600 outline-none hover:bg-red-50 focus:bg-red-50"
          >
            <Icon name="trash" className="h-4 w-4" /> Delete account…
          </button>
        </div>
      )}
    </div>
  );
}

const THEMES: { value: ThemePref; label: string; icon: "monitor" | "sun" | "moon" }[] = [
  { value: "system", label: "System", icon: "monitor" },
  { value: "light", label: "Light", icon: "sun" },
  { value: "dark", label: "Dark", icon: "moon" },
];

/** Appearance: follow the browser preference (default), or force light or dark. */
function ThemeSwitch() {
  const pref = useThemePref();
  return (
    <div className="px-2.5 py-2">
      <div className="mb-1.5 text-xs font-medium text-stone-500">Appearance</div>
      <div
        role="radiogroup"
        aria-label="Appearance"
        className="grid grid-cols-3 gap-1 rounded-lg bg-stone-100 p-1"
      >
        {THEMES.map((t) => {
          const on = pref === t.value;
          return (
            <button
              key={t.value}
              role="radio"
              aria-checked={on}
              onClick={() => setThemePref(t.value)}
              className={`flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                on
                  ? "bg-surface text-stone-900 shadow-sm"
                  : "text-stone-500 hover:text-stone-800"
              }`}
            >
              <Icon name={t.icon} className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
