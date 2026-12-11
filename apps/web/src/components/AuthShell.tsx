"use client";

import Link from "next/link";
import { useEffect, useId, useState, type ReactNode } from "react";
import { Icon } from "./ui";

export interface Providers {
  google: boolean;
  emailReset: boolean;
  /** The canonical app address; Google sign-in starts there so its security cookie matches the return address. */
  appUrl?: string;
}

/** Which sign-in options are configured on this deployment (Google, reset emails). */
export function useProviders() {
  const [p, setP] = useState<Providers | null>(null);
  useEffect(() => {
    fetch("/api/auth/providers")
      .then((r) => r.json())
      .then(setP)
      .catch(() => setP({ google: false, emailReset: false }));
  }, []);
  return p;
}

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <main className="relative flex min-h-full items-center justify-center overflow-hidden bg-stone-100 px-4 py-10">
      {/* soft brand glow */}
      <div
        aria-hidden
        className="pointer-events-none absolute -top-40 left-1/2 h-[480px] w-[720px] -translate-x-1/2 rounded-full bg-indigo-200/40 blur-3xl"
      />
      <div className="relative w-full max-w-[400px]">
        <Link
          href="/"
          aria-label="DocChat home"
          className="mb-6 flex flex-col items-center rounded-2xl text-center focus:outline-none focus-visible:ring-4 focus-visible:ring-indigo-100"
        >
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-lg shadow-indigo-200">
            <Icon name="sparkle" className="h-5 w-5" />
          </div>
          <div className="mt-3 text-lg font-semibold tracking-tight text-stone-900">
            DocChat
          </div>
          <div className="text-xs text-stone-500">
            Your documents. Your answers.
          </div>
        </Link>
        <div className="rounded-2xl border border-stone-200 bg-surface p-7 shadow-[0_8px_30px_rgb(0,0,0,0.05)] sm:p-8">
          <h1 className="text-xl font-semibold tracking-tight text-stone-900">
            {title}
          </h1>
          <p className="mt-1.5 text-sm leading-6 text-stone-500">{subtitle}</p>
          <div className="mt-6">{children}</div>
        </div>
        {footer && (
          <div className="mt-5 text-center text-sm text-stone-600">
            {footer}
          </div>
        )}
        <p className="mt-6 flex items-center justify-center gap-1.5 text-center text-xs text-stone-500">
          <svg
            viewBox="0 0 24 24"
            className="h-3.5 w-3.5"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.8}
            aria-hidden
          >
            <path
              d="M12 3l7 3v5c0 4.5-3 8.5-7 10-4-1.5-7-5.5-7-10V6l7-3Z"
              strokeLinejoin="round"
            />
          </svg>
          Your documents are private and accessible only to you.
        </p>
        <p className="mt-2 text-center text-xs text-stone-400">
          Built by Bhagwan Singh for the ViralLens take-home ·{" "}
          <a
            href="https://github.com/RohitSignIn/docchat-virallens"
            target="_blank"
            rel="noreferrer"
            className="whitespace-nowrap font-medium text-stone-500 hover:text-stone-800 hover:underline"
          >
            Source on GitHub
          </a>
        </p>
      </div>
    </main>
  );
}

export function Field({
  label,
  type = "text",
  value,
  onChange,
  error,
  hint,
  autoComplete,
  placeholder,
  autoFocus,
  right,
  onBlur,
}: {
  label: string;
  type?: string;
  value: string;
  onChange: (v: string) => void;
  error?: string | null;
  hint?: ReactNode;
  autoComplete?: string;
  placeholder?: string;
  autoFocus?: boolean;
  right?: ReactNode;
  onBlur?: () => void;
}) {
  const id = useId();
  const [show, setShow] = useState(false);
  const isPassword = type === "password";
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between">
        <label htmlFor={id} className="text-sm font-medium text-stone-800">
          {label}
        </label>
        {right}
      </div>
      <div className="relative">
        <input
          id={id}
          type={isPassword && show ? "text" : type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
          autoComplete={autoComplete}
          placeholder={placeholder}
          autoFocus={autoFocus}
          aria-invalid={!!error}
          aria-describedby={error || hint ? `${id}-msg` : undefined}
          className={`h-11 w-full rounded-lg border bg-surface px-3 text-[15px] outline-none transition placeholder:text-stone-400 hover:border-stone-400 focus:ring-4 ${
            isPassword ? "pr-11" : ""
          } ${error ? "border-red-400 focus:border-red-500 focus:ring-red-100" : "border-stone-300 focus:border-indigo-500 focus:ring-indigo-100"}`}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setShow(!show)}
            aria-label={show ? "Hide password" : "Show password"}
            title={show ? "Hide password" : "Show password"}
            className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-lg text-stone-400 hover:text-stone-700 focus:outline-none focus-visible:text-indigo-600"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-[18px] w-[18px]"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.8}
              strokeLinecap="round"
              aria-hidden
            >
              {show ? (
                <path d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.4 5.2A9.7 9.7 0 0 1 12 5c5 0 8.5 4.2 9.5 7-.4 1.1-1.2 2.5-2.4 3.7M6.4 6.4C4.5 7.7 3.1 9.7 2.5 12c1 2.8 4.5 7 9.5 7 1.6 0 3-.4 4.3-1.1" />
              ) : (
                <>
                  <path d="M2.5 12C3.5 9.2 7 5 12 5s8.5 4.2 9.5 7c-1 2.8-4.5 7-9.5 7s-8.5-4.2-9.5-7Z" />
                  <circle cx="12" cy="12" r="3" />
                </>
              )}
            </svg>
          </button>
        )}
      </div>
      {(error || hint) && (
        <div
          id={`${id}-msg`}
          className={`mt-1.5 text-xs ${error ? "text-red-600" : "text-stone-500"}`}
        >
          {error ?? hint}
        </div>
      )}
    </div>
  );
}

