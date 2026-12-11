import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthForm } from "@/components/AuthForm";

export const metadata: Metadata = {
  title: "Sign in",
  description:
    "Sign in to DocChat to ask questions about your documents and get answers that cite their sources.",
  alternates: { canonical: "/login" },
};

export default function Page() {
  return (
    <Suspense>
      <AuthForm mode="login" />
    </Suspense>
  );
}
