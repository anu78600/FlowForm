/**
 * The form builder's server actions, with the session and the database faked:
 * what each one accepts, refuses and sends to the database functions of
 * migration 09. The functions themselves are tested on a real database in
 * tests/db/form-functions.test.ts.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { refresh } from "next/cache"

import {
  createQuestion,
  formDefinitionSchema,
  MAX_OPTIONS,
  type FormDefinition,
  type Question,
} from "@/lib/forms/definition"
import {
  createForm,
  duplicateForm,
  loadFormDraft,
  openFormDraft,
  publishFormVersion,
  saveFormDraft,
  setFormStatus,
} from "@/server/actions/forms"

const session = vi.hoisted(() => ({ preview: false, signedOut: false, supabase: null as unknown }))

vi.mock("next/cache", () => ({ refresh: vi.fn() }))

vi.mock("@/server/auth", () => {
  class NotAuthorisedError extends Error {}
  return {
    NotAuthorisedError,
    assertAdmin: vi.fn(async () => {
      if (session.signedOut) throw new NotAuthorisedError()
      if (session.preview) return { status: "preview" }
      return { status: "admin", userId: "admin", email: "admin@example.com", supabase: session.supabase }
    }),
  }
})

// ---------------------------------------------------------------------------
// A fake Supabase client: answers are queued per function or table, and every
// call is recorded.
// ---------------------------------------------------------------------------

interface Answer {
  data?: unknown
  error?: { code?: string; message?: string; hint?: string }
}

let rpcAnswers: Map<string, Answer[]>
let tableAnswers: Map<string, Answer[]>
let rpcCalls: { fn: string; args: Record<string, unknown> }[]
let tableCalls: string[][]

function nextAnswer(queues: Map<string, Answer[]>, name: string) {
  const queue = queues.get(name) ?? []
  const answer = queue.length > 1 ? queue.shift()! : (queue[0] ?? {})
  return { data: answer.data ?? null, error: answer.error ?? null }
}

/** A query builder: every method returns it, and awaiting it gives the table's next answer. */
function query(table: string) {
  const steps = [table]
  const builder: object = new Proxy(
    {},
    {
      get(_, property) {
        if (property === "then") {
          return (resolve: (value: unknown) => void) => {
            tableCalls.push(steps)
            resolve(nextAnswer(tableAnswers, table))
          }
        }
        return (...args: unknown[]) => {
          steps.push(`${String(property)}(${args.map((arg) => JSON.stringify(arg)).join(", ")})`)
          return builder
        }
      },
    },
  )
  return builder
}

beforeEach(() => {
  rpcAnswers = new Map()
  tableAnswers = new Map()
  rpcCalls = []
  tableCalls = []
  session.preview = false
  session.signedOut = false
  session.supabase = {
    rpc: async (fn: string, args: Record<string, unknown>) => {
      rpcCalls.push({ fn, args })
      return nextAnswer(rpcAnswers, fn)
    },
    from: (table: string) => query(table),
  }
  vi.mocked(refresh).mockClear()
  vi.spyOn(console, "error").mockImplementation(() => {})
})

afterEach(() => {
  vi.restoreAllMocks()
})

const answer = (fn: string, ...answers: Answer[]) => rpcAnswers.set(fn, answers)
const rows = (table: string, ...answers: Answer[]) => tableAnswers.set(table, answers)
const called = (fn: string) => rpcCalls.filter((call) => call.fn === fn)

const FORM_ID = "8b4ad5d6-7c38-4d68-9a4e-3a3f1f8f2b10"
const VERSION_ID = "1f0c3a52-9b6e-4f0e-8d0d-5b8f3f8e7c21"
const SLUG_TAKEN = { code: "23505", message: 'duplicate key value violates unique constraint "forms_slug_key"' }

function definition(questions: Question[]): FormDefinition {
  return formDefinitionSchema.parse({ title: "Site visit", description: null, confirmation_message: null, questions })
}

/** What get_form_version returns for a version of FORM_ID. */
function storedVersion(content: FormDefinition, changes: Record<string, unknown> = {}) {
  return {
    form_id: FORM_ID,
    slug: "site-visit",
    form_status: "draft",
    current_version_id: null,
    version_id: VERSION_ID,
    version_number: 1,
    status: "draft",
    revision: 4,
    based_on_version_id: null,
    published_at: null,
    change_note: null,
    definition: content,
    earlier_kinds: {},
    ...changes,
  }
}

