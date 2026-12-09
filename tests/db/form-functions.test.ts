/**
 * Phase 3 acceptance tests for the builder's database functions (migration 09):
 * "a published version can't be changed, even by a direct API call; a stale
 * autosave is rejected; a form can't have two drafts." Definitions are made with
 * the app's own form model, so these tests also prove the two agree.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import type { PGlite, Transaction } from "@electric-sql/pglite"

import {
  createQuestion,
  formDefinitionSchema,
  type FormDefinition,
  type Question,
  type QuestionOf,
} from "@/lib/forms/definition"
import { QUESTION_TYPE_INFO, QUESTION_TYPES, type QuestionType } from "@/lib/forms/question-types"
import { statusMoves } from "@/lib/forms/status"
import { parseStoredVersion } from "@/lib/forms/stored"

import { ADMIN, USER, seedFixtures, type Fixtures } from "./fixtures"
import { asRole, count, createTestDatabase } from "./harness.mts"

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

interface DbError {
  code?: string
  hint?: string
  message: string
  constraint?: string
}

const asAdmin = <T>(fn: (tx: Transaction) => Promise<T>) => asRole(db, "authenticated", ADMIN(f), fn)

async function call<T>(tx: Transaction, expression: string, params: unknown[] = []): Promise<T> {
  const { rows } = await tx.query<{ result: T }>(`select ${expression} as result`, params)
  return rows[0].result
}

/** Runs `fn` inside a savepoint and returns its error, or null. The transaction carries on either way. */
async function attempt(tx: Transaction, fn: () => Promise<unknown>): Promise<DbError | null> {
  await tx.query("savepoint attempt")
  try {
    await fn()
    await tx.query("release savepoint attempt")
    return null
  } catch (error) {
    await tx.query("rollback to savepoint attempt")
    return error as DbError
  }
}

interface Created {
  form_id: string
  version_id: string
  revision: number
}

const createForm = (tx: Transaction, slug = "event-feedback", title = "Event feedback") =>
  call<Created>(tx, "public.create_form($1, $2)", [slug, title])

const saveDraft = (tx: Transaction, versionId: string, revision: number, definition: unknown) =>
  call<number>(tx, "public.save_form_draft($1, $2, $3)", [versionId, revision, JSON.stringify(definition)])

const createDraft = (tx: Transaction, formId: string) =>
  call<{ version_id: string; version_number: number; revision: number; created: boolean }>(
    tx,
    "public.create_draft_version($1)",
    [formId],
  )

const publish = (tx: Transaction, versionId: string, revision: number, note: string | null = null) =>
  call<number>(tx, "public.publish_form_version($1, $2, $3)", [versionId, revision, note])

const setStatus = (tx: Transaction, formId: string, status: string) =>
  call<string>(tx, "public.set_form_status($1, $2)", [formId, status])

const getVersion = (tx: Transaction, versionId: string) => call<unknown>(tx, "public.get_form_version($1)", [versionId])

let counter = 0

function make<T extends QuestionType>(type: T, changes: Partial<QuestionOf<T>> = {}): QuestionOf<T> {
  counter += 1
  return { ...(createQuestion(type) as QuestionOf<T>), key: `q${counter}`, ...changes }
}

function definition(questions: Question[], title = "Event feedback"): FormDefinition {
  return formDefinitionSchema.parse({ title, description: null, confirmation_message: null, questions })
}

/** A question as stored: options as a list for every type, as the database returns them. */
function stored(question: Question) {
  return {
    id: question.id,
    key: question.key,
    type: question.type,
    title: question.title,
    description: question.description,
    placeholder: question.placeholder,
    is_required: question.is_required,
    validation: question.validation,
    settings: question.settings,
    options: "options" in question ? question.options : [],
  }
}

async function readQuestions(tx: Transaction, versionId: string) {
  const { rows } = await tx.query<ReturnType<typeof stored> & { position: number }>(
    `select q.id, q.key, q.type::text as type, q.title, q.description, q.placeholder, q.is_required,
            q.validation, q.settings, q.position,
            (select coalesce(jsonb_agg(jsonb_build_object('value', o.value, 'label', o.label) order by o.position),
                             '[]'::jsonb)
             from public.question_options o where o.question_id = q.id) as options
     from public.questions q where q.form_version_id = $1 order by q.position`,
    [versionId],
  )
  return rows
}

