"use server"

import "server-only"

import { refresh } from "next/cache"
import { z } from "zod"

import {
  copyTitle,
  definitionBytes,
  formDefinitionSchema,
  MAX_DEFINITION_BYTES,
  publishProblems,
  tooLargeMessage,
  type FormDefinition,
  type FormDefinitionInput,
} from "@/lib/forms/definition"
import {
  formErrorFromDatabase,
  problemsFromIssues,
  summarizeProblems,
  type DatabaseError,
  type FormError,
  type FormResult,
} from "@/lib/forms/errors"
import { describeRepair, type FormStatus } from "@/lib/forms/stored"
import { availableSlug, copySlug, slugFromTitle, slugSchema } from "@/lib/validators/slug"
import { assertAdmin, NotAuthorisedError, type AdminUser } from "@/server/auth"
import { getFormVersion } from "@/server/queries/forms"
import type { SessionClient } from "@/server/supabase/session-client"
import { Constants } from "@/types/database"

/**
 * The form builder's writes. Each action checks the session here and the
 * database checks it again (row level security and private.assert_admin), so
 * a call that skips the UI gets no further. Inputs are validated with the
 * same form model the builder uses; the database functions (migration 09)
 * enforce versioning: one draft per form, frozen published versions, and a
 * revision check on every save so a stale tab can't overwrite newer work.
 * Changes are written to the audit log by database triggers.
 */

type Failure = { ok: false; error: FormError }

const fail = (error: FormError): Failure => ({ ok: false, error })

const CHECK_AND_RETRY = "Reload the page and try again."

async function signedInAdmin(doing: string): Promise<{ ok: true; admin: AdminUser } | Failure> {
  let context
  try {
    context = await assertAdmin()
  } catch (error) {
    if (error instanceof NotAuthorisedError) {
      return fail({ code: "signed_out", message: "Your session has ended. Sign in again to continue." })
    }
    throw error
  }
  if (context.status === "preview") {
    return fail({ code: "preview", message: `Preview mode: connect the database to ${doing}.` })
  }
  return { ok: true, admin: context }
}

function databaseFailure(error: DatabaseError, fallback: string, action: string): Failure {
  const failure = formErrorFromDatabase(error, fallback)
  if (failure.code === "failed") console.error(`[forms] ${action} failed:`, error.code, error.message)
  return fail(failure)
}

function fieldErrors(error: z.ZodError): Record<string, string> {
  const fields: Record<string, string> = {}
  for (const issue of error.issues) {
    const field = String(issue.path[0] ?? "")
    if (field && !fields[field]) fields[field] = issue.message
  }
  return fields
}

/** A blank text input means "not given". */
const blankToNull = (value: unknown) => (typeof value === "string" && value.trim() === "" ? null : value)

const idSchema = z.uuid()
const revisionSchema = z.int().min(0)

/**
 * The link names in use that start with `base`, then the first free one of
 * base, base-2, base-3 and so on. If the lookup fails, `base` is tried as it
 * is and the database's unique constraint has the last word.
 */
async function freeSlug(supabase: SessionClient, base: string): Promise<string> {
  const { data, error } = await supabase.from("forms").select("slug").like("slug", `${base}%`).limit(1000)
  if (error) return base
  return availableSlug(base, new Set(data.map((row) => row.slug)))
}

const SLUG_ATTEMPTS = 3

// ---------------------------------------------------------------------------
// Creating a form
// ---------------------------------------------------------------------------

export interface CreateFormInput {
  title: string
  /** Left out or blank: made from the title, taking the next free one if another form has it. */
  slug?: string | null
  categoryId?: string | null
  description?: string | null
}

const createFormSchema = z.strictObject({
  title: formDefinitionSchema.shape.title,
  slug: z.preprocess(blankToNull, slugSchema.nullable()).optional(),
  categoryId: z.preprocess(blankToNull, z.uuid("Choose a category from the list.").nullable()).optional(),
  description: formDefinitionSchema.shape.description.optional(),
})

const createdSchema = z.object({ form_id: z.uuid(), version_id: z.uuid() })

