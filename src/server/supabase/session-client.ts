import "server-only"

import { createServerClient } from "@supabase/ssr"
import type { SupabaseClient } from "@supabase/supabase-js"
import { cookies } from "next/headers"

import { ConfigurationError, getSupabaseConfig } from "@/server/env"
import { auditHeaders, getRequestMeta } from "@/server/request-meta"
import type { Database } from "@/types/database"

export type SessionClient = SupabaseClient<Database>

/**
 * A Supabase client bound to the administrator's session cookie. Every query
 * runs as that user, so row level security applies. Create one per request.
 */
export async function createSessionClient(): Promise<SessionClient> {
  const config = getSupabaseConfig()
  if (!config) {
    throw new ConfigurationError("Supabase is not configured. Set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY.")
  }

  const cookieStore = await cookies()
  const meta = await getRequestMeta()

  return createServerClient<Database>(config.url, config.publishableKey, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (cookiesToSet) => {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options)
          }
        } catch {
          // Server Components cannot set cookies. The proxy refreshes the session
          // on every admin request, so a refresh here can safely be skipped.
        }
      },
    },
    global: { headers: auditHeaders(meta) },
  })
}