export function SubmitButton({
  busy,
  disabled,
  children,
}: {
  busy: boolean;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      disabled={busy || disabled}
      className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 focus:outline-none focus-visible:ring-4 focus-visible:ring-indigo-200 disabled:cursor-not-allowed disabled:bg-indigo-300"
    >
      {busy && (
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
      )}
      {children}
    </button>
  );
}

export function FormError({ children }: { children: ReactNode }) {
  return (
    <div
      role="alert"
      className="flex items-start gap-2 rounded-lg bg-red-50 px-3 py-2.5 text-sm text-red-800 ring-1 ring-red-200"
    >
      <Icon name="x" className="mt-0.5 h-4 w-4 shrink-0" />
      <span>{children}</span>
    </div>
  );
}

/** "Continue with Google" plus an "or" divider; renders nothing until Google is configured. */
export function GoogleButton({
  providers,
  label = "Continue with Google",
}: {
  providers: Providers | null;
  label?: string;
}) {
  if (!providers?.google) return null;
  return (
    <>
      <a
        href={`${providers.appUrl ?? ""}/api/auth/google`}
        className="flex h-11 w-full items-center justify-center gap-2.5 rounded-lg border border-stone-300 bg-surface text-sm font-medium text-stone-800 transition hover:border-stone-400 hover:bg-stone-50 focus:outline-none focus-visible:ring-4 focus-visible:ring-indigo-100"
      >
        <svg viewBox="0 0 48 48" className="h-[18px] w-[18px]" aria-hidden>
          <path
            fill="#FFC107"
            d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"
          />
          <path
            fill="#FF3D00"
            d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
          />
          <path
            fill="#4CAF50"
            d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"
          />
          <path
            fill="#1976D2"
            d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"
          />
        </svg>
        {label}
      </a>
      <div className="my-5 flex items-center gap-3 text-xs text-stone-400">
        <span className="h-px flex-1 bg-stone-200" />
        or
        <span className="h-px flex-1 bg-stone-200" />
      </div>
    </>
  );
}

export function AuthLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      className="font-semibold text-indigo-600 hover:text-indigo-700 hover:underline"
    >
      {children}
    </Link>
  );
}

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** 0–4, from length and variety. Only a nudge: the server's rule is just 8+ characters. */
export function passwordStrength(p: string): { score: number; label: string } {
  if (!p) return { score: 0, label: "" };
  let score = 0;
  if (p.length >= 8) score++;
  if (p.length >= 12) score++;
  if (/[a-z]/.test(p) && /[A-Z]/.test(p)) score++;
  if (/\d/.test(p) && /[^A-Za-z0-9]/.test(p)) score++;
  if (p.length < 8) score = 0;
  return {
    score,
    label: ["Too short", "Weak", "Fair", "Good", "Strong"][score],
  };
}

export function StrengthMeter({ password }: { password: string }) {
  const { score, label } = passwordStrength(password);
  if (!password) return <>Use at least 8 characters.</>;
  const color = [
    "bg-red-500",
    "bg-orange-500",
    "bg-amber-500",
    "bg-lime-500",
    "bg-green-600",
  ][score];
  return (
    <span className="flex items-center gap-2">
      <span className="flex flex-1 gap-1">
        {[1, 2, 3, 4].map((i) => (
          <span
            key={i}
            className={`h-1 flex-1 rounded-full ${i <= Math.max(score, 1) && password ? color : "bg-stone-200"}`}
          />
        ))}
      </span>
      <span className="w-16 text-right">{label}</span>
    </span>
  );
}

export const GOOGLE_ERRORS: Record<string, string> = {
  google_unavailable: "Google sign-in isn't set up on this deployment yet.",
  google_state:
    "Google sign-in expired or was started in another tab. Please try again.",
  google_token: "Google didn't accept the sign-in. Please try again.",
  google_profile: "Couldn't read your Google profile. Please try again.",
  google_unverified:
    "Your Google email isn't verified, so we can't use it to sign in.",
  google_failed: "Google sign-in failed. Please try again.",
};