export interface CreatedForm {
  formId: string
  versionId: string
  slug: string
}

/** A new form with an empty first draft, ready for the builder. */
export async function createForm(input: CreateFormInput): Promise<FormResult<CreatedForm>> {
  const auth = await signedInAdmin("create forms")
  if (!auth.ok) return auth

  const parsed = createFormSchema.safeParse(input)
  if (!parsed.success) {
    const fields = fieldErrors(parsed.error)
    return fail(
      Object.keys(fields).length > 0
        ? { code: "invalid", message: "Check the highlighted fields.", fieldErrors: fields }
        : { code: "invalid", message: `The form couldn't be created. ${CHECK_AND_RETRY}` },
    )
  }
  const { title, slug, categoryId, description } = parsed.data
  const { supabase } = auth.admin

  for (let attempt = 1; ; attempt += 1) {
    const chosen = slug ?? (await freeSlug(supabase, slugFromTitle(title)))
    const { data, error } = await supabase.rpc("create_form", {
      p_slug: chosen,
      p_title: title,
      p_category_id: categoryId ?? undefined,
      p_description: description ?? undefined,
    })
    if (!error) {
      const created = createdSchema.parse(data)
      return { ok: true, data: { formId: created.form_id, versionId: created.version_id, slug: chosen } }
    }
    const failure = databaseFailure(error, "The form couldn't be created. Try again.", "create")
    // A link name made here was taken in the moment between looking and creating: look again.
    if (failure.error.code === "slug_taken" && !slug && attempt < SLUG_ATTEMPTS) continue
    return failure
  }
}

// ---------------------------------------------------------------------------
// Autosave
// ---------------------------------------------------------------------------

export interface SaveFormDraftInput {
  versionId: string
  /** The revision the builder last loaded or saved. */
  revision: number
  definition: FormDefinitionInput
}

/**
 * Replaces a draft's content. Refused with `stale_revision` when the draft
 * was saved elsewhere since `revision`, so nothing newer is overwritten.
 */
export async function saveFormDraft(input: SaveFormDraftInput): Promise<FormResult<{ revision: number }>> {
  const auth = await signedInAdmin("save forms")
  if (!auth.ok) return auth

  const versionId = idSchema.safeParse(input?.versionId)
  const revision = revisionSchema.safeParse(input?.revision)
  if (!versionId.success || !revision.success) {
    return fail({ code: "invalid", message: `The form couldn't be saved. ${CHECK_AND_RETRY}` })
  }
  const definition = formDefinitionSchema.safeParse(input.definition)
  if (!definition.success) {
    const problems = problemsFromIssues(definition.error.issues, input.definition)
    return fail({
      code: "invalid",
      message: summarizeProblems(problems, "Some questions need attention before the form can be saved."),
      problems,
    })
  }
  // The builder checks this too; a save this large wouldn't fit in one request.
  const bytes = definitionBytes(definition.data)
  if (bytes > MAX_DEFINITION_BYTES) return fail({ code: "invalid", message: tooLargeMessage(bytes) })

  const { data, error } = await auth.admin.supabase.rpc("save_form_draft", {
    p_version_id: versionId.data,
    p_expected_revision: revision.data,
    p_definition: definition.data,
  })
  if (error) {
    return databaseFailure(error, "The form couldn't be saved. Your changes are still here; try again.", "save")
  }
  return { ok: true, data: { revision: data } }
}

export interface LoadedDraft {
  revision: number
  definition: FormDefinition
}

/**
 * A draft as it's saved now, for the builder to offer after a save conflict:
 * someone saved it from another tab or device, and the administrator chooses
 * between that version and their own.
 */
