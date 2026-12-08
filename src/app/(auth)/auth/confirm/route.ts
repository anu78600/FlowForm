import type { EmailOtpType } from "@supabase/supabase-js"
import { NextResponse, type NextRequest } from "next/server"

import { safeAdminPath } from "@/lib/safe-redirect"
import { getSupabaseConfig } from "@/server/env"
import { createSessionClient } from "@/server/supabase/session-client"

/**
 * Landing point for links in Supabase emails (password reset, invitations).
 * Verifies the one-time token, which sets the session cookie, then continues
 * to `next`. Two link formats are accepted:
 *  - token_hash + type: the recommended email template (works on any device);
 *  - code: Supabase's default template (works in the browser that asked).
 */
const OTP_TYPES: readonly EmailOtpType[] = ["recovery", "invite", "magiclink", "email", "email_change", "signup"]

function isOtpType(value: string | null): value is EmailOtpType {
  return value !== null && (OTP_TYPES as readonly string[]).includes(value)
}

function safeNext(next: string | null): string {
  return next === "/login/reset" ? next : safeAdminPath(next)
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl
  const invalid = NextResponse.redirect(new URL("/login?error=link-invalid", request.url))
  if (!getSupabaseConfig()) return invalid

  const supabase = await createSessionClient()
  const tokenHash = searchParams.get("token_hash")
  const type = searchParams.get("type")
  const code = searchParams.get("code")

  if (tokenHash && isOtpType(type)) {
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash })
    if (error) return invalid
  } else if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (error) return invalid
  } else {
    return invalid
  }

  return NextResponse.redirect(new URL(safeNext(searchParams.get("next")), request.url))
}