type QuestionRow = Awaited<ReturnType<typeof readQuestions>>[number]

/** A stored row as a question again: options only on the types that have them. */
function fromRow({ position: _position, options, ...row }: QuestionRow): Question {
  return (QUESTION_TYPE_INFO[row.type].hasOptions ? { ...row, options } : row) as Question
}

const withoutPosition = ({ position: _position, ...row }: QuestionRow) => row
const withoutId = ({ id: _id, ...row }: QuestionRow) => row

async function readVersion(tx: Transaction, versionId: string) {
  const { rows } = await tx.query<{
    title: string
    status: string
    revision: number
    version_number: number
    change_note: string | null
    published_by: string | null
    superseded_at: Date | null
    based_on_version_id: string | null
  }>(
    `select title, status::text as status, revision, version_number, change_note, published_by, superseded_at,
            based_on_version_id
     from public.form_versions where id = $1`,
    [versionId],
  )
  return rows[0]
}

async function readForm(tx: Transaction, formId: string) {
  const { rows } = await tx.query<{
    slug: string
    status: string
    current_version_id: string | null
    first_published_at: Date | null
    closed_at: Date | null
    archived_at: Date | null
    created_by: string | null
    access_code_hash: string | null
  }>(
    `select slug::text as slug, status::text as status, current_version_id, first_published_at, closed_at,
            archived_at, created_by, access_code_hash
     from public.forms where id = $1`,
    [formId],
  )
  return rows[0]
}

/** A small form that can be published. */
function publishable(title = "Event feedback") {
  return definition(
    [
      make("short_text", { key: "name", title: "Your name", is_required: true }),
      make("rating", { key: "overall", title: "How was the event?" }),
    ],
    title,
  )
}

// ---------------------------------------------------------------------------

describe("create_form", () => {
  it("creates a form with an empty first draft", async () => {
    const result = await asAdmin(async (tx) => {
      const created = await createForm(tx, "  Event-Feedback ", "  Event feedback  ")
      return {
        created,
        form: await readForm(tx, created.form_id),
        version: await readVersion(tx, created.version_id),
        questions: await readQuestions(tx, created.version_id),
      }
    })
    expect(result.created.revision).toBe(0)
    expect(result.form).toMatchObject({
      slug: "event-feedback",
      status: "draft",
      current_version_id: null,
      created_by: f.adminId,
    })
    expect(result.version).toMatchObject({ title: "Event feedback", status: "draft", version_number: 1, revision: 0 })
    expect(result.questions).toEqual([])
  })

  it("records the new form in the audit log", async () => {
    const entries = await asAdmin(async (tx) => {
      const created = await createForm(tx)
      return count(
        tx,
        `select 1 from public.audit_logs where entity_id = $1 and action = 'form.created' and actor_id = $2`,
        [created.form_id, f.adminId],
      )
    })
    expect(entries).toBe(1)
  })

  it("refuses a link name that's taken or badly formed", async () => {
    const errors = await asAdmin(async (tx) => [
      await attempt(tx, () => createForm(tx, "weekly-site-report")),
      await attempt(tx, () => createForm(tx, "Event feedback!")),
      await attempt(tx, () => createForm(tx, "ok-slug", "   ")),
    ])
    expect(errors[0]).toMatchObject({ code: "23505", constraint: "forms_slug_key" })
    expect(errors[1]).toMatchObject({ code: "23514", constraint: "forms_slug_format" })
    expect(errors[2]).toMatchObject({ code: "23514", constraint: "form_versions_title_length" })
  })
})

