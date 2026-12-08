import "server-only"

import type { AdminUser } from "@/server/auth"
import type { Tables } from "@/types/database"

export type Administrator = Pick<
  Tables<"profiles">,
  "id" | "email" | "full_name" | "role" | "is_active" | "last_sign_in_at" | "created_at"
>

/** Accounts that have, or once had, a role. Accounts without a role have no access. */
export async function listAdministrators(admin: AdminUser): Promise<Administrator[]> {
  const { data, error } = await admin.supabase
    .from("profiles")
    .select("id, email, full_name, role, is_active, last_sign_in_at, created_at")
    .not("role", "is", null)
    .order("created_at", { ascending: true })
  if (error) throw new Error(`Could not load administrators: ${error.message}`)
  return data
}
