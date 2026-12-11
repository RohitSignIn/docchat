"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { api } from "@/lib/api";
import {
  AuthLink,
  AuthShell,
  Field,
  FormError,
  StrengthMeter,
  SubmitButton,
} from "@/components/AuthShell";

function Reset() {
  const router = useRouter();
  const token = useSearchParams().get("token") ?? "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const errors = {
    password: password.length < 8 ? "Use at least 8 characters" : null,
    confirm: confirm !== password ? "Passwords don't match" : null,
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitted(true);
    if (errors.password || errors.confirm) return;
    setBusy(true);
    setError(null);
    try {
      await api("/auth/reset", {
        method: "POST",
        body: JSON.stringify({ token, password }),
      });
      setDone(true);
      setTimeout(() => router.replace("/"), 1500);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  if (!token)
    return (
      <AuthShell
        title="Reset link missing"
        subtitle="Open the link from your email again, or request a new one."
        footer={<AuthLink href="/login">Back to sign in</AuthLink>}
      >
        <AuthLink href="/forgot-password">Request a new reset link</AuthLink>
      </AuthShell>
    );
  if (done)
    return (
      <AuthShell
        title="Password updated"
        subtitle="You're signed in. Other devices have been signed out. Taking you to your documents…"
      >
        <div className="h-1 overflow-hidden rounded-full bg-stone-100">
          <div className="h-full w-1/2 animate-pulse rounded-full bg-indigo-500" />
        </div>
      </AuthShell>
    );

  return (
    <AuthShell
      title="Choose a new password"
      subtitle="After you reset it, every other device signed in to your account is signed out."
      footer={<AuthLink href="/login">Back to sign in</AuthLink>}
    >
      <form onSubmit={submit} noValidate className="space-y-4">
        <Field
          label="New password"
          type="password"
          value={password}
          onChange={setPassword}
          autoComplete="new-password"
          placeholder="Create a password"
          autoFocus
          error={submitted ? errors.password : null}
          hint={<StrengthMeter password={password} />}
        />
        <Field
          label="Confirm new password"
          type="password"
          value={confirm}
          onChange={setConfirm}
          autoComplete="new-password"
          placeholder="Re-enter your password"
          error={
            submitted || (confirm.length >= password.length && confirm)
              ? errors.confirm
              : null
          }
          hint={
            confirm && !errors.confirm ? (
              <span className="text-green-700">Passwords match ✓</span>
            ) : undefined
          }
        />
        {error && (
          <FormError>
            {error}{" "}
            <AuthLink href="/forgot-password">Request a new link</AuthLink>
          </FormError>
        )}
        <SubmitButton busy={busy}>
          {busy ? "Saving…" : "Reset password"}
        </SubmitButton>
      </form>
    </AuthShell>
  );
}

export default function Page() {
  return (
    <Suspense>
      <Reset />
    </Suspense>
  );
}