const ready = () =>
  definition([{ ...createQuestion("short_text"), key: "name", title: "Your name", is_required: true } as Question])

// ---------------------------------------------------------------------------

describe("every action", () => {
  const actions = {
    createForm: () => createForm({ title: "Site visit" }),
    saveFormDraft: () => saveFormDraft({ versionId: VERSION_ID, revision: 0, definition: ready() }),
    openFormDraft: () => openFormDraft(FORM_ID),
    loadFormDraft: () => loadFormDraft(VERSION_ID),
    publishFormVersion: () => publishFormVersion({ versionId: VERSION_ID, revision: 4 }),
    duplicateForm: () => duplicateForm(FORM_ID),
    setFormStatus: () => setFormStatus(FORM_ID, "closed"),
  }

  it("saves nothing in preview mode, and says why", async () => {
    session.preview = true
    for (const [name, run] of Object.entries(actions)) {
      const result = await run()
      expect(result, name).toMatchObject({ ok: false, error: { code: "preview" } })
      expect(!result.ok && result.error.message, name).toMatch(/^Preview mode: connect the database to /)
    }
    expect(rpcCalls).toEqual([])
    expect(tableCalls).toEqual([])
  })

  it("asks a signed-out visitor to sign in", async () => {
    session.signedOut = true
    for (const [name, run] of Object.entries(actions)) {
      expect(await run(), name).toMatchObject({ ok: false, error: { code: "signed_out" } })
    }
    expect(rpcCalls).toEqual([])
  })

  it("passes on other failures of the session check", async () => {
    const { assertAdmin } = await import("@/server/auth")
    vi.mocked(assertAdmin).mockRejectedValueOnce(new Error("Could not check administrator access"))
    await expect(createForm({ title: "Site visit" })).rejects.toThrow("Could not check administrator access")
  })
})

describe("createForm", () => {
  it("makes the link name from the title, taking the next free one", async () => {
    rows("forms", { data: [{ slug: "site-visit" }, { slug: "site-visit-2" }, { slug: "site-visit-plan" }] })
    answer("create_form", { data: { form_id: FORM_ID, version_id: VERSION_ID, revision: 0 } })

    const result = await createForm({ title: "  Site visit ", slug: " ", categoryId: "", description: "" })

    expect(result).toEqual({ ok: true, data: { formId: FORM_ID, versionId: VERSION_ID, slug: "site-visit-3" } })
    expect(tableCalls).toEqual([["forms", 'select("slug")', 'like("slug", "site-visit%")', "limit(1000)"]])
    expect(called("create_form")).toEqual([
      {
        fn: "create_form",
        args: { p_slug: "site-visit-3", p_title: "Site visit", p_category_id: undefined, p_description: undefined },
      },
    ])
  })

  it("uses a link name as given, and says when it's taken", async () => {
    answer("create_form", { error: SLUG_TAKEN })
    const result = await createForm({ title: "Site visit", slug: "  Visits-2026 " })
    expect(result).toEqual({
      ok: false,
      error: {
        code: "slug_taken",
        message: "Another form already uses this link name.",
        fieldErrors: { slug: "Another form already uses this link name." },
      },
    })
    expect(called("create_form").map((call) => call.args.p_slug)).toEqual(["visits-2026"])
    expect(tableCalls).toEqual([])
  })

  it("looks again when a made-up link name is taken in the meantime", async () => {
    rows("forms", { data: [] }, { data: [{ slug: "site-visit" }] })
    answer("create_form", { error: SLUG_TAKEN }, { data: { form_id: FORM_ID, version_id: VERSION_ID, revision: 0 } })
    const result = await createForm({ title: "Site visit" })
    expect(result).toMatchObject({ ok: true, data: { slug: "site-visit-2" } })
    expect(called("create_form").map((call) => call.args.p_slug)).toEqual(["site-visit", "site-visit-2"])
  })

  it("refuses bad input before calling the database", async () => {
    const results = [
      await createForm({ title: "   " }),
      await createForm({ title: "Site visit", slug: "Site visit!" }),
      await createForm({ title: "Site visit", categoryId: "construction" }),
      await createForm({ title: "Site visit", status: "published" } as never),
    ]
    expect(results.map((result) => !result.ok && result.error.fieldErrors)).toEqual([
      { title: "Give the form a title." },
      { slug: "Use lower-case letters and digits, with single hyphens between words." },
      { categoryId: "Choose a category from the list." },
      undefined,
    ])
    expect(results[3]).toMatchObject({
      error: { message: "The form couldn't be created. Reload the page and try again." },
    })
    for (const result of results) expect(result).toMatchObject({ ok: false, error: { code: "invalid" } })
    expect(rpcCalls).toEqual([])
  })

  it("keeps database details out of the message", async () => {
    answer("create_form", { error: { code: "08006", message: "connection to 10.0.0.4 failed" } })
    expect(await createForm({ title: "Site visit", slug: "site-visit" })).toEqual({
      ok: false,
      error: { code: "failed", message: "The form couldn't be created. Try again." },
    })
  })
})

