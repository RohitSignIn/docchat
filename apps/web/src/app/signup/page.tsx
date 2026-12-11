import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthForm } from "@/components/AuthForm";

export const metadata: Metadata = {
  title: "Create your free account",
  description:
    "Create a DocChat account: upload PDFs, Word files and notes, and get answers with a source for every claim.",
  alternates: { canonical: "/signup" },
};

export default function Page() {
  return (
    <Suspense>
      <AuthForm mode="signup" />
    </Suspense>
  );
}
