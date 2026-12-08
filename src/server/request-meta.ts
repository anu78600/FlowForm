import "server-only"

import { headers } from "next/headers"

export interface RequestMeta {
  ip: string | null
  userAgent: string | null
  requestId: string | null
}

/** Printable ASCII only: header values must be safe to forward. */
function clean(value: string | null | undefined, max: number): string | null {
  if (!value) return null
  const printable = value.replace(/[^\x20-\x7E]/g, "").trim()
  return printable ? printable.slice(0, max) : null
}

/**
 * The client's IP address, user agent and request ID. On Vercel the platform
 * sets x-forwarded-for itself, so the first entry is the real client address.
 */
export async function getRequestMeta(): Promise<RequestMeta> {
  const h = await headers()
  const forwarded = h.get("x-forwarded-for")?.split(",")[0]
  return {
    ip: clean(forwarded ?? h.get("x-real-ip"), 64),
    userAgent: clean(h.get("user-agent"), 512),
    requestId: clean(h.get("x-request-id"), 64),
  }
}

/**
 * Headers forwarded on every database request so audit entries record who did
 * what from where (read in SQL via the request.headers setting).
 */
export function auditHeaders(meta: RequestMeta): Record<string, string> {
  const result: Record<string, string> = {}
  if (meta.ip) result["x-formflow-client-ip"] = meta.ip
  if (meta.userAgent) result["x-formflow-user-agent"] = meta.userAgent
  if (meta.requestId) result["x-request-id"] = meta.requestId
  return result
}