export async function loadFormDraft(versionId: string): Promise<FormResult<LoadedDraft>> {
  const auth = await signedInAdmin("load forms")
  if (!auth.ok) return auth

  const id = idSchema.safeParse(versionId)
  if (!id.success) return fail({ code: "not_found", message: "This form version no longer exists." })
  let version
  try {
    version = await getFormVersion(auth.admin, id.data)
  } catch (error) {
    console.error("[forms] load draft: loading the version failed:", error)
    return fail({ code: "failed", message: "The saved draft couldn't be loaded. Try again." })
  }
  if (!version) return fail({ code: "not_found", message: "This form version no longer exists." })
  if (version.formStatus === "archived") {
    return fail({ code: "form_archived", message: "This form has been archived. Restore it to edit it." })
  }
  if (version.status !== "draft") {
    return fail({ code: "not_a_draft", message: `Version ${version.versionNumber} is already ${version.status}.` })
  }
  return { ok: true, data: { revision: version.revision, definition: version.definition } }
}

// ---------------------------------------------------------------------------
// Editing a published form
// ---------------------------------------------------------------------------

const draftSchema = z.object({
  version_id: z.uuid(),
  version_number: z.int(),
  revision: z.int(),
  created: z.boolean(),
})

export interface OpenedDraft {
  versionId: string
  versionNumber: number
  revision: number
  /** False when the form already had a draft, which is returned as it is. */
  created: boolean
}

/** The form's draft, made from its live version when it has none. People keep answering the live version meanwhile. */
export async function openFormDraft(formId: string): Promise<FormResult<OpenedDraft>> {
  const auth = await signedInAdmin("edit forms")
  if (!auth.ok) return auth

  const id = idSchema.safeParse(formId)
  if (!id.success) return fail({ code: "not_found", message: "This form no longer exists." })

  const { data, error } = await auth.admin.supabase.rpc("create_draft_version", { p_form_id: id.data })
  if (error) return databaseFailure(error, "The draft couldn't be opened. Try again.", "open draft")
  const draft = draftSchema.parse(data)
  return {
    ok: true,
    data: {
      versionId: draft.version_id,
      versionNumber: draft.version_number,
      revision: draft.revision,
      created: draft.created,
    },
  }
}

// ---------------------------------------------------------------------------
// Publishing
// ---------------------------------------------------------------------------

export interface PublishFormVersionInput {
  versionId: string
  /** The revision the administrator reviewed. A draft saved since then isn't published unseen. */
  revision: number
  changeNote?: string | null
}

const changeNoteSchema = z.preprocess(
  blankToNull,
  z.string().trim().max(1000, "Use 1,000 characters or fewer.").nullable().optional(),
)

/**
 * Puts a draft live, as saved. Runs the builder's own checks first (an empty
 * section, a minimum above its maximum), then the database checks the
 * essentials again inside the same transaction that publishes.
 */
export async function publishFormVersion(
  input: PublishFormVersionInput,
): Promise<FormResult<{ versionNumber: number }>> {
  const auth = await signedInAdmin("publish forms")
  if (!auth.ok) return auth
  const { admin } = auth

  const versionId = idSchema.safeParse(input?.versionId)
  const revision = revisionSchema.safeParse(input?.revision)
  if (!versionId.success || !revision.success) {
    return fail({ code: "invalid", message: `The form couldn't be published. ${CHECK_AND_RETRY}` })
  }
  const changeNote = changeNoteSchema.safeParse(input.changeNote)
  if (!changeNote.success) {
    return fail({
      code: "invalid",
      message: "Check the change note.",
      fieldErrors: { changeNote: changeNote.error.issues[0].message },
    })
  }

  let version
  try {
    version = await getFormVersion(admin, versionId.data)
  } catch (error) {
    console.error("[forms] publish: loading the draft failed:", error)
    return fail({ code: "failed", message: "The form couldn't be published. Try again." })
  }
  // In the order the database refuses them, so the message is the same either way.
  if (!version) return fail({ code: "not_found", message: "This form version no longer exists." })
  if (version.formStatus === "archived") {
    return fail({ code: "form_archived", message: "This form is archived. Restore it before publishing it." })
  }
  if (version.status !== "draft") {
    return fail({ code: "not_a_draft", message: `Version ${version.versionNumber} is already ${version.status}.` })
  }
  if (version.revision !== revision.data) {
    return fail({
      code: "stale_revision",
      message: "The draft changed after you reviewed it. Check the changes, then publish again.",
    })
  }

  const problems = [
    ...version.repairs.map((repair) => ({ questionId: repair.questionId, path: [], message: describeRepair(repair) })),
    ...publishProblems(version.definition, version.earlierKinds),
  ]
  if (problems.length > 0) {
    return fail({
      code: "cannot_publish",
      message: summarizeProblems(problems, `Fix ${problems.length} problems before publishing.`),
      problems,
    })
  }

  const { data, error } = await admin.supabase.rpc("publish_form_version", {
    p_version_id: versionId.data,
    p_expected_revision: revision.data,
    p_change_note: changeNote.data ?? undefined,
  })
  if (error) return databaseFailure(error, "The form couldn't be published. Try again.", "publish")
  refresh()
  return { ok: true, data: { versionNumber: data } }
}

