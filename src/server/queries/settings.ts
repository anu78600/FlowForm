import "server-only"

import { cache } from "react"

import type { AdminUser } from "@/server/auth"
import type { Tables } from "@/types/database"

export type AppSettings = Tables<"app_settings">

/**
 * One query per request (React cache, keyed on the per-request admin object),
 * however many components ask: the admin shell and the page both read it.
 */
export const getSettings = cache(async (admin: AdminUser): Promise<AppSettings> => {
  const { data, error } = await admin.supabase.from("app_settings").select("*").eq("id", true).single()
  if (error) throw new Error(`Could not load the settings: ${error.message}`)
  return data
})

/**
 * The database defaults (migration 02), shown read-only in preview mode so
 * the settings page can be reviewed before a database exists.
 */
export const SETTINGS_DEFAULTS: Omit<AppSettings, "updated_at" | "updated_by"> = {
  id: true,
  organization_name: "FormFlow",
  logo_path: null,
  timezone: "Asia/Kolkata",
  locale: "en-IN",
  default_phone_country: "+91",
  week_starts_on: 1,
  require_admin_mfa: false,
  default_confirmation_message: null,
  audit_retention_days: null,
}
