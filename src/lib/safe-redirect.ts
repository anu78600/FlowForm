/**
 * Where to send an administrator after sign-in. Only paths inside the admin
 * area are accepted, so a crafted ?next= can never send someone to another
 * site (open redirect) or to a path outside /admin.
 */
export function safeAdminPath(next: unknown, fallback = "/admin"): string {
  if (typeof next !== "string" || next.length === 0 || next.length > 2048) return fallback
  // Protocol-relative URLs, backslashes (some browsers treat them as slashes) and control characters.
  if (next.startsWith("//") || next.includes("\\") || /[\u0000-\u001f\u007f]/.test(next)) return fallback
  if (!/^\/admin(?:[/?#]|$)/.test(next)) return fallback

  try {
    const base = "http://formflow.invalid"
    const url = new URL(next, base)
    if (url.origin !== base) return fallback
    // Re-check after normalisation: "/admin/../login" resolves to "/login".
    if (!/^\/admin(?:\/|$)/.test(url.pathname)) return fallback
    return `${url.pathname}${url.search}`
  } catch {
    return fallback
  }
}