describe("save_form_draft", () => {
  it("saves every question type, in order, and returns the next revision", async () => {
    const questions = QUESTION_TYPES.map((type) => make(type))
    const saved = await asAdmin(async (tx) => {
      const { version_id } = await createForm(tx)
      const revision = await saveDraft(tx, version_id, 0, definition(questions, "All 16 types"))
      return { revision, version: await readVersion(tx, version_id), rows: await readQuestions(tx, version_id) }
    })
    expect(saved.revision).toBe(1)
    expect(saved.version).toMatchObject({ title: "All 16 types", revision: 1 })
    expect(saved.rows.map(withoutPosition)).toEqual(questions.map(stored))
    expect(saved.rows.map((row) => row.position)).toEqual(questions.map((_, index) => index))
  })

  it("reorders, renames, retypes and removes questions in one save", async () => {
    const first = make("short_text", { key: "first" })
    const second = make("number", { key: "second" })
    const colour = make("single_choice", {
      key: "colour",
      options: [
        { value: "red", label: "Red" },
        { value: "blue", label: "Blue" },
      ],
    })
    const extra = make("yes_no", { key: "extra" })

    const rows = await asAdmin(async (tx) => {
      const { version_id } = await createForm(tx)
      await saveDraft(tx, version_id, 0, definition([first, second, colour, extra]))
      // Swap two keys, move the choice question to the top with new options and
      // another type, drop one question and add a new one.
      const after = definition([
        {
          ...colour,
          type: "multiple_choice",
          options: [
            { value: "blue", label: "Blue" },
            { value: "green", label: "Green" },
          ],
        },
        { ...second, key: "first" },
        { ...first, key: "second", title: "Renamed" },
        make("date", { key: "visit" }),
      ])
      await saveDraft(tx, version_id, 1, after)
      return { after, rows: await readQuestions(tx, version_id) }
    })
    expect(rows.rows.map(withoutPosition)).toEqual(rows.after.questions.map(stored))
  })

  it("clears the options of a question that's no longer a choice", async () => {
    const choice = make("dropdown", { key: "site" })
    const rows = await asAdmin(async (tx) => {
      const { version_id } = await createForm(tx)
      await saveDraft(tx, version_id, 0, definition([choice]))
      const { options: _options, ...rest } = choice
      await saveDraft(tx, version_id, 1, definition([{ ...rest, type: "short_text", settings: {} }]))
      return {
        rows: await readQuestions(tx, version_id),
        orphans: await count(tx, "select 1 from public.question_options where question_id = $1", [choice.id]),
      }
    })
    expect(rows.rows[0]).toMatchObject({ type: "short_text", options: [] })
    expect(rows.orphans).toBe(0)
  })

  it("refuses a stale revision and saves nothing", async () => {
    const result = await asAdmin(async (tx) => {
      const { version_id } = await createForm(tx)
      await saveDraft(tx, version_id, 0, publishable("Saved in tab one"))
      const error = await attempt(tx, () => saveDraft(tx, version_id, 0, publishable("Saved in tab two")))
      return { error, version: await readVersion(tx, version_id) }
    })
    expect(result.error).toMatchObject({ code: "P0001", hint: "stale_revision" })
    expect(result.version).toMatchObject({ title: "Saved in tab one", revision: 1 })
  })

  it("refuses to edit a published version", async () => {
    const error = await asAdmin((tx) => attempt(tx, () => saveDraft(tx, f.versionId, 0, publishable())))
    expect(error).toMatchObject({ code: "P0001", hint: "not_a_draft" })
  })

  it("refuses definitions the database can't store safely", async () => {
    const errors = await asAdmin(async (tx) => {
      const { version_id } = await createForm(tx)
      const question = make("short_text", { key: "name" })
      const cases: unknown[] = [
        { title: "No list" },
        { ...publishable(), questions: [question, { ...question, key: "other" }] },
        { ...publishable(), questions: [question, { ...make("short_text"), key: "name" }] },
        { ...publishable(), questions: [{ ...question, options: [{ value: "a", label: "A" }] }] },
        { ...publishable(), questions: [{ ...question, id: f.questionId }] },
      ]
      const results = []
      for (const body of cases) results.push(await attempt(tx, () => saveDraft(tx, version_id, 0, body)))
      return results
    })
    for (const error of errors) expect(error).toMatchObject({ code: "P0001", hint: "invalid_definition" })
    expect(errors.map((error) => error?.message)).toEqual([
      "The form couldn't be read. Reload the page and try again.",
      "Two questions have the same ID.",
      "Two questions have the same key.",
      "Only choice questions have options, and 250 at most.",
      "A question in this draft belongs to another version. Reload the page and try again.",
    ])
  })

  it("refuses anyone but an administrator", async () => {
    const error = await asRole(db, "authenticated", USER(f), (tx) =>
      attempt(tx, () => saveDraft(tx, f.versionId, 0, publishable())),
    )
    expect(error).toMatchObject({ code: "42501" })
  })
})

