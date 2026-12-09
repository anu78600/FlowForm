import { z } from "zod"

import { Constants } from "@/types/database"

import { categorySchema } from "./list"

/** A form's overview page: what get_form_overview (migration 10) returns, checked and in the app's terms. */

const versionSchema = z
  .object({
    id: z.uuid(),
    version_number: z.int(),
    status: z.enum(Constants.public.Enums.version_status),
    title: z.string(),
    revision: z.int(),
    change_note: z.string().nullable(),
    published_at: z.string().nullable(),
    superseded_at: z.string().nullable(),
    updated_at: z.string(),
    question_count: z.int(),
    response_count: z.int(),
  })
  .transform((row) => ({
    id: row.id,
    versionNumber: row.version_number,
    status: row.status,
    title: row.title,
    revision: row.revision,
    changeNote: row.change_note,
    publishedAt: row.published_at,
    supersededAt: row.superseded_at,
    updatedAt: row.updated_at,
    questionCount: row.question_count,
    responseCount: row.response_count,
  }))

export type FormVersionSummary = z.output<typeof versionSchema>

const overviewSchema = z
  .object({
    id: z.uuid(),
    slug: z.string(),
    status: z.enum(Constants.public.Enums.form_status),
    title: z.string(),
    description: z.string().nullable(),
    category: categorySchema,
    current_version_id: z.uuid().nullable(),
    draft_version_id: z.uuid().nullable(),
    created_at: z.string(),
    updated_at: z.string(),
    first_published_at: z.string().nullable(),
    closed_at: z.string().nullable(),
    archived_at: z.string().nullable(),
    question_count: z.int(),
    response_count: z.int(),
    last_response_at: z.string().nullable(),
    versions: z.array(versionSchema),
  })
  .transform((row) => ({
    id: row.id,
    slug: row.slug,
    status: row.status,
    title: row.title,
    description: row.description,
    category: row.category,
    currentVersionId: row.current_version_id,
    draftVersionId: row.draft_version_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    firstPublishedAt: row.first_published_at,
    closedAt: row.closed_at,
    archivedAt: row.archived_at,
    questionCount: row.question_count,
    responseCount: row.response_count,
    lastResponseAt: row.last_response_at,
    /** Newest first. */
    versions: row.versions,
  }))

export type FormOverview = z.output<typeof overviewSchema>

/** What get_form_overview returns. Throws if it isn't what migration 10 returns. */
export function parseFormOverview(raw: unknown): FormOverview {
  return overviewSchema.parse(raw)
}

/** The version people answer, if the form has one. */
export function liveVersion(overview: FormOverview): FormVersionSummary | null {
  return overview.versions.find((version) => version.id === overview.currentVersionId) ?? null
}
