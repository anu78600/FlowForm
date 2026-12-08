import { NextResponse, type NextRequest } from "next/server"

import { ConfigurationError, getSupabaseConfig, type SupabaseConfig } from "@/server/env"
import { refreshSession } from "@/server/supabase/refresh-session"

/**
 * Runs before admin and sign-in routes:
 *  1. tags the request with an ID (shown in error messages and the audit log);
 *  2. refreshes the administrator's session cookie;
 *  3. sends visitors without a session to the sign-in page.
 * It is an optimistic gate only. Pages and actions check access again on the
 * server, close to the data.
 */
export async function proxy(request: NextRequest) {
  const requestId = validRequestId(request.headers.get("x-request-id")) ?? crypto.randomUUID()
  const { pathname, search } = request.nextUrl
  const isAdminRoute = pathname === "/admin" || pathname.startsWith("/admin/")

  let config: SupabaseConfig | null
  try {
    config = getSupabaseConfig()
  } catch (error) {
    if (error instanceof ConfigurationError) return unavailable(requestId, "misconfigured")
    throw error
  }

  if (!config) {
    // No database yet. `next dev` shows the admin area in preview mode; a
    // production build refuses it rather than running without protection.
    if (isAdminRoute && process.env.NODE_ENV !== "development") {
      return unavailable(requestId, "not-configured")
    }
    const response = NextResponse.next({ request: { headers: withRequestId(request, requestId) } })
    response.headers.set("x-request-id", requestId)
    return response
  }

  const { response, hasSession } = await refreshSession(request, config, { "x-request-id": requestId })

  if (isAdminRoute && !hasSession) {
    const login = new URL("/login", request.url)
    login.searchParams.set("next", `${pathname}${search}`)
    const redirect = NextResponse.redirect(login)
    // Keep any cookie changes (for example an expired session being cleared).
    for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie)
    redirect.headers.set("x-request-id", requestId)
    return redirect
  }

  response.headers.set("x-request-id", requestId)
  return response
}

export const config = {
  matcher: ["/admin/:path*", "/login/:path*", "/auth/:path*"],
}

function withRequestId(request: NextRequest, requestId: string) {
  const headers = new Headers(request.headers)
  headers.set("x-request-id", requestId)
  return headers
}

function validRequestId(value: string | null) {
  return value && /^[A-Za-z0-9-]{8,64}$/.test(value) ? value : null
}

function unavailable(requestId: string, reason: "not-configured" | "misconfigured") {
  const message =
    reason === "not-configured"
      ? "FormFlow is not connected to its database yet. The administrator needs to finish setup."
      : "FormFlow's server configuration is invalid. The administrator needs to check the environment variables."
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Service unavailable</title>
<meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="font-family:system-ui,sans-serif;max-width:36rem;margin:15vh auto;padding:0 1.5rem;color:#0f172a">
<h1 style="font-size:1.25rem">Service unavailable</h1><p style="color:#475569">${message}</p>
<p style="color:#5f6b7d;font-size:.8125rem">Reference: ${requestId}</p></body></html>`
  return new NextResponse(html, {
    status: 503,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "retry-after": "300",
      "x-request-id": requestId,
    },
  })
}
