"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

// ---------------------------------------------------------------- icons (inline, 16px, currentColor)

const paths = {
  dots: "M5 12h.01M12 12h.01M19 12h.01",
  pencil:
    "M16.86 3.49a2.1 2.1 0 1 1 2.97 2.97L7.5 18.79 3 20l1.21-4.5L16.86 3.49Z",
  upload: "M12 16V4m0 0-4 4m4-4 4 4M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2",
  trash:
    "M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3",
  history: "M3 12a9 9 0 1 0 3-6.7L3 8m0-5v5h5m4-1v5l3 3",
  info: "M12 16v-4m0-4h.01M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
  target:
    "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-5a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z",
  logout: "M15 17l5-5-5-5m5 5H9m4 9H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7",
  user: "M20 21a8 8 0 1 0-16 0M12 13a5 5 0 1 0 0-10 5 5 0 0 0 0 10Z",
  plus: "M12 5v14M5 12h14",
  doc: "M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Zm0 0v5h5",
  chat: "M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z",
  copy: "M8 8V5a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-3M5 8h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2Z",
  check: "M5 13l4 4L19 7",
  x: "M6 6l12 12M18 6 6 18",
  up: "M7 10v11M3 10h4l4-8a2 2 0 0 1 2 2v5h6a2 2 0 0 1 2 2.3l-1.4 7A2 2 0 0 1 17.6 21H7",
  down: "M17 14V3m4 11h-4l-4 8a2 2 0 0 1-2-2v-5H5a2 2 0 0 1-2-2.3l1.4-7A2 2 0 0 1 6.4 3H17",
  send: "M5 12h14m-6-6 6 6-6 6",
  menu: "M4 6h16M4 12h16M4 18h16",
  panel:
    "M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Zm5 0v14",
  book: "M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5Zm0 16a2 2 0 0 1 2-2h13",
  paperclip:
    "M21 11.5l-8.6 8.6a5 5 0 0 1-7.1-7.1l8.6-8.6a3.3 3.3 0 0 1 4.7 4.7l-8.6 8.6a1.7 1.7 0 0 1-2.4-2.4l7.9-7.9",
  external:
    "M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5",
  chevron: "M6 9l6 6 6-6",
  selector: "M8 9l4-4 4 4M16 15l-4 4-4-4",
  sun: "M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10ZM12 1.5v2M12 20.5v2M4.6 4.6 6 6M18 18l1.4 1.4M1.5 12h2M20.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4",
  moon: "M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11Z",
  monitor: "M3 4.5h18v12H3zM8 20.5h8M12 16.5v4",
  shield: "M12 3l7 3v5c0 4.5-3 8.5-7 10-4-1.5-7-5.5-7-10V6l7-3Z",
  table: "M3.5 5h17v14h-17zM3.5 10h17M3.5 14.5h17M9.5 10v9",
  github:
    "M9 19c-4 1.3-4-2-6-2.5M15 21v-3.5c0-1 .1-1.4-.5-2 2.8-.3 5.5-1.4 5.5-6a4.6 4.6 0 0 0-1.3-3.2 4.3 4.3 0 0 0-.1-3.2s-1.1-.3-3.5 1.3a12 12 0 0 0-6.2 0C6.5 2.8 5.4 3.1 5.4 3.1a4.3 4.3 0 0 0-.1 3.2A4.6 4.6 0 0 0 4 9.5c0 4.6 2.7 5.7 5.5 6-.6.6-.6 1.2-.5 2V21",
  search: "M21 21l-4.3-4.3M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Z",
  stop: "M7 7h10v10H7z",
  sparkle:
    "M12 3l1.9 5.6L19.5 10l-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.4L12 3Z",
  arrowUp: "M12 19V5m0 0-6 6m6-6 6 6",
  layers: "M12 3 3 8l9 5 9-5-9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5",
  retry:
    "M4 4v6h6M20 20v-6h-6M5.6 15a7 7 0 0 0 12.3 1.6M18.4 9A7 7 0 0 0 6.1 7.4",
} as const;
export type IconName = keyof typeof paths;