describe("saveFormDraft", () => {
  it("saves a valid draft and returns its new revision", async () => {
    answer("save_form_draft", { data: 8 })
    const content = ready()
    const result = await saveFormDraft({ versionId: VERSION_ID, revision: 7, definition: content })
    expect(result).toEqual({ ok: true, data: { revision: 8 } })
    expect(called("save_form_draft")).toEqual([
      {
        fn: "save_form_draft",
        args: { p_version_id: VERSION_ID, p_expected_revision: 7, p_definition: content },
      },
    ])
    expect(refresh).not.toHaveBeenCalled()
  })

  it("refuses a definition the form model doesn't accept, naming the question", async () => {
    const bad = { ...createQuestion("rating"), validation: { scale: 40 } }
    const result = await saveFormDraft({
      versionId: VERSION_ID,
      revision: 7,
      definition: { title: "Site visit", description: null, confirmation_message: null, questions: [bad] } as never,
    })
    expect(result).toEqual({
      ok: false,
      error: {
        code: "invalid",
        message: "Use a whole number from 3 to 10.",
        problems: [{ questionId: bad.id, path: ["validation", "scale"], message: "Use a whole number from 3 to 10." }],
      },
    })
    expect(rpcCalls).toEqual([])
  })

  it("refuses a missing version or revision", async () => {
    for (const input of [
      { versionId: "not-a-uuid", revision: 1, definition: ready() },
      { versionId: VERSION_ID, revision: -1, definition: ready() },
      { versionId: VERSION_ID, revision: 1.5, definition: ready() },
      null,
    ]) {
      expect(await saveFormDraft(input as never)).toMatchObject({ ok: false, error: { code: "invalid" } })
    }
    expect(rpcCalls).toEqual([])
  })

  it("refuses a draft too large for one save", async () => {
    const options = Array.from({ length: MAX_OPTIONS }, (_, i) => ({
      value: `v${i}`,
      label: `${"x".repeat(250)} ${i}`,
    }))
    const lists = Array.from(
      { length: 20 },
      (_, i) => ({ ...createQuestion("dropdown"), key: `list_${i}`, title: `List ${i}`, options }) as Question,
    )
    const result = await saveFormDraft({ versionId: VERSION_ID, revision: 7, definition: definition(lists) })
    expect(result).toMatchObject({ ok: false, error: { code: "invalid" } })
    expect(!result.ok && result.error.message).toMatch(
      /^This form is too large to save: 1,\d{3} KB, and a save holds 1,000 KB\./,
    )
    expect(rpcCalls).toEqual([])
  })

  it("reports a save made elsewhere in the meantime", async () => {
    const message = "This draft was saved somewhere else since you opened it."
    answer("save_form_draft", { error: { code: "P0001", hint: "stale_revision", message } })
    expect(await saveFormDraft({ versionId: VERSION_ID, revision: 3, definition: ready() })).toEqual({
      ok: false,
      error: { code: "stale_revision", message },
    })
  })
})