describe("create_draft_version", () => {
  it("returns the existing draft instead of making a second one", async () => {
    const result = await asAdmin(async (tx) => {
      const created = await createForm(tx)
      return { created, draft: await createDraft(tx, created.form_id) }
    })
    expect(result.draft).toEqual({
      version_id: result.created.version_id,
      version_number: 1,
      revision: 0,
      created: false,
    })
  })

  it("copies the live version into a new draft, with new IDs and the same keys", async () => {
    const result = await asAdmin(async (tx) => {
      const draft = await createDraft(tx, f.formId)
      return {
        draft,
        version: await readVersion(tx, draft.version_id),
        live: await readQuestions(tx, f.versionId),
        copy: await readQuestions(tx, draft.version_id),
      }
    })
    expect(result.draft).toMatchObject({ version_number: 2, revision: 0, created: true })
    expect(result.version).toMatchObject({ status: "draft", based_on_version_id: f.versionId })
    expect(result.copy.map(withoutId)).toEqual(result.live.map(withoutId))
    expect(result.copy.map((row) => row.id)).not.toContain(result.live[0].id)
  })

  it("never lets a form have two drafts, even through direct table access", async () => {
    const error = await asAdmin(async (tx) => {
      await createDraft(tx, f.formId)
      return attempt(tx, () =>
        tx.query("insert into public.form_versions (form_id, version_number, title) values ($1, 3, 'Another')", [
          f.formId,
        ]),
      )
    })
    expect(error).toMatchObject({ code: "23505", constraint: "form_versions_one_draft" })
  })
})

