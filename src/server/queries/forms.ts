import "server-only"

import { cache } from "react"
import { z } from "zod"

import { parseStoredVersion, type FormVersionDetails } from "@/lib/forms/stored"
import type { AdminUser } from "@/server/auth"

/**
 * One form version as the builder edits it, with the answer kinds its keys
 * had in earlier versions. Null when there's no such version, including for
 * an ID that isn't a UUID (an edited address). One query per request.
 */
export const getFormVersion = cache(async (admin: AdminUser, versionId: string): Promise<FormVersionDetails | null> => {
  if (!z.uuid().safeParse(versionId).success) return null
  const { data, error } = await admin.supabase.rpc("get_form_version", { p_version_id: versionId })
  if (error) {
    if (error.code === "P0001" && error.hint === "not_found") return null
    throw new Error(`Could not load the form: ${error.message}`)
  }
  return parseStoredVersion(data)
})
