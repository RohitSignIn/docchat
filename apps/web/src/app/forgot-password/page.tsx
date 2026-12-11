"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { api } from "@/lib/api";
import {
  AuthLink,
  AuthShell,
  EMAIL_RE,
  Field,
  FormError,
  SubmitButton,
  useProviders,
} from "@/components/AuthShell";

function Forgot() {
  const params = useSearchParams();
  const providers = useProviders();
  const [email, setEmail] = useState(params.get("email") ?? "");
  const [submitted, setSubmitted] = useState(false);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const invalid = !EMAIL_RE.test(email.trim())
    ? "Enter a valid email address, like you@example.com"
    : null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitted(true);
    if (invalid) return;
    setBusy(true);
    setError(null);
    try {
      await api("/auth/forgot", {
        method: "POST",
        body: JSON.stringify({ email: email.trim() }),
      });
      setSent(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (sent)
    return (
      <AuthShell
        title="Check your email"
        subtitle="If an account exists for that address, we've sent a link to reset your password."
        footer={<AuthLink href="/login">Back to sign in</AuthLink>}
      >
        <div className="rounded-xl bg-indigo-50 px-4 py-4 text-sm text-indigo-900 ring-1 ring-indigo-200">
          <div className="font-semibold">Sent to {email.trim()}</div>
          <p className="mt-1 text-indigo-800">
            The link works once and expires in 30 minutes. Check your spam
            folder if it doesn&apos;t arrive in a few minutes.
          </p>
        </div>
        <button
          onClick={() => setSent(false)}
          className="mt-4 w-full text-center text-sm font-medium text-stone-600 hover:text-stone-900"
        >
          Use a different email or send again
        </button>
      </AuthShell>
    );

  return (
    <AuthShell
      title="Forgot your password?"
      subtitle="Enter your registered email address and we'll send you a password reset link."
      footer={<AuthLink href="/login">← Back to sign in</AuthLink>}
    >
      {providers && !providers.emailReset ? (
        <div className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200">
          Password reset emails aren&apos;t set up on this deployment yet. If
          you signed up with Google, use Continue with Google instead.
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="space-y-4">
          <Field
            label="Email address"
            type="email"
            value={email}
            onChange={setEmail}
            autoComplete="email"
            placeholder="you@example.com"
            autoFocus
            error={submitted ? invalid : null}
          />
          {error && <FormError>{error}</FormError>}
          <SubmitButton busy={busy}>
            {busy ? "Sending…" : "Send reset link"}
          </SubmitButton>
        </form>
      )}
    </AuthShell>
  );
}

export default function Page() {
  return (
    <Suspense>
      <Forgot />
    </Suspense>
  );
}
