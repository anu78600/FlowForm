import "server-only"

import type { RequestMeta } from "@/server/request-meta"
import { callPublicRpc, isSecretKeyConfigured } from "@/server/supabase/public-rpc"

export type AuthEvent =
  | "auth.signed_in"
  | "auth.sign_in_failed"
  | "auth.signed_out"
  | "auth.access_denied"
  | "auth.password_reset_requested"
  | "auth.password_changed"

/**
 * Records a sign-in event in the audit log. Uses the secret key because a failed
 * sign-in has no session. Recording must never block or reveal anything to the
 * person signing in, so failures are logged on the server and swallowed.
 */
export async function recordAuthEvent(
  action: AuthEvent,
  details: { email?: string | null; userId?: string | null; meta: RequestMeta; reason?: string },
): Promise<void> {
  if (!isSecretKeyConfigured()) {
    console.warn(`[audit] ${action} not recorded: SUPABASE_SECRET_KEY is not set.`)
    return
  }
  try {
    await callPublicRpc("record_auth_event", {
      p_action: action,
      p_email: details.email ?? undefined,
      p_user_id: details.userId ?? undefined,
      p_ip: details.meta.ip ?? undefined,
      p_user_agent: details.meta.userAgent ?? undefined,
      p_request_id: details.meta.requestId ?? undefined,
      p_details: details.reason ? { reason: details.reason } : undefined,
    })
  } catch (error) {
    console.error(`[audit] could not record ${action}:`, error)
  }
}
