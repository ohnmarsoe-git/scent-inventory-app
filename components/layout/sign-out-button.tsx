"use client";

import { useTransition } from "react";

import { signOut } from "@/lib/actions/auth";

export function SignOutButton() {
  const [pending, startTransition] = useTransition();

  return (
    <button
      type="button"
      onClick={() => startTransition(() => signOut())}
      disabled={pending}
      className="btn-secondary px-3"
    >
      {pending ? "Signing out…" : "Sign out"}
    </button>
  );
}
