import { createClient } from "@supabase/supabase-js";
import { serviceRoleKeyProblem } from "./service-role";

/** Server-only client for machine sync. Bypasses RLS. Never expose to the browser. */
export function createServiceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || serviceRoleKeyProblem(key)) {
    return null;
  }

  return createClient(url, key!, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