// ---------------------------------------------------------------------------
// Copying a form
// ---------------------------------------------------------------------------

export interface DuplicatedForm {
  formId: string
  versionId: string
  slug: string
  title: string
}

/**
 * A new draft form with the latest content of another: its draft if it has
 * one, otherwise its live version. Named "Copy of …", with a free link name.
 */
export async function duplicateForm(formId: string): Promise<FormResult<DuplicatedForm>> {
  const auth = await signedInAdmin("copy forms")
  if (!auth.ok) return auth
  const { supabase } = auth.admin

  const id = idSchema.safeParse(formId)
  if (!id.success) return fail({ code: "not_found", message: "This form no longer exists." })

  const [form, versions] = await Promise.all([
    supabase.from("forms").select("slug").eq("id", id.data).maybeSingle(),
    supabase.from("form_versions").select("title, status").eq("form_id", id.data).in("status", ["draft", "published"]),
  ])
  if (form.error) return databaseFailure(form.error, "The form couldn't be copied. Try again.", "copy")
  if (versions.error) return databaseFailure(versions.error, "The form couldn't be copied. Try again.", "copy")
  if (!form.data) return fail({ code: "not_found", message: "This form no longer exists." })

  // The content duplicate_form copies: the draft if there is one, otherwise the live version.
  const source =
    versions.data.find((version) => version.status === "draft") ??
    versions.data.find((version) => version.status === "published")
  const title = copyTitle(source?.title ?? form.data.slug)

  for (let attempt = 1; ; attempt += 1) {
    const slug = await freeSlug(supabase, copySlug(form.data.slug))
    const { data, error } = await supabase.rpc("duplicate_form", { p_form_id: id.data, p_slug: slug, p_title: title })
    if (!error) {
      const created = createdSchema.parse(data)
      refresh()
      return { ok: true, data: { formId: created.form_id, versionId: created.version_id, slug, title } }
    }
    const failure = databaseFailure(error, "The form couldn't be copied. Try again.", "copy")
    if (failure.error.code === "slug_taken" && attempt < SLUG_ATTEMPTS) continue
    return failure
  }
}

// ---------------------------------------------------------------------------
// Closing, reopening, archiving and restoring
// ---------------------------------------------------------------------------

const statusSchema = z.enum(Constants.public.Enums.form_status)

/**
 * Moves a form through its lifecycle: published forms can be closed or taken
 * back to draft, and any form can be archived and later restored as a draft.
 * The database refuses the other moves with a message saying why.
 */
export async function setFormStatus(formId: string, status: FormStatus): Promise<FormResult<{ status: FormStatus }>> {
  const auth = await signedInAdmin("change forms")
  if (!auth.ok) return auth

  const id = idSchema.safeParse(formId)
  const next = statusSchema.safeParse(status)
  if (!id.success) return fail({ code: "not_found", message: "This form no longer exists." })
  if (!next.success) return fail({ code: "invalid", message: `That status isn't recognised. ${CHECK_AND_RETRY}` })

  const { data, error } = await auth.admin.supabase.rpc("set_form_status", { p_form_id: id.data, p_status: next.data })
  if (error) return databaseFailure(error, "The form's status couldn't be changed. Try again.", "status change")
  refresh()
  return { ok: true, data: { status: data } }
}
