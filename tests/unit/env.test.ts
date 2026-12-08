import { describe, expect, it } from "vitest"

import {
  ConfigurationError,
  getAppUrl,
  getEnvironmentLabel,
  getSecretKey,
  getSupabaseConfig,
  isPreviewMode,
} from "@/server/env"

const URL_OK = "https://abcdefghijklmnop.supabase.co"
const PUBLISHABLE = "sb_publishable_test_0123456789"
const SECRET = "sb_secret_test_0123456789"

describe("getSupabaseConfig", () => {
  it("returns null when nothing is configured", () => {
    expect(getSupabaseConfig({})).toBeNull()
    expect(getSupabaseConfig({ SUPABASE_URL: "  ", SUPABASE_PUBLISHABLE_KEY: "" })).toBeNull()
  })

  it("returns the URL without a trailing slash and the key", () => {
    expect(getSupabaseConfig({ SUPABASE_URL: `${URL_OK}/`, SUPABASE_PUBLISHABLE_KEY: PUBLISHABLE })).toEqual({
      url: URL_OK,
      publishableKey: PUBLISHABLE,
    })
  })

  it("refuses half a configuration instead of falling back to preview mode", () => {
    expect(() => getSupabaseConfig({ SUPABASE_URL: URL_OK })).toThrow(/SUPABASE_PUBLISHABLE_KEY is missing/)
    expect(() => getSupabaseConfig({ SUPABASE_PUBLISHABLE_KEY: PUBLISHABLE })).toThrow(/SUPABASE_URL is missing/)
  })

  it("refuses a URL that isn't http(s)", () => {
    expect(() =>
      getSupabaseConfig({ SUPABASE_URL: "abcdefgh.supabase.co", SUPABASE_PUBLISHABLE_KEY: PUBLISHABLE }),
    ).toThrow(ConfigurationError)
    expect(() =>
      getSupabaseConfig({ SUPABASE_URL: "ftp://x.supabase.co", SUPABASE_PUBLISHABLE_KEY: PUBLISHABLE }),
    ).toThrow(ConfigurationError)
  })

  it("refuses the secret key in the publishable-key slot", () => {
    expect(() => getSupabaseConfig({ SUPABASE_URL: URL_OK, SUPABASE_PUBLISHABLE_KEY: SECRET })).toThrow(/secret key/)
  })
})

describe("getSecretKey", () => {
  it("is null when unset and returns the key when set", () => {
    expect(getSecretKey({})).toBeNull()
    expect(getSecretKey({ SUPABASE_SECRET_KEY: ` ${SECRET} ` })).toBe(SECRET)
  })

  it("refuses the publishable key in the secret-key slot", () => {
    expect(() => getSecretKey({ SUPABASE_SECRET_KEY: PUBLISHABLE })).toThrow(ConfigurationError)
  })
})

describe("isPreviewMode", () => {
  it("is on only under next dev without a database", () => {
    expect(isPreviewMode({ NODE_ENV: "development" })).toBe(true)
    expect(isPreviewMode({ NODE_ENV: "production" })).toBe(false)
    expect(isPreviewMode({ NODE_ENV: "test" })).toBe(false)
    expect(
      isPreviewMode({ NODE_ENV: "development", SUPABASE_URL: URL_OK, SUPABASE_PUBLISHABLE_KEY: PUBLISHABLE }),
    ).toBe(false)
  })
})

describe("getEnvironmentLabel", () => {
  it("labels development and preview deployments, never production", () => {
    expect(getEnvironmentLabel({ NODE_ENV: "development" })).toBe("Development")
    expect(getEnvironmentLabel({ NODE_ENV: "production", VERCEL_ENV: "preview" })).toBe("Preview deployment")
    expect(getEnvironmentLabel({ NODE_ENV: "production", VERCEL_ENV: "production" })).toBeNull()
    expect(getEnvironmentLabel({ NODE_ENV: "production" })).toBeNull()
  })
})

describe("getAppUrl", () => {
  it("prefers APP_URL, then Vercel's production URL, then localhost", () => {
    expect(getAppUrl({ APP_URL: "https://forms.example.com/" })).toBe("https://forms.example.com")
    expect(getAppUrl({ VERCEL_PROJECT_PRODUCTION_URL: "formflow.vercel.app" })).toBe("https://formflow.vercel.app")
    expect(getAppUrl({})).toBe("http://localhost:3000")
  })

  it("refuses an APP_URL that isn't a full URL", () => {
    expect(() => getAppUrl({ APP_URL: "forms.example.com" })).toThrow(ConfigurationError)
  })
})
