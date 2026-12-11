"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api";
import {
  AuthLink,
  AuthShell,
  EMAIL_RE,
  Field,
  FormError,
  GOOGLE_ERRORS,
  GoogleButton,
  StrengthMeter,
  SubmitButton,
  useProviders,
} from "./AuthShell";

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const router = useRouter();
  const params = useSearchParams();
  const providers = useProviders();
  const isSignup = mode === "signup";
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(
    params.get("error")
      ? (GOOGLE_ERRORS[params.get("error")!] ??
          "Sign-in failed. Please try again.")
      : null,
  );
  const [busy, setBusy] = useState(false);

  // Empty fields are only flagged when the user tries to submit; leaving a field blank
  // and moving on isn't a mistake. Typed-but-invalid values are flagged once the field loses focus.
  const values: Record<string, string> = { email, password, confirm };
  const show = (f: string) => submitted || (touched[f] && values[f].length > 0);
  const errors = {
    email: !email
      ? "Enter your email address"
      : !EMAIL_RE.test(email.trim())
        ? "Enter a valid email address, like you@example.com"
        : null,
    password: !password
      ? "Enter your password"
      : isSignup && password.length < 8
        ? "Use at least 8 characters"
        : null,
    confirm: isSignup
      ? !confirm
        ? "Re-enter your password"
        : confirm !== password
          ? "Passwords don't match"
          : null
      : null,
  };
  const valid = !errors.email && !errors.password && !errors.confirm;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitted(true);
    if (!valid) return;
    setBusy(true);
    setError(null);
    try {
      await api(`/auth/${mode}`, {
        method: "POST",
        body: JSON.stringify(
          isSignup
            ? { email: email.trim(), password, name: name.trim() || undefined }
            : { email: email.trim(), password },
        ),
      });
      router.replace("/");
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  const blur = (f: string) => () => setTouched((t) => ({ ...t, [f]: true }));

  return (
    <AuthShell
      title={isSignup ? "Create your DocChat account" : "Welcome back"}
      subtitle={
        isSignup
          ? "Start chatting with your documents, with a source for every answer."
          : "Sign in to continue exploring your documents and conversations."
      }
      footer={
        isSignup ? (
          <>
            Already have an account? <AuthLink href="/login">Sign in</AuthLink>
          </>
        ) : (
          <>
            Don&apos;t have an account?{" "}
            <AuthLink href="/signup">Create one</AuthLink>
          </>
        )
      }
    >
      <GoogleButton
        providers={providers}
        label={isSignup ? "Sign up with Google" : "Continue with Google"}
      />
      <form onSubmit={submit} noValidate className="space-y-4">
        {isSignup && (
          <Field
            label="Full name"
            value={name}
            onChange={setName}
            autoComplete="name"
            placeholder="Enter your full name"
            autoFocus
            hint="Optional. Used to greet you."
          />
        )}
        <Field
          label="Email address"
          type="email"
          value={email}
          onChange={setEmail}
          onBlur={blur("email")}
          autoComplete="email"
          placeholder="you@example.com"
          autoFocus={!isSignup}
          error={show("email") ? errors.email : null}
        />
        <Field
          label="Password"
          type="password"
          value={password}
          onChange={setPassword}
          onBlur={blur("password")}
          autoComplete={isSignup ? "new-password" : "current-password"}
          placeholder={isSignup ? "Create a password" : "Enter your password"}
          error={show("password") ? errors.password : null}
          hint={isSignup ? <StrengthMeter password={password} /> : undefined}
          right={
            !isSignup && (
              <AuthLink
                href={`/forgot-password${email && EMAIL_RE.test(email) ? `?email=${encodeURIComponent(email.trim())}` : ""}`}
              >
                <span className="text-xs">Forgot password?</span>
              </AuthLink>
            )
          }
        />
        {isSignup && (
          <Field
            label="Confirm password"
            type="password"
            value={confirm}
            onChange={setConfirm}
            onBlur={blur("confirm")}
            autoComplete="new-password"
            placeholder="Re-enter your password"
            error={
              show("confirm") ||
              (confirm.length >= password.length && confirm.length > 0)
                ? errors.confirm
                : null
            }
            hint={
              !errors.confirm && confirm ? (
                <span className="text-green-700">Passwords match ✓</span>
              ) : undefined
            }
          />
        )}
        {error && <FormError>{error}</FormError>}
        <SubmitButton busy={busy}>
          {busy
            ? isSignup
              ? "Creating account…"
              : "Signing in…"
            : isSignup
              ? "Create account"
              : "Sign in"}
        </SubmitButton>
      </form>
    </AuthShell>
  );
}
