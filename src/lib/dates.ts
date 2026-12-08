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

/** Full ISO timestamp for title attributes and the <time> element. */
export function isoString(value: string | Date): string {
  return toDate(value).toISOString()
}
