import "server-only"

import { redirect } from "next/navigation"
import { connection } from "next/server"
import { cache } from "react"
import { z } from "zod"

import { getSupabaseConfig, isPreviewMode } from "@/server/env"
import { createSessionClient, type SessionClient } from "@/server/supabase/session-client"

/**
 * The data access layer for administrator identity. Every admin page and server
 * action starts here; nothing reads data before this check passes.
 */

export interface AdminUser {
  status: "admin"
  userId: string
  email: string
  fullName: string | null
  aal: "aal1" | "aal2"
  supabase: SessionClient
}

export interface PreviewUser {
  status: "preview"
}

export type AdminContext =
  | AdminUser
  | PreviewUser
  | { status: "signed_out" }
  | { status: "mfa_required"; email: string | null }
  | { status: "no_access"; email: string | null }
  | { status: "unconfigured" }

const adminStatusSchema = z.object({
  is_admin: z.boolean(),
  role: z.enum(["super_admin"]).nullable(),
  is_active: z.boolean(),
  mfa_required: z.boolean(),
  aal: z.string(),
  email: z.string().nullable(),
  full_name: z.string().nullable(),
})

export type AdminStatus = z.infer<typeof adminStatusSchema>

/** Asks the database for the signed-in user's own access status. */
export async function fetchAdminStatus(supabase: SessionClient): Promise<AdminStatus> {
  const { data, error } = await supabase.rpc("current_admin_status")
  if (error) throw new Error(`Could not check administrator access: ${error.message}`)
  return adminStatusSchema.parse(data)
}

/** Resolved once per request (React cache), however many components ask. */
export const getAdminContext = cache(async (): Promise<AdminContext> => {
  // Always decided per request, never baked into a prerendered page: the
  // answer depends on the cookie and on runtime configuration.
  await connection()
  if (isPreviewMode()) return { status: "preview" }
  if (!getSupabaseConfig()) return { status: "unconfigured" }

  const supabase = await createSessionClient()
  const { data, error } = await supabase.auth.getClaims()
  const claims = data?.claims
  if (error || !claims?.sub) return { status: "signed_out" }

  const status = await fetchAdminStatus(supabase)
  if (status.is_admin) {
    return {
      status: "admin",
      userId: claims.sub,
      email: status.email ?? (typeof claims.email === "string" ? claims.email : ""),
      fullName: status.full_name,
      aal: status.aal === "aal2" ? "aal2" : "aal1",
      supabase,
    }
  }
  if (status.role === "super_admin" && status.is_active && status.mfa_required) {
    return { status: "mfa_required", email: status.email }
  }
  return { status: "no_access", email: status.email }
})

/**
 * For pages and layouts: returns the administrator (or the preview user in
 * development without a database) and redirects everyone else.
 */
export async function requireAdmin(): Promise<AdminUser | PreviewUser> {
  const context = await getAdminContext()
  switch (context.status) {
    case "admin":
    case "preview":
      return context
    case "signed_out":
      redirect("/login")
    case "mfa_required":
      redirect("/login?error=mfa-required")
    case "no_access":
      redirect("/login?error=no-access")
    case "unconfigured":
      redirect("/not-configured")
  }
}

/** Thrown by assertAdmin() inside server actions. */
export class NotAuthorisedError extends Error {
  constructor() {
    super("Administrator access is required.")
    this.name = "NotAuthorisedError"
  }
}

/** For server actions: returns the administrator or throws. Never trusts the UI. */
export async function assertAdmin(): Promise<AdminUser | PreviewUser> {
  const context = await getAdminContext()
  if (context.status === "admin" || context.status === "preview") return context
  throw new NotAuthorisedError()
}
