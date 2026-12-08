import "server-only"

import type { AdminUser } from "@/server/auth"

export interface SetupProgress {
  sites: number
  respondents: number
  assignments: number
  cycles: number
  periods: number
  forms: number
  publishedForms: number
  activeLinks: number
  submissions: number
}

async function count(query: PromiseLike<{ count: number | null; error: { message: string } | null }>, what: string) {
  const { count, error } = await query
  if (error) throw new Error(`Could not count ${what}: ${error.message}`)
  return count ?? 0
}

/** Real counts for the getting-started checklist, read through RLS. */
export async function getSetupProgress(admin: AdminUser): Promise<SetupProgress> {
  const db = admin.supabase
  const head = { count: "exact", head: true } as const

  const [sites, respondents, assignments, cycles, periods, forms, publishedForms, activeLinks, submissions] =
    await Promise.all([
      count(db.from("sites").select("*", head).is("deactivated_at", null), "sites"),
      count(db.from("respondents").select("*", head).eq("is_active", true), "respondents"),
      count(db.from("site_assignments").select("*", head), "site assignments"),
      count(db.from("reporting_cycles").select("*", head), "reporting cycles"),
      count(db.from("reporting_periods").select("*", head), "reporting periods"),
      count(db.from("forms").select("*", head), "forms"),
      count(db.from("forms").select("*", head).eq("status", "published"), "published forms"),
      count(db.from("form_access_tokens").select("*", head).is("revoked_at", null), "personal links"),
      count(db.from("submissions").select("*", head), "responses"),
    ])

  return { sites, respondents, assignments, cycles, periods, forms, publishedForms, activeLinks, submissions }
}
