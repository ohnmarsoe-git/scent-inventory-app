"use client";

import Link from "next/link";
import { useState, useTransition } from "react";

import { signInWithPassword } from "@/lib/actions/auth";

export default function LoginPage() {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const formData = new FormData(event.currentTarget);

    startTransition(async () => {
      const result = await signInWithPassword(formData);
      if (result && !result.ok) {
        setError(result.error);
      }
    });
  }

  return (
    <div className="w-full max-w-sm">
      <div>
        <h1 className="text-ink">
          Scent Syntax
        </h1>
        <p className="mt-2 text-sm text-muted">
          Sign in to continue.
        </p>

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

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-3">
              <label htmlFor="login-password" className="label">
                Password
              </label>
              <Link
                href="/forgot-password"
                className="whitespace-nowrap text-sm text-accent underline-offset-2 hover:underline"
              >
                Forgot password?
              </Link>
            </div>
            <input
              id="login-password"
              name="password"
              type="password"
              required
              autoComplete="current-password"
              className="field"
            />
          </div>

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
            {pending ? "Signing in…" : "Sign in"}
          </button>
        </form>
      </div>
    </div>
  );
}