describe("publish_form_version", () => {
  it("puts a first version live", async () => {
    const result = await asAdmin(async (tx) => {
      const { form_id, version_id } = await createForm(tx)
      await saveDraft(tx, version_id, 0, publishable())
      const number = await publish(tx, version_id, 1, "  First version  ")
      return { number, form: await readForm(tx, form_id), version: await readVersion(tx, version_id), version_id }
    })
    expect(result.number).toBe(1)
    expect(result.form).toMatchObject({ status: "published", current_version_id: result.version_id })
    expect(result.form.first_published_at).not.toBeNull()
    expect(result.version).toMatchObject({ status: "published", change_note: "First version", published_by: f.adminId })
  })

  it("supersedes the live version, which stays frozen, even to direct table access", async () => {
    const result = await asAdmin(async (tx) => {
      const draft = await createDraft(tx, f.formId)
      const questions = await readQuestions(tx, draft.version_id)
      const edited = definition(
        questions.map((row) =>
          fromRow(
            row.type === "single_choice"
              ? {
                  ...row,
                  options: [
                    { value: "clear", label: "Clear" },
                    { value: "rain", label: "Rain" },
                  ],
                }
              : row,
          ),
        ),
        "Weekly site report (v2)",
      )
      await saveDraft(tx, draft.version_id, 0, edited)
      const number = await publish(tx, draft.version_id, 1)
      return {
        number,
        draftId: draft.version_id,
        form: await readForm(tx, f.formId),
        old: await readVersion(tx, f.versionId),
        current: await readVersion(tx, draft.version_id),
        errors: [
          await attempt(tx, () =>
            tx.query("update public.form_versions set title = 'Rewritten' where id = $1", [f.versionId]),
          ),
          await attempt(tx, () =>
            tx.query("update public.questions set title = 'Rewritten' where form_version_id = $1", [draft.version_id]),
          ),
          await attempt(tx, () => saveDraft(tx, draft.version_id, 1, edited)),
        ],
      }
    })
    expect(result.number).toBe(2)
    expect(result.form).toMatchObject({ status: "published", current_version_id: result.draftId })
    expect(result.old.status).toBe("superseded")
    expect(result.old.superseded_at).not.toBeNull()
    expect(result.current).toMatchObject({ status: "published", title: "Weekly site report (v2)" })
    expect(result.errors[0]).toMatchObject({ code: "42501" })
    expect(result.errors[1]).toMatchObject({ code: "42501" })
    expect(result.errors[2]).toMatchObject({ code: "P0001", hint: "not_a_draft" })
  })

  it("refuses a draft that changed after it was reviewed", async () => {
    const error = await asAdmin(async (tx) => {
      const { version_id } = await createForm(tx)
      await saveDraft(tx, version_id, 0, publishable())
      return attempt(tx, () => publish(tx, version_id, 0))
    })
    expect(error).toMatchObject({ code: "P0001", hint: "stale_revision" })
  })

  it("refuses a form that can't be filled in", async () => {
    const one = [{ value: "only", label: "Only" }]
    const errors = await asAdmin(async (tx) => {
      const { version_id } = await createForm(tx)
      const results = []
      await saveDraft(tx, version_id, 0, definition([make("section"), make("info")]))
      results.push(await attempt(tx, () => publish(tx, version_id, 1)))
      await saveDraft(tx, version_id, 1, definition([make("dropdown", { title: "Which site?", options: one })]))
      results.push(await attempt(tx, () => publish(tx, version_id, 2)))
      await saveDraft(tx, version_id, 2, definition([make("multiple_choice", { title: "Tools used", options: [] })]))
      results.push(await attempt(tx, () => publish(tx, version_id, 3)))
      return results
    })
    for (const error of errors) expect(error).toMatchObject({ code: "P0001", hint: "cannot_publish" })
    expect(errors.map((error) => error?.message)).toEqual([
      "Add at least one question that people can answer.",
      "“Which site?” needs at least 2 options.",
      "“Tools used” needs at least 1 option.",
    ])
  })

  it("refuses a key whose kind of answer changed since an earlier version", async () => {
    const error = await asAdmin(async (tx) => {
      const draft = await createDraft(tx, f.formId)
      const questions = await readQuestions(tx, draft.version_id)
      const retyped = questions.map((row) =>
        fromRow(
          row.key === "work_progress"
            ? { ...row, type: "short_text", validation: {}, placeholder: null }
            : { ...row, options: [...row.options, { value: "rain", label: "Rain" }] },
        ),
      )
      await saveDraft(tx, draft.version_id, 0, definition(retyped, "Weekly site report"))
      return attempt(tx, () => publish(tx, draft.version_id, 1))
    })
    expect(error).toMatchObject({ code: "P0001", hint: "cannot_publish" })
    expect(error?.message).toContain("“Overall work progress” takes a different kind of answer")
  })

  it("records the publication in the audit log", async () => {
    const entries = await asAdmin(async (tx) => {
      const { version_id } = await createForm(tx)
      await saveDraft(tx, version_id, 0, publishable())
      await publish(tx, version_id, 1)
      return count(
        tx,
        `select 1 from public.audit_logs
         where entity_id = $1 and action = 'form_version.updated' and changes -> 'after' ->> 'status' = 'published'`,
        [version_id],
      )
    })
    expect(entries).toBe(1)
  })
})