describe("loadFormDraft", () => {
  it("returns the draft as it's saved now, with its revision", async () => {
    const content = ready()
    answer("get_form_version", { data: storedVersion(content, { revision: 9 }) })
    expect(await loadFormDraft(VERSION_ID)).toEqual({ ok: true, data: { revision: 9, definition: content } })
    expect(called("get_form_version")).toEqual([{ fn: "get_form_version", args: { p_version_id: VERSION_ID } }])
  })

  it("says when the draft is gone, published or archived", async () => {
    answer("get_form_version", { error: { code: "P0001", hint: "not_found", message: "Not found" } })
    expect(await loadFormDraft(VERSION_ID)).toMatchObject({ ok: false, error: { code: "not_found" } })

    answer("get_form_version", { data: storedVersion(ready(), { status: "published", version_number: 3 }) })
    expect(await loadFormDraft(VERSION_ID)).toEqual({
      ok: false,
      error: { code: "not_a_draft", message: "Version 3 is already published." },
    })

    answer("get_form_version", { data: storedVersion(ready(), { form_status: "archived" }) })
    expect(await loadFormDraft(VERSION_ID)).toMatchObject({ ok: false, error: { code: "form_archived" } })
  })

  it("treats an address that isn't a version as missing", async () => {
    expect(await loadFormDraft("not-a-uuid")).toMatchObject({ ok: false, error: { code: "not_found" } })
    expect(rpcCalls).toEqual([])
  })

  it("reports a failure to load without detail", async () => {
    answer("get_form_version", { error: { code: "08006", message: "connection to 10.0.0.4 failed" } })
    expect(await loadFormDraft(VERSION_ID)).toEqual({
      ok: false,
      error: { code: "failed", message: "The saved draft couldn't be loaded. Try again." },
    })
  })
})

describe("openFormDraft", () => {
  it("returns the draft to edit", async () => {
    answer("create_draft_version", { data: { version_id: VERSION_ID, version_number: 3, revision: 0, created: true } })
    expect(await openFormDraft(FORM_ID)).toEqual({
      ok: true,
      data: { versionId: VERSION_ID, versionNumber: 3, revision: 0, created: true },
    })
    expect(called("create_draft_version")[0].args).toEqual({ p_form_id: FORM_ID })
  })

  it("treats an address that isn't a form as missing", async () => {
    expect(await openFormDraft("../settings")).toMatchObject({ ok: false, error: { code: "not_found" } })
    expect(rpcCalls).toEqual([])
  })
})

describe("publishFormVersion", () => {
  it("publishes the draft as reviewed, with the change note", async () => {
    answer("get_form_version", { data: storedVersion(ready()) })
    answer("publish_form_version", { data: 1 })
    const result = await publishFormVersion({ versionId: VERSION_ID, revision: 4, changeNote: "  First version " })
    expect(result).toEqual({ ok: true, data: { versionNumber: 1 } })
    expect(called("publish_form_version")[0].args).toEqual({
      p_version_id: VERSION_ID,
      p_expected_revision: 4,
      p_change_note: "First version",
    })
    expect(refresh).toHaveBeenCalledOnce()
  })

  it("runs the builder's checks on the saved draft first", async () => {
    const section = createQuestion("section")
    const rating = { ...createQuestion("rating"), key: "progress", title: "Progress" } as Question
    answer("get_form_version", {
      data: storedVersion(definition([rating, section]), { earlier_kinds: { progress: "text" } }),
    })
    const result = await publishFormVersion({ versionId: VERSION_ID, revision: 4 })
    expect(result).toMatchObject({
      ok: false,
      error: {
        code: "cannot_publish",
        message: "Fix 2 problems before publishing.",
        problems: [
          { questionId: rating.id, path: ["key"] },
          { questionId: section.id, message: "This section is empty. Add questions after it, or remove it." },
        ],
      },
    })
    expect(called("publish_form_version")).toEqual([])
  })

  it("refuses a draft saved since it was reviewed, or one already published", async () => {
    answer("get_form_version", { data: storedVersion(ready(), { revision: 5 }) })
    expect(await publishFormVersion({ versionId: VERSION_ID, revision: 4 })).toMatchObject({
      ok: false,
      error: { code: "stale_revision" },
    })
    answer("get_form_version", { data: storedVersion(ready(), { status: "published", version_number: 2 }) })
    expect(await publishFormVersion({ versionId: VERSION_ID, revision: 4 })).toEqual({
      ok: false,
      error: { code: "not_a_draft", message: "Version 2 is already published." },
    })
    answer("get_form_version", { data: storedVersion(definition([]), { form_status: "archived" }) })
    expect(await publishFormVersion({ versionId: VERSION_ID, revision: 4 })).toMatchObject({
      ok: false,
      error: { code: "form_archived" },
    })
    answer("get_form_version", {
      error: { code: "P0001", hint: "not_found", message: "This form version no longer exists." },
    })
    expect(await publishFormVersion({ versionId: VERSION_ID, revision: 4 })).toMatchObject({
      ok: false,
      error: { code: "not_found" },
    })
    expect(called("publish_form_version")).toEqual([])
  })

  it("won't publish questions whose settings had to be reset", async () => {
    const rating = { ...createQuestion("rating"), key: "overall", title: "Overall" }
    const stored = storedVersion(ready())
    answer("get_form_version", {
      data: {
        ...stored,
        definition: {
          ...stored.definition,
          questions: [...ready().questions, { ...rating, validation: { scale: 99 } }],
        },
      },
    })
    expect(await publishFormVersion({ versionId: VERSION_ID, revision: 4 })).toMatchObject({
      ok: false,
      error: {
        code: "cannot_publish",
        problems: [{ questionId: rating.id, message: expect.stringContaining("reset") }],
      },
    })
  })

  it("refuses a change note that's too long", async () => {
    expect(
      await publishFormVersion({ versionId: VERSION_ID, revision: 4, changeNote: "x".repeat(1001) }),
    ).toMatchObject({
      ok: false,
      error: { code: "invalid", fieldErrors: { changeNote: "Use 1,000 characters or fewer." } },
    })
    expect(rpcCalls).toEqual([])
  })

  it("reports a failure to load the draft without detail", async () => {
    answer("get_form_version", { error: { code: "08006", message: "connection to 10.0.0.4 failed" } })
    expect(await publishFormVersion({ versionId: VERSION_ID, revision: 4 })).toEqual({
      ok: false,
      error: { code: "failed", message: "The form couldn't be published. Try again." },
    })
  })
})

