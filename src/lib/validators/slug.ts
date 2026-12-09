import { z } from "zod"

/**
 * A form's link name, the part of its address after /forms/. It matches the
 * database's CHECK constraint on forms.slug (migration 04).
 */
export const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/

export const SLUG_MAX_LENGTH = 80

export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Use at least 3 characters.")
  .max(SLUG_MAX_LENGTH, `Use ${SLUG_MAX_LENGTH} characters or fewer.`)
  .regex(SLUG_PATTERN, "Use lower-case letters and digits, with single hyphens between words.")

/** "Event feedback 2026!" becomes "event-feedback-2026". Titles with no Latin letters get "form". */
export function slugFromTitle(title: string): string {
  const words = title
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
  let slug = words.length <= 60 ? words : words.slice(0, 60).replace(/-[^-]*$/, "") || words.slice(0, 60)
  slug = slug.replace(/-+$/, "")
  if (slug === "") return "form"
  return slug.length >= 3 ? slug : `${slug}-form`
}

/** The start of `slug` that leaves room for `suffix`, without a hyphen at the end. */
function stemFor(slug: string, suffix: string): string {
  return slug.slice(0, SLUG_MAX_LENGTH - suffix.length).replace(/-+$/, "")
}

/** "event-feedback" becomes "event-feedback-copy", shortened if needed to stay within the limit. */
export function copySlug(slug: string): string {
  return `${stemFor(slug, "-copy")}-copy`
}

/**
 * `slug` if no other form uses it, otherwise the first free one of slug-2,
 * slug-3 and so on. `taken` holds the link names already in use.
 */
export function availableSlug(slug: string, taken: ReadonlySet<string>): string {
  if (!taken.has(slug)) return slug
  for (let n = 2; ; n += 1) {
    const suffix = `-${n}`
    const candidate = `${stemFor(slug, suffix)}${suffix}`
    if (!taken.has(candidate)) return candidate
  }
}
