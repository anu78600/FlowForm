import "server-only"

import type { AdminUser } from "@/server/auth"
import type { Database } from "@/types/database"

export type CountableTable = keyof Database["public"]["Tables"]

/** Number of rows the administrator can see in a table (RLS applies). */
export async function countRows(admin: AdminUser, table: CountableTable): Promise<number> {
  const { count, error } = await admin.supabase.from(table).select("*", { count: "exact", head: true })
  if (error) throw new Error(`Could not count ${table}: ${error.message}`)
  return count ?? 0
}
