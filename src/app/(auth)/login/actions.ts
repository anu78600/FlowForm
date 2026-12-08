"use server"

import "server-only"

import type { Route } from "next"
import { redirect } from "next/navigation"
import { z } from "zod"

import { safeAdminPath } from "@/lib/safe-redirect"
import { emailSchema, newPasswordSchema, signInSchema } from "@/lib/validators/auth"
import { recordAuthEvent } from "@/server/audit"
import { fetchAdminStatus, getAdminContext } from "@/server/auth"
import { getAppUrl, getSupabaseConfig, isPreviewMode } from "@/server/env"
import { getRequestMeta } from "@/server/request-meta"
import { createSessionClient } from "@/server/supabase/session-client"

/*
 * Administrator sign-in, sign-out and password reset. Error messages are the
 * same whether or not an account exists, so they can't be used to discover
 * which email addresses have access.
 */

export interface AuthFormState {
  error: string | null
  fieldErrors: Record<string, string>
  /** Echoed back so a failed attempt doesn't clear what was typed (passwords are never echoed). */
  email: string
  done?: boolean
}

const PREVIEW_MESSAGE =
  "Sign-in needs the database, which isn't connected yet. While you are in preview mode, open the admin area directly."
const UNCONFIGURED_MESSAGE = "FormFlow isn't connected to its database yet, so sign-in is unavailable."

function text(formData: FormData, name: string): string {
  const value = formData.get(name)
  return typeof value === "string" ? value : ""
}

function fieldErrorsOf(error: z.ZodError): Record<string, string> {
  const result: Record<string, string> = {}
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form")
    result[key] ??= issue.message
  }
  return result
}

function unavailableMessage(): string | null {
  if (isPreviewMode()) return PREVIEW_MESSAGE
  if (!getSupabaseConfig()) return UNCONFIGURED_MESSAGE
  return null
}

export async function signIn(_previous: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const email = text(formData, "email").trim()
  const parsed = signInSchema.safeParse({ email, password: text(formData, "password") })
  if (!parsed.success) return { error: null, fieldErrors: fieldErrorsOf(parsed.error), email }

  const unavailable = unavailableMessage()
  if (unavailable) return { error: unavailable, fieldErrors: {}, email }

  const meta = await getRequestMeta()
  const supabase = await createSessionClient()
  const { data, error } = await supabase.auth.signInWithPassword(parsed.data)

  if (error || !data.user) {
    await recordAuthEvent("auth.sign_in_failed", { email, meta, reason: error?.code ?? "unknown" })
    const message =
      error?.status === 429 || error?.code === "over_request_rate_limit"
        ? "Too many attempts. Wait a few minutes, then try again."
        : "The email address or password is incorrect."
    return { error: message, fieldErrors: {}, email }
  }

  const status = await fetchAdminStatus(supabase)

  if (status.is_admin) {
    await recordAuthEvent("auth.signed_in", { email, userId: data.user.id, meta })
    redirect(safeAdminPath(text(formData, "next")) as Route)
  }

  // Not an administrator (or an administrator who must use two-factor sign-in,
  // which arrives with the "Connect Supabase" step): end the session at once.
  await supabase.auth.signOut({ scope: "local" })
  await recordAuthEvent("auth.access_denied", {
    email,
    userId: data.user.id,
    meta,
    reason: status.mfa_required && status.role ? "mfa_required" : "no_role",
  })
  return {
    error:
      status.mfa_required && status.role && status.is_active
        ? "This account must sign in with an authenticator app, which isn't available in this version yet."
        : "This account doesn't have access to FormFlow. Ask the administrator to give you access.",
    fieldErrors: {},
    email,
  }
}

export async function signOut(): Promise<{ ok: false; error: string } | undefined> {
  const context = await getAdminContext()
  if (context.status === "preview" || context.status === "unconfigured") {
    return { ok: false, error: "There is nothing to sign out of in preview mode." }
  }

  const meta = await getRequestMeta()
  const supabase = await createSessionClient()
  const { data } = await supabase.auth.getClaims()
  const claims = data?.claims
  const { error } = await supabase.auth.signOut({ scope: "local" })
  if (error) return { ok: false, error: "You couldn't be signed out. Try again." }

  if (claims?.sub) {
    await recordAuthEvent("auth.signed_out", {
      email: typeof claims.email === "string" ? claims.email : null,
      userId: claims.sub,
      meta,
    })
  }
  redirect("/login?notice=signed-out")
}

export async function requestPasswordReset(_previous: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const email = text(formData, "email").trim()
  const parsed = emailSchema.safeParse(email)
  if (!parsed.success) return { error: null, fieldErrors: { email: parsed.error.issues[0]!.message }, email }

  const unavailable = unavailableMessage()
  if (unavailable) return { error: unavailable, fieldErrors: {}, email }

  const meta = await getRequestMeta()
  const supabase = await createSessionClient()
  const redirectTo = `${getAppUrl()}/auth/confirm?next=${encodeURIComponent("/login/reset")}`
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data, { redirectTo })

  if (error?.status === 429) {
    return { error: "Too many requests. Wait a few minutes, then try again.", fieldErrors: {}, email }
  }
  if (error) console.error("[auth] password reset request failed:", error.message)
  await recordAuthEvent("auth.password_reset_requested", { email: parsed.data, meta })

  // The same answer whether or not the account exists.
  return { error: null, fieldErrors: {}, email: parsed.data, done: true }
}

export async function updatePassword(_previous: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const parsed = newPasswordSchema.safeParse({
    password: text(formData, "password"),
    confirm: text(formData, "confirm"),
  })
  if (!parsed.success) return { error: null, fieldErrors: fieldErrorsOf(parsed.error), email: "" }

  const unavailable = unavailableMessage()
  if (unavailable) return { error: unavailable, fieldErrors: {}, email: "" }

  const meta = await getRequestMeta()
  const supabase = await createSessionClient()
  const { data } = await supabase.auth.getClaims()
  const claims = data?.claims
  if (!claims?.sub) {
    return { error: "This reset link has expired. Request a new one.", fieldErrors: {}, email: "" }
  }

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password })
  if (error) {
    const message =
      error.code === "same_password"
        ? "Choose a password you haven't used before."
        : error.code === "weak_password"
          ? "Choose a stronger password: longer, and not a common word or phrase."
          : "Your password couldn't be changed. Request a new reset link and try again."
    return { error: message, fieldErrors: {}, email: "" }
  }

  await recordAuthEvent("auth.password_changed", {
    email: typeof claims.email === "string" ? claims.email : null,
    userId: claims.sub,
    meta,
  })
  // Sign in again with the new password (and a second factor, once enabled).
  await supabase.auth.signOut({ scope: "local" })
  redirect("/login?notice=password-changed")
}
