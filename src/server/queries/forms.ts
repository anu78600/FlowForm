import "server-only"

import { cache } from "react"
import { z } from "zod"

import { listFormsArgs, parseFormList, type FormCategory, type FormList, type FormListParams } from "@/lib/forms/list"
import { parseFormOverview, type FormOverview } from "@/lib/forms/overview"
import { parseStoredVersion, type FormVersionDetails } from "@/lib/forms/stored"
import type { AdminUser } from "@/server/auth"

const isUuid = (value: string) => z.uuid().safeParse(value).success

/** One page of the forms list, with the number of forms in each tab. */
export async function listForms(admin: AdminUser, params: FormListParams): Promise<FormList> {
  const { data, error } = await admin.supabase.rpc("list_forms", listFormsArgs(params))
  if (error) throw new Error(`Could not load the forms: ${error.message}`)
  return parseFormList(data)
}

/**
 * A form with its counts and every version. Null when there's no such form,
 * including for an ID that isn't a UUID (an edited address). One query per
 * request: the page and its metadata both ask.
 */
export const getFormOverview = cache(async (admin: AdminUser, formId: string): Promise<FormOverview | null> => {
  if (!isUuid(formId)) return null
  const { data, error } = await admin.supabase.rpc("get_form_overview", { p_form_id: formId })
  if (error) {
    if (error.code === "P0001" && error.hint === "not_found") return null
    throw new Error(`Could not load the form: ${error.message}`)
  }
  return parseFormOverview(data)
})

/** The categories a form can be filed under, in their set order. */
export const listCategories = cache(async (admin: AdminUser): Promise<FormCategory[]> => {
  const { data, error } = await admin.supabase
    .from("form_categories")
    .select("id, name")
    .eq("is_active", true)
    .order("position")
    .order("name")
  if (error) throw new Error(`Could not load the form categories: ${error.message}`)
  return data
})

/**
 * One form version as the builder edits it, with the answer kinds its keys
 * had in earlier versions. Null when there's no such version, including for
 * an ID that isn't a UUID (an edited address). One query per request.
 */
export const getFormVersion = cache(async (admin: AdminUser, versionId: string): Promise<FormVersionDetails | null> => {
  if (!isUuid(versionId)) return null
  const { data, error } = await admin.supabase.rpc("get_form_version", { p_version_id: versionId })
  if (error) {
    if (error.code === "P0001" && error.hint === "not_found") return null
    throw new Error(`Could not load the form: ${error.message}`)
  }
  return parseStoredVersion(data)
})
