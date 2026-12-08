import "server-only"

import { z } from "zod"

/**
 * Environment variables, read and validated on the server only. Nothing here is
 * ever sent to the browser: there are no NEXT_PUBLIC_ variables in this app.
 */

/** Thrown when variables are present but wrong. Never swallowed: fix the configuration. */
export class ConfigurationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "ConfigurationError"
  }
}

type Env = Record<string, string | undefined>

export interface SupabaseConfig {
  url: string
  publishableKey: string
}

const httpUrl = z.url({ protocol: /^https?$/ })

function read(env: Env, name: string): string | undefined {
  const value = env[name]?.trim()
  return value ? value : undefined
}

/**
 * The Supabase project URL and publishable key, or null when neither is set
 * (the database has not been connected yet). Half-configured or mixed-up keys
 * throw, so a mistake can never silently fall back to preview mode.
 */
export function getSupabaseConfig(env: Env = process.env): SupabaseConfig | null {
  const url = read(env, "SUPABASE_URL")
  const publishableKey = read(env, "SUPABASE_PUBLISHABLE_KEY")

  if (!url && !publishableKey) return null
  if (!url || !publishableKey) {
    const missing = url ? "SUPABASE_PUBLISHABLE_KEY" : "SUPABASE_URL"
    throw new ConfigurationError(`${missing} is missing. Set both SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY.`)
  }
  if (!httpUrl.safeParse(url).success) {
    throw new ConfigurationError("SUPABASE_URL must be a URL such as https://<project-ref>.supabase.co.")
  }
  if (publishableKey.startsWith("sb_secret_")) {
    throw new ConfigurationError(
      "SUPABASE_PUBLISHABLE_KEY contains a secret key. Use the publishable key (sb_publishable_…) here " +
        "and put the secret key in SUPABASE_SECRET_KEY.",
    )
  }
  return { url: url.replace(/\/+$/, ""), publishableKey }
}

/** The secret key (bypasses row level security). Server only; null when not set. */
export function getSecretKey(env: Env = process.env): string | null {
  const key = read(env, "SUPABASE_SECRET_KEY")
  if (!key) return null
  if (key.startsWith("sb_publishable_")) {
    throw new ConfigurationError("SUPABASE_SECRET_KEY contains the publishable key. Use the secret key (sb_secret_…).")
  }
  return key
}

/**
 * Preview mode lets you explore the admin interface before a database exists.
 * It is possible only under `next dev`, and only while Supabase is not configured.
 * A production build without configuration refuses admin access instead (503).
 */
export function isPreviewMode(env: Env = process.env): boolean {
  return env.NODE_ENV === "development" && getSupabaseConfig(env) === null
}

/** The environment shown in the top bar outside production. */
export function getEnvironmentLabel(env: Env = process.env): string | null {
  if (env.VERCEL_ENV === "production") return null
  if (env.VERCEL_ENV === "preview") return "Preview deployment"
  if (env.NODE_ENV === "development") return "Development"
  return null
}

/** Base URL for links in emails, share links and QR codes. */
export function getAppUrl(env: Env = process.env): string {
  const configured = read(env, "APP_URL")
  if (configured) {
    if (!httpUrl.safeParse(configured).success) {
      throw new ConfigurationError("APP_URL must be a full URL such as https://forms.yourcompany.com.")
    }
    return configured.replace(/\/+$/, "")
  }
  const vercelUrl = read(env, "VERCEL_PROJECT_PRODUCTION_URL") ?? read(env, "VERCEL_URL")
  if (vercelUrl) return `https://${vercelUrl}`
  return "http://localhost:3000"
}
