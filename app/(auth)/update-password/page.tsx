"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";

import { updatePassword } from "@/lib/actions/auth";
import { createClient } from "@/lib/supabase/client";

export default function UpdatePasswordPage() {
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [hasSession, setHasSession] = useState(false);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    const supabase = createClient();
    let active = true;

    void supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setHasSession(Boolean(data.session));
      setReady(true);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY" || event === "SIGNED_IN") {
        setHasSession(true);
        setReady(true);
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const formData = new FormData(event.currentTarget);

    startTransition(async () => {
      const result = await updatePassword(formData);
      if (result && !result.ok) {
        setError(result.error);
      }
    });
  }

  return (
    <div className="w-full max-w-sm">
      <div>
        <h1 className="text-ink">
          Set new password
        </h1>
        <p className="mt-2 text-sm text-muted">
          Choose a new password for your account.
        </p>

        {!ready ? (
          <p className="mt-8 text-sm text-muted">Checking session…</p>
        ) : !hasSession ? (
          <div className="mt-8 space-y-4">
            <p className="text-sm text-error" role="alert">
              This reset link is invalid or expired. Request a new one.
            </p>
            <Link
              href="/forgot-password"
              className="btn-primary inline-flex w-full justify-center"
            >
              Request reset link
            </Link>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="mt-8 space-y-4">
            <label className="block space-y-1.5">
              <span className="label">
                New password
              </span>
              <input
                name="password"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                autoFocus
                className="field"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="label">
                Confirm password
              </span>
              <input
                name="confirm"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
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
              {pending ? "Saving…" : "Update password"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
