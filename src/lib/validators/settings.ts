import { z } from "zod"

/**
 * Organisation settings, validated identically in the browser and on the
 * server. The database enforces the same rules again with CHECK constraints.
 */

/** Time zones offered in the settings form. The database accepts any IANA name. */
export const TIMEZONE_OPTIONS = [
  { value: "Asia/Kolkata", label: "India (Asia/Kolkata, UTC+05:30)" },
  { value: "Asia/Dubai", label: "Gulf (Asia/Dubai, UTC+04:00)" },
  { value: "Asia/Kathmandu", label: "Nepal (Asia/Kathmandu, UTC+05:45)" },
  { value: "Asia/Dhaka", label: "Bangladesh (Asia/Dhaka, UTC+06:00)" },
  { value: "Asia/Colombo", label: "Sri Lanka (Asia/Colombo, UTC+05:30)" },
  { value: "Asia/Singapore", label: "Singapore (Asia/Singapore, UTC+08:00)" },
  { value: "Europe/London", label: "United Kingdom (Europe/London)" },
  { value: "America/New_York", label: "US Eastern (America/New_York)" },
  { value: "UTC", label: "Coordinated Universal Time (UTC)" },
] as const

export const LOCALE_OPTIONS = [
  { value: "en-IN", label: "English (India): 8 Dec 2026, 1,00,000" },
  { value: "en-GB", label: "English (United Kingdom): 8 Dec 2026, 100,000" },
  { value: "en-US", label: "English (United States): Dec 8, 2026, 100,000" },
] as const

export const WEEKDAY_OPTIONS = [
  { value: 1, label: "Monday" },
  { value: 0, label: "Sunday" },
  { value: 6, label: "Saturday" },
] as const

const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .transform((value) => (value === "" ? null : value))

export const settingsSchema = z.object({
  organization_name: z
    .string()
    .trim()
    .min(1, "Enter your organisation's name.")
    .max(120, "Use 120 characters or fewer."),
  timezone: z.string().trim().min(1, "Choose a time zone.").max(64),
  locale: z.string().regex(/^[a-z]{2,3}(-[A-Z]{2})?$/, "Choose a language and region."),
  default_phone_country: z
    .string()
    .trim()
    .regex(/^\+[1-9][0-9]{0,3}$/, "Use a plus sign and 1 to 4 digits, for example +91."),
  week_starts_on: z.coerce.number<string>().int().min(0, "Choose a day.").max(6, "Choose a day."),
  default_confirmation_message: optionalText(2000, "Use 2,000 characters or fewer."),
  audit_retention_days: z
    .string()
    .trim()
    .transform((value, ctx) => {
      if (value === "") return null
      const days = Number(value)
      if (!Number.isInteger(days) || days < 30 || days > 36500) {
        ctx.addIssue({ code: "custom", message: "Enter a whole number of days, at least 30, or leave it empty." })
        return z.NEVER
      }
      return days
    }),
})

export type SettingsInput = z.input<typeof settingsSchema>
export type SettingsValues = z.output<typeof settingsSchema>
export type SettingsField = keyof SettingsInput
