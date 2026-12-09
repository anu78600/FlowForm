/**
 * Date formatting with Intl only (no date library). Times are always shown in
 * the organisation's time zone, never the server's or the browser's, so a
 * report submitted at 23:30 in India never appears as the next day.
 */

export interface RegionalSettings {
  timezone: string
  locale: string
}

export const DEFAULT_REGION: RegionalSettings = { timezone: "Asia/Kolkata", locale: "en-IN" }

function toDate(value: string | Date): Date {
  return typeof value === "string" ? new Date(value) : value
}

/** "8 Dec 2026, 14:05" */
export function formatDateTime(value: string | Date, region: RegionalSettings = DEFAULT_REGION): string {
  return new Intl.DateTimeFormat(region.locale, {
    timeZone: region.timezone,
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(toDate(value))
}

/** "8 Dec 2026" */
export function formatDate(value: string | Date, region: RegionalSettings = DEFAULT_REGION): string {
  return new Intl.DateTimeFormat(region.locale, {
    timeZone: region.timezone,
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(toDate(value))
}

/** "Wednesday, 9 December": the date line on the overview. */
export function formatLongDay(value: string | Date, region: RegionalSettings = DEFAULT_REGION): string {
  return new Intl.DateTimeFormat(region.locale, {
    timeZone: region.timezone,
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(toDate(value))
}

/** The hour of the day, 0 to 23, in the organisation's time zone. */
export function hourOfDay(value: string | Date, region: RegionalSettings = DEFAULT_REGION): number {
  const hour = new Intl.DateTimeFormat("en-GB", { timeZone: region.timezone, hour: "numeric", hourCycle: "h23" })
  return Number(hour.format(toDate(value)))
}

/** Morning from 05:00, afternoon from 12:00, evening from 17:00 and through the night. */
export function greetingFor(hour: number): "Good morning" | "Good afternoon" | "Good evening" {
  if (hour >= 5 && hour < 12) return "Good morning"
  if (hour >= 12 && hour < 17) return "Good afternoon"
  return "Good evening"
}

/**
 * A calendar day written as YYYY-MM-DD ("2026-12-09" becomes "9 Dec 2026"). It
 * names a day, not a moment, so no time zone may move it to the day before.
 */
function calendarDay(value: string): Date {
  return new Date(`${value}T00:00:00Z`)
}

function calendarFormat(locale: string): Intl.DateTimeFormat {
  return new Intl.DateTimeFormat(locale, { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" })
}

/** "9 Dec 2026" for a calendar day such as a version's release date. */
export function formatCalendarDate(value: string, locale: string = DEFAULT_REGION.locale): string {
  return calendarFormat(locale).format(calendarDay(value))
}

/** True for a real calendar day written as YYYY-MM-DD: "2028-02-29" is one, "2026-02-30" is not. */
export function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const day = calendarDay(value)
  return !Number.isNaN(day.getTime()) && day.toISOString().slice(0, 10) === value
}

/** The calendar day (YYYY-MM-DD) that `at` falls on in a time zone: "today" for the organisation. */
export function calendarDateIn(timezone: string, at: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(at)
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? ""
  return `${part("year")}-${part("month")}-${part("day")}`
}

/** "8–9 Dec 2026" for a span of calendar days, or one date when they are the same day. */
export function formatCalendarRange(start: string, end: string, locale: string = DEFAULT_REGION.locale): string {
  if (start === end) return formatCalendarDate(start, locale)
  return calendarFormat(locale).formatRange(calendarDay(start), calendarDay(end))
}

/** Full ISO timestamp for title attributes and the <time> element. */
export function isoString(value: string | Date): string {
  return toDate(value).toISOString()
}
