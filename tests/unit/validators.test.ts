import { describe, expect, it } from "vitest"

import { newPasswordSchema, signInSchema } from "@/lib/validators/auth"
import { settingsSchema, type SettingsInput } from "@/lib/validators/settings"

const valid: SettingsInput = {
  organization_name: "  Acme Infra Ltd  ",
  timezone: "Asia/Kolkata",
  locale: "en-IN",
  default_phone_country: "+91",
  week_starts_on: "1",
  default_confirmation_message: "",
  audit_retention_days: "",
}

function errorsOf(input: SettingsInput) {
  const result = settingsSchema.safeParse(input)
  if (result.success) return {}
  return Object.fromEntries(result.error.issues.map((issue) => [String(issue.path[0]), issue.message]))
}

describe("settingsSchema", () => {
  it("trims text and turns empty optional fields into null", () => {
    expect(settingsSchema.parse(valid)).toEqual({
      organization_name: "Acme Infra Ltd",
      timezone: "Asia/Kolkata",
      locale: "en-IN",
      default_phone_country: "+91",
      week_starts_on: 1,
      default_confirmation_message: null,
      audit_retention_days: null,
    })
  })

  it("accepts a retention period of 30 days or more", () => {
    expect(settingsSchema.parse({ ...valid, audit_retention_days: "365" }).audit_retention_days).toBe(365)
    expect(errorsOf({ ...valid, audit_retention_days: "29" })).toHaveProperty("audit_retention_days")
    expect(errorsOf({ ...valid, audit_retention_days: "30.5" })).toHaveProperty("audit_retention_days")
    expect(errorsOf({ ...valid, audit_retention_days: "forever" })).toHaveProperty("audit_retention_days")
  })

  it("matches the database's CHECK constraints", () => {
    expect(errorsOf({ ...valid, organization_name: "   " })).toHaveProperty("organization_name")
    expect(errorsOf({ ...valid, organization_name: "x".repeat(121) })).toHaveProperty("organization_name")
    expect(errorsOf({ ...valid, default_phone_country: "91" })).toHaveProperty("default_phone_country")
    expect(errorsOf({ ...valid, default_phone_country: "+0" })).toHaveProperty("default_phone_country")
    expect(errorsOf({ ...valid, default_phone_country: "+12345" })).toHaveProperty("default_phone_country")
    expect(errorsOf({ ...valid, locale: "english" })).toHaveProperty("locale")
    expect(errorsOf({ ...valid, week_starts_on: "7" })).toHaveProperty("week_starts_on")
    expect(errorsOf({ ...valid, default_confirmation_message: "x".repeat(2001) })).toHaveProperty(
      "default_confirmation_message",
    )
  })
})

describe("signInSchema", () => {
  it("accepts an email and password", () => {
    expect(signInSchema.parse({ email: " Admin@Example.com ", password: "secret" })).toEqual({
      email: "Admin@Example.com",
      password: "secret",
    })
  })

  it("explains what is missing", () => {
    const result = signInSchema.safeParse({ email: "not-an-email", password: "" })
    expect(result.success).toBe(false)
    const paths = result.error?.issues.map((issue) => issue.path[0])
    expect(paths).toContain("email")
    expect(paths).toContain("password")
  })
})

describe("newPasswordSchema", () => {
  it("accepts a password that meets the policy", () => {
    expect(newPasswordSchema.safeParse({ password: "Weekly report 2026", confirm: "Weekly report 2026" }).success).toBe(
      true,
    )
  })

  it.each([
    ["too short", "Short1abc"],
    ["no upper case", "weekly report 2026"],
    ["no lower case", "WEEKLY REPORT 2026"],
    ["no digit", "Weekly report form"],
  ])("rejects a password with %s", (_label, password) => {
    expect(newPasswordSchema.safeParse({ password, confirm: password }).success).toBe(false)
  })

  it("rejects mismatched confirmation", () => {
    const result = newPasswordSchema.safeParse({ password: "Weekly report 2026", confirm: "Weekly report 2027" })
    expect(result.error?.issues[0]?.path).toEqual(["confirm"])
  })
})