describe("duplicateForm", () => {
  it("copies the latest content under a free name", async () => {
    rows("forms", { data: { slug: "site-visit" } }, { data: [{ slug: "site-visit" }, { slug: "site-visit-copy" }] })
    rows("form_versions", {
      data: [
        { title: "Site visit", status: "published" },
        { title: "Site visit (new questions)", status: "draft" },
      ],
    })
    answer("duplicate_form", { data: { form_id: FORM_ID, version_id: VERSION_ID, revision: 0 } })

    const result = await duplicateForm(FORM_ID)

    expect(result).toEqual({
      ok: true,
      data: {
        formId: FORM_ID,
        versionId: VERSION_ID,
        slug: "site-visit-copy-2",
        title: "Copy of Site visit (new questions)",
      },
    })
    expect(called("duplicate_form")[0].args).toEqual({
      p_form_id: FORM_ID,
      p_slug: "site-visit-copy-2",
      p_title: "Copy of Site visit (new questions)",
    })
    expect(refresh).toHaveBeenCalledOnce()
  })

  it("says when the form no longer exists", async () => {
    rows("forms", { data: null })
    rows("form_versions", { data: [] })
    expect(await duplicateForm(FORM_ID)).toMatchObject({ ok: false, error: { code: "not_found" } })
    expect(rpcCalls).toEqual([])
  })
})

describe("setFormStatus", () => {
  it("changes the status and refreshes the page", async () => {
    answer("set_form_status", { data: "closed" })
    expect(await setFormStatus(FORM_ID, "closed")).toEqual({ ok: true, data: { status: "closed" } })
    expect(called("set_form_status")[0].args).toEqual({ p_form_id: FORM_ID, p_status: "closed" })
    expect(refresh).toHaveBeenCalledOnce()
  })

  it("passes on the database's reason for refusing a change", async () => {
    const message = "Only a published form can be closed."
    answer("set_form_status", { error: { code: "P0001", hint: "invalid_status_change", message } })
    expect(await setFormStatus(FORM_ID, "closed")).toEqual({
      ok: false,
      error: { code: "invalid_status_change", message },
    })
    expect(refresh).not.toHaveBeenCalled()
  })

  it("refuses a status that doesn't exist", async () => {
    expect(await setFormStatus(FORM_ID, "deleted" as never)).toMatchObject({ ok: false, error: { code: "invalid" } })
    expect(rpcCalls).toEqual([])
  })
})
