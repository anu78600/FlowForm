import { z } from "zod"

/**
 * A form's link name, the part of its address after /forms/. It matches the
 * database's CHECK constraint on forms.slug (migration 04).
 */
export const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/

export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Use at least 3 characters.")
  .max(80, "Use 80 characters or fewer.")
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
