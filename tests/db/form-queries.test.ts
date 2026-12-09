/**
 * The forms list and a form's overview (migration 10), read the way the admin
 * screens read them: as an administrator, through the API role.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import type { PGlite, Transaction } from "@electric-sql/pglite"

import { createQuestion, formDefinitionSchema, type Question } from "@/lib/forms/definition"
import { parseFormList } from "@/lib/forms/list"
import { liveVersion, parseFormOverview } from "@/lib/forms/overview"

import { ADMIN, insertSubmission, USER, seedFixtures, type Fixtures } from "./fixtures"
import { asRole, createTestDatabase } from "./harness.mts"

let db: PGlite
let f: Fixtures

beforeAll(async () => {
  db = await createTestDatabase()
  f = await seedFixtures(db)
})

afterAll(async () => {
  await db?.close()
})

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

interface ListedForm {
  id: string
  slug: string
  status: string
  title: string
  category: { id: string; name: string } | null
  live_version_number: number | null
  draft_version_id: string | null
  draft_version_number: number | null
  has_unpublished_changes: boolean
  question_count: number
  response_count: number
  last_response_at: string | null
  updated_at: string
  created_at: string
}

interface FormList {
  total: number
  counts: Record<string, number>
  forms: ListedForm[]
}

interface ListOptions {
  search?: string | null
  status?: string | null
  categoryId?: string | null
  sort?: string
  limit?: number
  offset?: number
}

const asAdmin = <T>(fn: (tx: Transaction) => Promise<T>) => asRole(db, "authenticated", ADMIN(f), fn)

async function call<T>(tx: Transaction, expression: string, params: unknown[] = []): Promise<T> {
  const { rows } = await tx.query<{ result: T }>(`select ${expression} as result`, params)
  return rows[0].result
}

const list = (tx: Transaction, options: ListOptions = {}) =>
  call<FormList>(tx, "public.list_forms($1, $2::public.form_status, $3, $4, $5, $6)", [
    options.search ?? null,
    options.status ?? null,
    options.categoryId ?? null,
    options.sort ?? "updated",
    options.limit ?? 50,
    options.offset ?? 0,
  ])

const overview = (tx: Transaction, formId: string) =>
  call<Record<string, unknown>>(tx, "public.get_form_overview($1)", [formId])

async function attempt(tx: Transaction, fn: () => Promise<unknown>) {
  await tx.query("savepoint attempt")
  try {
    await fn()
    await tx.query("release savepoint attempt")
    return null
  } catch (error) {
    await tx.query("rollback to savepoint attempt")
    return error as { code?: string; hint?: string; message: string }
  }
}

/** Runs `fn` as the database owner inside the administrator's transaction: for rows the API can't write. */
async function asOwnerWithin<T>(tx: Transaction, fn: () => Promise<T>): Promise<T> {
  await tx.exec("reset role")
  try {
    return await fn()
  } finally {
    await tx.exec("set local role authenticated")
  }
}

async function createForm(tx: Transaction, slug: string, title: string, questions: Question[] = []) {
  const created = await call<{ form_id: string; version_id: string }>(tx, "public.create_form($1, $2)", [slug, title])
  if (questions.length > 0) {
    const definition = formDefinitionSchema.parse({ title, description: null, confirmation_message: null, questions })
    await call(tx, "public.save_form_draft($1, 0, $2)", [created.version_id, JSON.stringify(definition)])
  }
  return created
}

function question(type: Parameters<typeof createQuestion>[0], key: string): Question {
  return { ...createQuestion(type), key } as Question
}

const slugs = (result: FormList) => result.forms.map((form) => form.slug)

// ---------------------------------------------------------------------------

