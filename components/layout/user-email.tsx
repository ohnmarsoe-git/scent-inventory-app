"use client";

import { useEffect, useState } from "react";

import { createClient } from "@/lib/supabase/client";

export function UserEmail() {
  const [email, setEmail] = useState<string | null>(null);

  useEffect(() => {
    const supabase = createClient();
    void supabase.auth.getSession().then(({ data }) => {
      setEmail(data.session?.user?.email ?? null);
    });
  }, []);

  if (!email) return null;

  return (
    <span className="hidden max-w-[16rem] truncate text-sm text-muted sm:inline">
      {email}
    </span>
  );
}
