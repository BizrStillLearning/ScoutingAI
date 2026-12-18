import { createClient, type SupabaseClient } from "@supabase/supabase-js";

function isValidEnvValue(val: string | undefined): val is string {
  if (!val) return false;
  const trimmed = val.trim();
  return (
    trimmed.length > 0 &&
    !trimmed.includes("your-project-id") &&
    !trimmed.includes("your-anon-key") &&
    !trimmed.includes("your-service-role-key")
  );
}

export function isSupabaseConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return isValidEnvValue(url) && isValidEnvValue(key);
}

let cachedAdminClient: SupabaseClient | null = null;
let cachedAnonClient: SupabaseClient | null = null;

/**
 * Returns a Supabase client using service role key (for server-side writes/upserts)
 * or falls back to anon key. Returns null when Supabase is not configured.
 */
export function getSupabaseAdmin(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  if (cachedAdminClient) return cachedAdminClient;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!.trim();
  const serviceKey = isValidEnvValue(process.env.SUPABASE_SERVICE_ROLE_KEY)
    ? process.env.SUPABASE_SERVICE_ROLE_KEY!.trim()
    : process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!.trim();

  cachedAdminClient = createClient(url, serviceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
  return cachedAdminClient;
}

/**
 * Returns a public Supabase anon client. Returns null when not configured.
 */
export function getSupabaseAnon(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!isValidEnvValue(url) || !isValidEnvValue(anonKey)) return null;
  if (cachedAnonClient) return cachedAnonClient;

  cachedAnonClient = createClient(url.trim(), anonKey.trim(), {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
  return cachedAnonClient;
}