describe("list_forms", () => {
  it("lists every form that isn't archived, with the counts for each status", async () => {
    const result = await asAdmin(async (tx) => {
      await createForm(tx, "event-feedback", "Event feedback")
      const archived = await createForm(tx, "old-survey", "Old survey")
      await call(tx, "public.set_form_status($1, 'archived')", [archived.form_id])
      return list(tx)
    })
    expect(result.total).toBe(3)
    expect(slugs(result).sort()).toEqual(["event-feedback", "safety-check", "weekly-site-report"])
    expect(result.counts).toEqual({ draft: 1, published: 2, archived: 1 })
    // The app reads the same answer without complaint.
    expect(parseFormList(result).counts).toEqual({ all: 3, published: 2, draft: 1, closed: 0, archived: 1 })
  })

  it("shows the newest title, the versions and the questions people answer", async () => {
    const form = await asAdmin(async (tx) => {
      const draft = await call<{ version_id: string }>(tx, "public.create_draft_version($1)", [f.formId])
      const questions = [question("section", "part_one"), question("short_text", "name"), question("date", "visit")]
      const definition = formDefinitionSchema.parse({
        title: "Weekly site report (new)",
        description: null,
        confirmation_message: null,
        questions,
      })
      await call(tx, "public.save_form_draft($1, 0, $2)", [draft.version_id, JSON.stringify(definition)])
      return (await list(tx)).forms.find((row) => row.id === f.formId)
    })
    expect(form).toMatchObject({
      slug: "weekly-site-report",
      status: "published",
      title: "Weekly site report (new)",
      category: null,
      live_version_number: 1,
      draft_version_number: 2,
      has_unpublished_changes: true,
      question_count: 2,
      response_count: 0,
      last_response_at: null,
    })
  })

  it("counts responses, leaving out voided ones", async () => {
    const form = await asAdmin(async (tx) => {
      await asOwnerWithin(tx, async () => {
        for (let i = 0; i < 3; i++) await insertSubmission(tx, { formId: f.formId, versionId: f.versionId })
        await tx.query(
          "update public.submissions set status = 'void' where id = (select id from public.submissions limit 1)",
        )
      })
      return (await list(tx)).forms.find((row) => row.id === f.formId)
    })
    expect(form?.response_count).toBe(2)
    expect(form?.last_response_at).not.toBeNull()
  })

  it("finds forms by title or link name, ignoring case", async () => {
    const results = await asAdmin(async (tx) => {
      await createForm(tx, "event-feedback", "Event Feedback 2026")
      await createForm(tx, "staff-survey", "Staff survey")
      return [
        await list(tx, { search: "  FEEDBACK " }),
        await list(tx, { search: "staff-sur" }),
        await list(tx, { search: "100%_" }),
        await list(tx, { search: "   " }),
      ]
    })
    expect(slugs(results[0])).toEqual(["event-feedback"])
    expect(slugs(results[1])).toEqual(["staff-survey"])
    expect(results[2].total).toBe(0)
    expect(results[3].total).toBe(4)
  })

  it("filters by status and category", async () => {
    const results = await asAdmin(async (tx) => {
      // "Safety" is one of the categories migration 04 creates.
      const { rows } = await tx.query<{ id: string }>("select id from public.form_categories where name = 'Safety'")
      await tx.query("update public.forms set category_id = $1 where id = $2", [rows[0].id, f.otherFormId])
      const created = await createForm(tx, "event-feedback", "Event feedback")
      await call(tx, "public.set_form_status($1, 'archived')", [created.form_id])
      return {
        drafts: await list(tx, { status: "draft" }),
        archived: await list(tx, { status: "archived" }),
        published: await list(tx, { status: "published" }),
        safety: (await list(tx)).forms.find((row) => row.id === f.otherFormId)?.category,
        inCategory: await list(tx, { categoryId: rows[0].id }),
        categoryId: rows[0].id,
      }
    })
    expect(results.drafts.total).toBe(0)
    expect(slugs(results.archived)).toEqual(["event-feedback"])
    expect(slugs(results.published).sort()).toEqual(["safety-check", "weekly-site-report"])
    expect(results.safety).toEqual({ id: results.categoryId, name: "Safety" })
    expect(slugs(results.inCategory)).toEqual(["safety-check"])
  })

  it("sorts by last edit, creation, title or responses", async () => {
    const results = await asAdmin(async (tx) => {
      const zebra = await createForm(tx, "zebra-count", "Zebra count")
      const apple = await createForm(tx, "apple-harvest", "apple harvest")
      await asOwnerWithin(tx, async () => {
        await insertSubmission(tx, { formId: f.otherFormId, versionId: f.otherVersionId })
        // Every row written in one transaction has the same time, so the times
        // are set here, with the triggers that would reset them turned off.
        await tx.exec("set local session_replication_role = replica")
        const times: [string, string, string][] = [
          [zebra.form_id, "1 day", "0 minutes"], // edited last
          [apple.form_id, "0 days", "1 hour"], // created last
          [f.formId, "2 days", "3 hours"],
          [f.otherFormId, "2 days", "4 hours"],
        ]
        for (const [id, created, updated] of times) {
          await tx.query(
            `update public.forms set created_at = now() - $2::interval, updated_at = now() - $3::interval
             where id = $1`,
            [id, created, updated],
          )
          await tx.query("update public.form_versions set updated_at = now() - $2::interval where form_id = $1", [
            id,
            updated,
          ])
        }
        await tx.exec("set local session_replication_role = origin")
      })
      return {
        updated: await list(tx),
        created: await list(tx, { sort: "created" }),
        title: await list(tx, { sort: "title" }),
        responses: await list(tx, { sort: "responses" }),
      }
    })
    expect(slugs(results.updated).slice(0, 2)).toEqual(["zebra-count", "apple-harvest"])
    expect(slugs(results.created).slice(0, 2)).toEqual(["apple-harvest", "zebra-count"])
    // Both fixture forms are titled "Weekly site report": the one edited more recently comes first.
    expect(slugs(results.title)).toEqual(["apple-harvest", "weekly-site-report", "safety-check", "zebra-count"])
    expect(slugs(results.responses)[0]).toBe("safety-check")
  })

  it("returns one page at a time, with the total", async () => {
    const pages = await asAdmin(async (tx) => {
      for (const name of ["a1", "a2", "a3", "a4", "a5"]) await createForm(tx, `form-${name}`, `Form ${name}`)
      return [
        await list(tx, { sort: "title", limit: 3 }),
        await list(tx, { sort: "title", limit: 3, offset: 3 }),
        await list(tx, { sort: "title", limit: 3, offset: 6 }),
        await list(tx, { sort: "title", limit: 1000 }),
      ]
    })
    expect(pages.map((page) => page.total)).toEqual([7, 7, 7, 7])
    expect(pages.map((page) => page.forms.length)).toEqual([3, 3, 1, 7])
    expect(slugs(pages[0])).toEqual(["form-a1", "form-a2", "form-a3"])
    // The two fixture forms share a title, so the tie-break orders them; the pages must follow the same order.
    expect([...slugs(pages[0]), ...slugs(pages[1]), ...slugs(pages[2])]).toEqual(slugs(pages[3]))
  })

  it("refuses an unknown sort order, and anyone but an administrator", async () => {
    const badSort = await asAdmin((tx) => attempt(tx, () => list(tx, { sort: "colour" })))
    const outsider = await asRole(db, "authenticated", USER(f), (tx) => attempt(tx, () => list(tx)))
    expect(badSort).toMatchObject({ code: "P0001", hint: "invalid_sort" })
    expect(outsider).toMatchObject({ code: "42501" })
  })
})

