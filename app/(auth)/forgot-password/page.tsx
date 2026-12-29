"use client";

import Link from "next/link";
import { useState, useTransition } from "react";

import { requestPasswordReset } from "@/lib/actions/auth";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [pending, startTransition] = useTransition();

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const formData = new FormData(event.currentTarget);

    startTransition(async () => {
      const result = await requestPasswordReset(formData);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setEmail(String(formData.get("email") ?? ""));
      setSent(true);
    });
  }

  return (
    <div className="w-full max-w-sm">
      <div>
        <h1 className="text-ink">
          Forgot password
        </h1>
        <p className="mt-2 text-sm text-muted">
          Enter your email and we&apos;ll send a reset link.
        </p>

        {sent ? (
          <div className="mt-8 space-y-4">
            <p className="text-sm text-ink" role="status">
              If an account exists for <strong>{email}</strong>, a reset link
              is on its way. Check your inbox (and spam).
            </p>
            <Link
              href="/login"
              className="btn-secondary inline-flex w-full justify-center"
            >
              Back to sign in
            </Link>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="mt-8 space-y-4">
            <label className="block space-y-1.5">
              <span className="label">
                Email
              </span>
              <input
                name="email"
                type="email"
                required
                autoComplete="email"
                autoFocus
                className="field"
              />
            </label>

            {error ? (
              <p className="text-sm text-error" role="alert">
                {error}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={pending}
              className="btn-primary w-full"
            >
              {pending ? "Sending…" : "Send reset link"}
            </button>

            <p className="text-center text-sm text-muted">
              <Link
                href="/login"
                className="text-accent underline-offset-2 hover:underline"
              >
                Back to sign in
              </Link>
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
