import type { Route } from "next"
import { z } from "zod"

import { Constants } from "@/types/database"

import type { FormStatus } from "./stored"

/**
 * The forms list: its state in the address (search, tab, category, sort,
 * page), and what list_forms (migration 10) returns, checked and in the app's
 * terms.
 */

export const FORM_LIST_SORTS = ["updated", "created", "title", "responses"] as const
export type FormListSort = (typeof FORM_LIST_SORTS)[number]

export const FORM_LIST_SORT_LABELS: Record<FormListSort, string> = {
  updated: "Last edited",
  created: "Newest",
  title: "Title, A to Z",
  responses: "Most responses",
}

/** The list's tabs: every form that isn't archived, then one per status. */
export const FORM_LIST_TABS = ["all", "published", "draft", "closed", "archived"] as const
export type FormListTab = (typeof FORM_LIST_TABS)[number]

export const FORM_LIST_PAGE_SIZE = 25
export const FORM_SEARCH_MAX_LENGTH = 100

export interface FormListParams {
  q: string
  tab: FormListTab
  /** A category's ID, or null for every category. */
  category: string | null
  sort: FormListSort
  /** From 1. */
  page: number
}

type SearchParams = Record<string, string | string[] | undefined>

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value)

function oneOf<T extends string>(options: readonly T[], value: string | undefined, fallback: T): T {
  return options.find((option) => option === value) ?? fallback
}

/** The list's state from the address. Anything unrecognised is left at its default. */
export function parseFormListParams(searchParams: SearchParams): FormListParams {
  const category = first(searchParams.category)?.toLowerCase()
  const page = Number(first(searchParams.page))
  return {
    q: (first(searchParams.q) ?? "").trim().slice(0, FORM_SEARCH_MAX_LENGTH),
    tab: oneOf(FORM_LIST_TABS, first(searchParams.status), "all"),
    category: category && z.uuid().safeParse(category).success ? category : null,
    sort: oneOf(FORM_LIST_SORTS, first(searchParams.sort), "updated"),
    page: Number.isSafeInteger(page) && page >= 1 ? page : 1,
  }
}

/**
 * The list's address with `changes` applied, leaving defaults out. Any change
 * other than the page goes back to the first page.
 */
export function formListHref(params: FormListParams, changes: Partial<FormListParams> = {}): Route {
  const next: FormListParams = { ...params, ...changes, page: changes.page ?? 1 }
  const query = new URLSearchParams()
  if (next.q) query.set("q", next.q)
  if (next.tab !== "all") query.set("status", next.tab)
  if (next.category) query.set("category", next.category)
  if (next.sort !== "updated") query.set("sort", next.sort)
  if (next.page > 1) query.set("page", String(next.page))
  const search = query.toString()
  return (search ? `/admin/forms?${search}` : "/admin/forms") as Route
}

/** Whether the list is narrowed by a search or a filter, so an empty page means "no matches" rather than "no forms". */
export function isFiltered(params: FormListParams): boolean {
  return params.q !== "" || params.tab !== "all" || params.category !== null
}

/** The arguments list_forms takes for this state. */
export function listFormsArgs(params: FormListParams) {
  return {
    p_search: params.q || undefined,
    p_status: params.tab === "all" ? undefined : params.tab,
    p_category_id: params.category ?? undefined,
    p_sort: params.sort,
    p_limit: FORM_LIST_PAGE_SIZE,
    p_offset: (params.page - 1) * FORM_LIST_PAGE_SIZE,
  }
}

// ---------------------------------------------------------------------------
// What list_forms returns
// ---------------------------------------------------------------------------

export const categorySchema = z.object({ id: z.uuid(), name: z.string() }).nullable()

export type FormCategory = NonNullable<z.infer<typeof categorySchema>>

const listedFormSchema = z
  .object({
    id: z.uuid(),
    slug: z.string(),
    status: z.enum(Constants.public.Enums.form_status),
    title: z.string(),
    category: categorySchema,
    live_version_number: z.int().nullable(),
    draft_version_id: z.uuid().nullable(),
    draft_version_number: z.int().nullable(),
    has_unpublished_changes: z.boolean(),
    question_count: z.int(),
    response_count: z.int(),
    last_response_at: z.string().nullable(),
    updated_at: z.string(),
    created_at: z.string(),
  })
  .transform((row) => ({
    id: row.id,
    slug: row.slug,
    status: row.status,
    title: row.title,
    category: row.category,
    liveVersionNumber: row.live_version_number,
    draftVersionId: row.draft_version_id,
    draftVersionNumber: row.draft_version_number,
    /** A published form whose draft has changes that aren't live yet. */
    hasUnpublishedChanges: row.has_unpublished_changes,
    /** Questions people answer, leaving out sections and information text. */
    questionCount: row.question_count,
    /** Responses that weren't voided. */
    responseCount: row.response_count,
    lastResponseAt: row.last_response_at,
    updatedAt: row.updated_at,
    createdAt: row.created_at,
  }))

export type FormListItem = z.output<typeof listedFormSchema>

const formListSchema = z
  .object({
    total: z.int(),
    counts: z.record(z.string(), z.int()),
    forms: z.array(listedFormSchema),
  })
  .transform(({ total, counts, forms }) => {
    const n = (status: FormStatus) => counts[status] ?? 0
    return {
      /** Forms matching the search and filters, across every page. */
      total,
      forms,
      /** Forms in each tab, ignoring the search and filters. */
      counts: {
        all: n("draft") + n("published") + n("closed"),
        published: n("published"),
        draft: n("draft"),
        closed: n("closed"),
        archived: n("archived"),
      } satisfies Record<FormListTab, number>,
    }
  })

export type FormList = z.output<typeof formListSchema>

/** What list_forms returns. Throws if it isn't what migration 10 returns. */
export function parseFormList(raw: unknown): FormList {
  return formListSchema.parse(raw)
}
