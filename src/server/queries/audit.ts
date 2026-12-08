import "server-only"

import type { AdminUser } from "@/server/auth"
import type { Tables } from "@/types/database"

export type AuditEntry = Pick<
  Tables<"audit_logs">,
  "id" | "occurred_at" | "actor_type" | "actor_label" | "action" | "entity_type" | "summary" | "ip" | "request_id"
>

export async function listRecentAuditEntries(admin: AdminUser, limit = 50): Promise<AuditEntry[]> {
  const { data, error } = await admin.supabase
    .from("audit_logs")
    .select("id, occurred_at, actor_type, actor_label, action, entity_type, summary, ip, request_id")
    .order("occurred_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(limit)
  if (error) throw new Error(`Could not load the audit log: ${error.message}`)
  return data
}