describe("duplicate_form", () => {
  it("copies the latest content into a new draft form", async () => {
    const result = await asAdmin(async (tx) => {
      const draft = await createDraft(tx, f.formId)
      const questions = await readQuestions(tx, draft.version_id)
      const extra = make("long_text", { key: "notes", title: "Notes" })
      await saveDraft(tx, draft.version_id, 0, definition([...questions.map(fromRow), extra], "Weekly site report"))
      await tx.query("update public.forms set access_code_hash = $2 where id = $1", [
        f.formId,
        "$2a$10$abcdefghijklmnopqrstuuABCDEFGHIJKLMNOPQRSTUVWXYZ01234",
      ])
      await tx.query("insert into public.form_sites (form_id, site_id) values ($1, $2)", [f.formId, f.siteA1])
      const copy = await call<Created>(tx, "public.duplicate_form($1, $2, $3)", [
        f.formId,
        "weekly-site-report-copy",
        "Copy of weekly site report",
      ])
      return {
        copy,
        form: await readForm(tx, copy.form_id),
        version: await readVersion(tx, copy.version_id),
        source: await readQuestions(tx, draft.version_id),
        questions: await readQuestions(tx, copy.version_id),
        sites: await count(tx, "select 1 from public.form_sites where form_id = $1", [copy.form_id]),
      }
    })
    expect(result.form).toMatchObject({ slug: "weekly-site-report-copy", status: "draft", access_code_hash: null })
    expect(result.version).toMatchObject({ title: "Copy of weekly site report", version_number: 1, status: "draft" })
    expect(result.questions.map((row) => row.key)).toEqual(["work_progress", "weather", "notes"])
    expect(result.questions.map(withoutId)).toEqual(result.source.map(withoutId))
    expect(result.sites).toBe(1)
  })
})

describe("set_form_status", () => {
  it("moves a form through its lifecycle", async () => {
    const states = await asAdmin(async (tx) => {
      const steps: { status: string; closed: boolean; archived: boolean }[] = []
      for (const status of ["closed", "published", "draft", "published", "archived", "draft"]) {
        await setStatus(tx, f.formId, status)
        const form = await readForm(tx, f.formId)
        steps.push({ status: form.status, closed: form.closed_at !== null, archived: form.archived_at !== null })
      }
      return steps
    })
    expect(states).toEqual([
      { status: "closed", closed: true, archived: false },
      { status: "published", closed: false, archived: false },
      { status: "draft", closed: false, archived: false },
      { status: "published", closed: false, archived: false },
      { status: "archived", closed: false, archived: true },
      { status: "draft", closed: false, archived: false },
    ])
  })

  it("refuses changes that skip a step", async () => {
    const errors = await asAdmin(async (tx) => {
      const { form_id } = await createForm(tx)
      const results = [
        await attempt(tx, () => setStatus(tx, form_id, "published")),
        await attempt(tx, () => setStatus(tx, form_id, "closed")),
      ]
      await setStatus(tx, form_id, "archived")
      results.push(await attempt(tx, () => setStatus(tx, form_id, "published")))
      return results
    })
    expect(errors).toMatchObject([
      { hint: "cannot_publish", message: "Publish a version of this form first." },
      { hint: "invalid_status_change", message: "Only a published form can be closed." },
      { hint: "invalid_status_change", message: "Restore the form first." },
    ])
  })

  it("allows exactly the moves the admin screens offer", async () => {
    const STATUSES = ["draft", "published", "closed", "archived"] as const
    let n = 0
    const results = await asAdmin(async (tx) => {
      const live = async () => {
        n += 1
        const { form_id, version_id } = await createForm(tx, `lifecycle-${n}`)
        await saveDraft(tx, version_id, 0, publishable())
        await publish(tx, version_id, 1)
        return form_id
      }
      const moved = async (formId: string, status: string) => {
        await setStatus(tx, formId, status)
        return formId
      }
      const starts = [
        {
          name: "a new draft",
          hasLive: false,
          make: async () => (await createForm(tx, `lifecycle-${(n += 1)}`)).form_id,
        },
        { name: "an unpublished form", hasLive: true, make: async () => moved(await live(), "draft") },
        { name: "a published form", hasLive: true, make: live },
        { name: "a closed form", hasLive: true, make: async () => moved(await live(), "closed") },
        { name: "an archived form", hasLive: false, make: async () => moved(await live(), "archived") },
      ]
      const outcomes: { from: string; to: string; allowed: boolean; offered: boolean }[] = []
      for (const start of starts) {
        for (const to of STATUSES) {
          await tx.query("savepoint move")
          const formId = await start.make()
          const { status } = await readForm(tx, formId)
          if (status !== to) {
            const error = await attempt(tx, () => setStatus(tx, formId, to))
            const offered = statusMoves(status as (typeof STATUSES)[number], start.hasLive).some(
              (move) => move.to === to,
            )
            outcomes.push({ from: start.name, to, allowed: error === null, offered })
          }
          await tx.query("rollback to savepoint move")
        }
      }
      return outcomes
    })
    expect(results).toHaveLength(15)
    for (const outcome of results) expect(outcome.allowed, `${outcome.from} → ${outcome.to}`).toBe(outcome.offered)
  })

  it("keeps an archived form read-only until it's restored", async () => {
    const errors = await asAdmin(async (tx) => {
      const { form_id, version_id } = await createForm(tx)
      await saveDraft(tx, version_id, 0, publishable())
      await setStatus(tx, form_id, "archived")
      return [
        await attempt(tx, () => saveDraft(tx, version_id, 1, publishable())),
        await attempt(tx, () => publish(tx, version_id, 1)),
        await attempt(tx, () => createDraft(tx, form_id)),
      ]
    })
    for (const error of errors) expect(error).toMatchObject({ code: "P0001", hint: "form_archived" })
  })
})

