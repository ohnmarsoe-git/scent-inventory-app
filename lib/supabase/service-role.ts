function decodeJwtPayload(token: string): { role?: string } | null {
  const parts = token.split(".");
  if (parts.length < 2) return null;
  try {
    const json = Buffer.from(parts[1], "base64url").toString("utf8");
    return JSON.parse(json) as { role?: string };
  } catch {
    return null;
  }
}

/** Returns a setup error when the sync key cannot bypass RLS. */
export function serviceRoleKeyProblem(key: string | undefined): string | null {
  const value = key?.trim() ?? "";
  if (!value) {
    return "SUPABASE_SERVICE_ROLE_KEY is not configured on the inventory app.";
  }

  if (
    value.startsWith("sb_publishable_") ||
    value.startsWith("sb_anon_") ||
    value === process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  ) {
    return "SUPABASE_SERVICE_ROLE_KEY is a publishable/anon key. Copy the service_role secret from Supabase → Settings → API.";
  }

  if (value.startsWith("eyJ")) {
    const payload = decodeJwtPayload(value);
    if (payload?.role && payload.role !== "service_role") {
      return "SUPABASE_SERVICE_ROLE_KEY is not a service_role key. Copy the service_role secret from Supabase → Settings → API.";
    }
  }

  return null;
}
