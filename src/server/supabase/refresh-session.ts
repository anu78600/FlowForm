import "server-only"

import { createServerClient } from "@supabase/ssr"
import { NextResponse, type NextRequest } from "next/server"

import type { SupabaseConfig } from "@/server/env"

/**
 * Used by the proxy on admin and sign-in routes: refreshes the Supabase session
 * cookie when it is close to expiry and reports whether a valid session exists.
 * This is an optimistic check only; every page and action verifies the
 * administrator again on the server before touching data.
 */
export async function refreshSession(
  request: NextRequest,
  config: SupabaseConfig,
  extraRequestHeaders: Record<string, string>,
): Promise<{ response: NextResponse; hasSession: boolean }> {
  const forward = () => {
    const headers = new Headers(request.headers)
    for (const [name, value] of Object.entries(extraRequestHeaders)) headers.set(name, value)
    return NextResponse.next({ request: { headers } })
  }

  let response = forward()

  const supabase = createServerClient(config.url, config.publishableKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (cookiesToSet, cacheHeaders) => {
        // Make the refreshed tokens visible to the page rendering this request...
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value)
        response = forward()
        // ...and send them to the browser, never cached by a CDN.
        for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options)
        for (const [name, value] of Object.entries(cacheHeaders)) response.headers.set(name, value)
      },
    },
  })

  // Must run before any response is produced, so a refresh can be written back.
  const { data, error } = await supabase.auth.getClaims()
  return { response, hasSession: !error && Boolean(data?.claims?.sub) }
}
