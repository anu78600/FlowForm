"use server"

import "server-only"

import { refresh } from "next/cache"

import { settingsSchema, type SettingsField, type SettingsInput } from "@/lib/validators/settings"
import { assertAdmin, NotAuthorisedError } from "@/server/auth"

export type SettingsState =
  | { status: "idle" }
  | { status: "saved"; at: number }
  | {
      status: "error"
      message: string
      fieldErrors: Partial<Record<SettingsField, string>>
      /** What was submitted, so a rejected form keeps the user's input. */
      values: SettingsInput
    }

const FIELDS: SettingsField[] = [
  "organization_name",
  "timezone",
  "locale",
  "default_phone_country",
  "week_starts_on",
  "default_confirmation_message",
  "audit_retention_days",
]

function readValues(formData: FormData): SettingsInput {
  const values = {} as Record<SettingsField, string>
  for (const field of FIELDS) {
    const value = formData.get(field)
    values[field] = typeof value === "string" ? value : ""
  }
  return values
}

/**
 * Saves the organisation settings. Access is checked here, on the server, and
 * again by row level security; the change is written to the audit log by a
 * database trigger. The "require two-factor" switch is not accepted here: it
 * is turned on from the security settings once two-factor sign-in exists.
 */
export async function updateSettings(_previous: SettingsState, formData: FormData): Promise<SettingsState> {
  const values = readValues(formData)

  let admin
  try {
    admin = await assertAdmin()
  } catch (error) {
    if (error instanceof NotAuthorisedError) {
      return { status: "error", message: "Your session has ended. Sign in again to save.", fieldErrors: {}, values }
    }
    throw error
  }
  if (admin.status === "preview") {
    return {
      status: "error",
      message: "Preview mode: connect the database to save settings.",
      fieldErrors: {},
      values,
    }
  }

  const parsed = settingsSchema.safeParse(values)
  if (!parsed.success) {
    const fieldErrors: Partial<Record<SettingsField, string>> = {}
    for (const issue of parsed.error.issues) {
      const field = issue.path[0] as SettingsField | undefined
      if (field && !fieldErrors[field]) fieldErrors[field] = issue.message
    }
    return { status: "error", message: "Check the highlighted fields.", fieldErrors, values }
  }

  const { error } = await admin.supabase
    .from("app_settings")
    .update(parsed.data)
    .eq("id", true)
    .select("updated_at")
    .single()

  if (error) {
    if (error.code === "22023") {
      return {
        status: "error",
        message: "Check the highlighted fields.",
        fieldErrors: { timezone: "That time zone isn't recognised." },
        values,
      }
    }
    if (error.code === "23514") {
      return {
        status: "error",
        message: "One of the values isn't allowed. Check the form and try again.",
        fieldErrors: {},
        values,
      }
    }
    console.error("[settings] update failed:", error.code, error.message)
    return { status: "error", message: "The settings couldn't be saved. Try again.", fieldErrors: {}, values }
  }

  refresh()
  return { status: "saved", at: Date.now() }
}