describe("get_form_version", () => {
  it("returns a draft exactly as the builder saved it", async () => {
    const saved = definition(
      QUESTION_TYPES.map((type) => make(type)),
      "All 16 types",
    )
    const result = await asAdmin(async (tx) => {
      const { form_id, version_id } = await createForm(tx)
      await saveDraft(tx, version_id, 0, { ...saved, description: "About the event", confirmation_message: "Thanks!" })
      return { form_id, version_id, raw: await getVersion(tx, version_id) }
    })
    const version = parseStoredVersion(result.raw)
    expect(version).toMatchObject({
      formId: result.form_id,
      slug: "event-feedback",
      formStatus: "draft",
      currentVersionId: null,
      versionId: result.version_id,
      versionNumber: 1,
      status: "draft",
      revision: 1,
      basedOnVersionId: null,
      publishedAt: null,
      repairs: [],
    })
    expect(version.definition).toEqual({ ...saved, description: "About the event", confirmation_message: "Thanks!" })
    expect(version.earlierKinds).toEqual(new Map())
  })

  it("lists the answer kinds of keys in earlier versions", async () => {
    const result = await asAdmin(async (tx) => {
      const draft = await createDraft(tx, f.formId)
      return { draft: await getVersion(tx, draft.version_id), live: await getVersion(tx, f.versionId) }
    })
    const draft = parseStoredVersion(result.draft)
    expect(draft).toMatchObject({ status: "draft", versionNumber: 2, basedOnVersionId: f.versionId })
    expect(draft.earlierKinds).toEqual(
      new Map([
        ["work_progress", "number"],
        ["weather", "choice"],
      ]),
    )
    const live = parseStoredVersion(result.live)
    expect(live).toMatchObject({ status: "published", currentVersionId: f.versionId, repairs: [] })
    expect(live.publishedAt).not.toBeNull()
    expect(live.earlierKinds).toEqual(new Map())
  })

  it("refuses an unknown version, and anyone but an administrator", async () => {
    const missing = await asAdmin((tx) => attempt(tx, () => getVersion(tx, "00000000-0000-4000-8000-000000000000")))
    const outsider = await asRole(db, "authenticated", USER(f), (tx) => attempt(tx, () => getVersion(tx, f.versionId)))
    expect(missing).toMatchObject({ code: "P0001", hint: "not_found" })
    expect(outsider).toMatchObject({ code: "42501" })
  })
})

describe("answer kinds", () => {
  it("are the same in the database and in the app", async () => {
    const { rows } = await db.query<{ type: QuestionType; kind: string }>(
      "select t::text as type, private.answer_kind(t) as kind from unnest(enum_range(null::public.question_type)) t",
    )
    expect(Object.fromEntries(rows.map((row) => [row.type, row.kind]))).toEqual(
      Object.fromEntries(QUESTION_TYPES.map((type) => [type, QUESTION_TYPE_INFO[type].answerKind])),
    )
  })
})