export function Icon({
  name,
  className = "h-4 w-4",
}: {
  name: IconName;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={name === "dots" ? 3 : 1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      <path d={paths[name]} />
    </svg>
  );
}

// ---------------------------------------------------------------- button

type Variant = "primary" | "secondary" | "ghost" | "danger";
const variants: Record<Variant, string> = {
  primary:
    "bg-indigo-600 text-white shadow-sm hover:bg-indigo-700 disabled:bg-indigo-300 active:scale-[0.97]",
  secondary:
    "border border-stone-200 bg-surface text-stone-800 shadow-sm hover:border-stone-300 hover:bg-stone-50",
  ghost: "text-stone-600 hover:bg-stone-100 hover:text-stone-900",
  danger: "bg-red-600 text-white hover:bg-red-700",
};

export function Button({
  variant = "secondary",
  size = "md",
  icon,
  className = "",
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: "sm" | "md";
  icon?: IconName;
}) {
  return (
    <button
      {...props}
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50 ${
        size === "sm" ? "px-2.5 py-1 text-xs" : "px-3.5 py-2 text-sm"
      } ${variants[variant]} ${className}`}
    >
      {icon && (
        <Icon
          name={icon}
          className={size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4"}
        />
      )}
      {children}
    </button>
  );
}

// ---------------------------------------------------------------- badge

const tones = {
  green: "bg-green-50 text-green-800 ring-green-200",
  blue: "bg-blue-50 text-blue-800 ring-blue-200",
  indigo: "bg-indigo-50 text-indigo-700 ring-indigo-200",
  red: "bg-red-50 text-red-800 ring-red-200",
  amber: "bg-amber-50 text-amber-900 ring-amber-200",
  gray: "bg-stone-100 text-stone-700 ring-stone-200",
};
export function Badge({
  tone = "gray",
  children,
  pulse,
}: {
  tone?: keyof typeof tones;
  children: ReactNode;
  pulse?: boolean;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${tones[tone]}`}
    >
      {pulse && (
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-current" />
      )}
      {children}
    </span>
  );
}

// ---------------------------------------------------------------- dropdown menu

export interface MenuItem {
  label: string;
  icon?: IconName;
  onSelect: () => void;
  danger?: boolean;
  disabled?: boolean;
}

