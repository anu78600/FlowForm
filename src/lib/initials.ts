/**
 * Two letters for an avatar: first and last name ("Asha Rao" → "AR"), or the
 * first two letters of a single name or of the email's local part.
 */
export function initialsFor(name: string | null | undefined, email = ""): string {
  const source = name?.trim() || email.split("@")[0] || "?"
  const parts = source.split(/[\s._-]+/).filter(Boolean)
  const first = parts[0] ?? source
  const last = parts[parts.length - 1] ?? source
  const letters = parts.length > 1 ? `${first.charAt(0)}${last.charAt(0)}` : source.slice(0, 2)
  return letters.toUpperCase()
}