describe("get_form_overview", () => {
  it("returns the form with every version, newest first", async () => {
    const result = await asAdmin(async (tx) => {
      const draft = await call<{ version_id: string }>(tx, "public.create_draft_version($1)", [f.formId])
      await asOwnerWithin(tx, () => insertSubmission(tx, { formId: f.formId, versionId: f.versionId }))
      return { draftId: draft.version_id, overview: await overview(tx, f.formId) }
    })
    expect(result.overview).toMatchObject({
      id: f.formId,
      slug: "weekly-site-report",
      status: "published",
      title: "Weekly site report",
      category: null,
      current_version_id: f.versionId,
      draft_version_id: result.draftId,
      question_count: 2,
      response_count: 1,
      versions: [
        { id: result.draftId, version_number: 2, status: "draft", revision: 0, question_count: 2, response_count: 0 },
        { id: f.versionId, version_number: 1, status: "published", question_count: 2, response_count: 1 },
      ],
    })
    expect(liveVersion(parseFormOverview(result.overview))).toMatchObject({ versionNumber: 1, responseCount: 1 })
  })

  it("refuses an unknown form, and anyone but an administrator", async () => {
    const missing = await asAdmin((tx) => attempt(tx, () => overview(tx, "00000000-0000-4000-8000-000000000000")))
    const outsider = await asRole(db, "authenticated", USER(f), (tx) => attempt(tx, () => overview(tx, f.formId)))
    expect(missing).toMatchObject({ code: "P0001", hint: "not_found" })
    expect(outsider).toMatchObject({ code: "42501" })
  })
})