/** A "⋯" button that opens a list of actions. Closes on outside click, Escape, or selection. */
export function ActionsMenu({
  items,
  label = "Actions",
  align = "right",
}: {
  items: MenuItem[];
  label?: string;
  align?: "left" | "right";
}) {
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
  return (
    <div className="relative" ref={ref}>
      <button
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        title={label}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((o) => !o);
        }}
        className={`rounded-md p-1 text-stone-500 hover:bg-stone-200 hover:text-stone-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-stone-900 ${open ? "bg-stone-200 text-stone-900" : ""}`}
      >
        <Icon name="dots" />
      </button>
      {open && (
        <div
          role="menu"
          className={`absolute z-30 mt-1 min-w-48 animate-scale-in overflow-hidden rounded-xl border border-stone-200 bg-surface py-1 shadow-lg ${align === "right" ? "right-0 origin-top-right" : "left-0 origin-top-left"}`}
        >
          {items.map((it) => (
            <button
              key={it.label}
              role="menuitem"
              disabled={it.disabled}
              onClick={(e) => {
                e.stopPropagation();
                setOpen(false);
                it.onSelect();
              }}
              className={`flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm disabled:opacity-40 ${
                it.danger
                  ? "text-red-600 hover:bg-red-50"
                  : "text-stone-700 hover:bg-stone-100"
              }`}
            >
              {it.icon && <Icon name={it.icon} />}
              {it.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- dialogs + toasts (one provider)

interface ConfirmOpts {
  title: string;
  body?: ReactNode;
  confirmLabel?: string;
  danger?: boolean;
}
interface PromptOpts {
  title: string;
  label: string;
  initial?: string;
  confirmLabel?: string;
  maxLength?: number;
}
type Toast = { id: number; kind: "success" | "error" | "info"; text: string };
type DialogState =
  | ({ kind: "confirm"; resolve: (v: boolean) => void } & ConfirmOpts)
  | ({ kind: "prompt"; resolve: (v: string | null) => void } & PromptOpts);

interface UiApi {
  confirm: (o: ConfirmOpts) => Promise<boolean>;
  prompt: (o: PromptOpts) => Promise<string | null>;
  toast: (kind: Toast["kind"], text: string) => void;
}
const UiContext = createContext<UiApi | null>(null);
export const useUi = () => {
  const ui = useContext(UiContext);
  if (!ui) throw new Error("useUi outside UiProvider");
  return ui;
};

export function UiProvider({ children }: { children: ReactNode }) {
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [value, setValue] = useState("");

  const confirm = useCallback(
    (o: ConfirmOpts) =>
      new Promise<boolean>((resolve) =>
        setDialog({ kind: "confirm", resolve, ...o }),
      ),
    [],
  );
  const prompt = useCallback(
    (o: PromptOpts) =>
      new Promise<string | null>((resolve) => {
        setValue(o.initial ?? "");
        setDialog({ kind: "prompt", resolve, ...o });
      }),
    [],
  );
  const toast = useCallback((kind: Toast["kind"], text: string) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, kind, text }]);
    setTimeout(
      () => setToasts((t) => t.filter((x) => x.id !== id)),
      kind === "error" ? 7000 : 4500,
    );
  }, []);

  const close = (result: boolean) => {
    if (!dialog) return;
    if (dialog.kind === "confirm") dialog.resolve(result);
    else dialog.resolve(result && value.trim() ? value.trim() : null);
    setDialog(null);
  };

  useEffect(() => {
    if (!dialog) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

  return (
    <UiContext.Provider value={{ confirm, prompt, toast }}>
      {children}

      {dialog && (
        <div
          className="fixed inset-0 z-50 flex animate-fade-in items-center justify-center bg-black/40 p-4"
          onMouseDown={() => close(false)}
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby="dialog-title"
            onMouseDown={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              close(true);
            }}
            className="w-full max-w-md animate-scale-in rounded-2xl bg-surface p-6 shadow-xl"
          >
            <h2
              id="dialog-title"
              className="text-base font-semibold text-stone-900"
            >
              {dialog.title}
            </h2>
            {dialog.kind === "confirm" && dialog.body && (
              <div className="mt-2 text-sm text-stone-600">{dialog.body}</div>
            )}
            {dialog.kind === "prompt" && (
              <label className="mt-3 block text-sm">
                <span className="text-stone-600">{dialog.label}</span>
                <input
                  autoFocus
                  value={value}
                  maxLength={dialog.maxLength ?? 200}
                  onChange={(e) => setValue(e.target.value)}
                  onFocus={(e) => {
                    // select the name without its extension, like a file manager
                    const dot = e.target.value.lastIndexOf(".");
                    e.target.setSelectionRange(
                      0,
                      dot > 0 ? dot : e.target.value.length,
                    );
                  }}
                  className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                />
              </label>
            )}
            <div className="mt-6 flex justify-end gap-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => close(false)}
              >
                Cancel
              </Button>
              <Button
                autoFocus={dialog.kind === "confirm"}
                type="submit"
                variant={
                  dialog.kind === "confirm" && dialog.danger
                    ? "danger"
                    : "primary"
                }
                disabled={dialog.kind === "prompt" && !value.trim()}
              >
                {dialog.confirmLabel ??
                  (dialog.kind === "confirm" ? "Confirm" : "Save")}
              </Button>
            </div>
          </form>
        </div>
      )}

      <div
        aria-live="polite"
        className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-80 flex-col gap-2"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto flex animate-toast-in items-start gap-2 rounded-xl px-4 py-3 text-sm shadow-lg ring-1 ${
              t.kind === "error"
                ? "bg-red-50 text-red-800 ring-red-200"
                : t.kind === "success"
                  ? "bg-surface text-stone-800 ring-stone-200"
                  : "bg-surface text-stone-800 ring-stone-200"
            }`}
          >
            <Icon
              name={
                t.kind === "error"
                  ? "x"
                  : t.kind === "success"
                    ? "check"
                    : "info"
              }
              className={`mt-0.5 h-4 w-4 shrink-0 ${t.kind === "success" ? "text-green-600" : ""}`}
            />
            <span className="flex-1">{t.text}</span>
            <button
              aria-label="Dismiss"
              onClick={() =>
                setToasts((all) => all.filter((x) => x.id !== t.id))
              }
              className="text-stone-400 hover:text-stone-700"
            >
              <Icon name="x" className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </UiContext.Provider>
  );
}
