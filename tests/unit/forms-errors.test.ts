import { describe, expect, it } from "vitest"

import { createQuestion, formDefinitionSchema } from "@/lib/forms/definition"
import {
  formErrorFromDatabase,
  problemsFromIssues,
  SLUG_TAKEN_MESSAGE,
  summarizeProblems,
  type DatabaseError,
  type FormErrorCode,
} from "@/lib/forms/errors"

const FALLBACK = "The form couldn't be saved. Try again."

describe("formErrorFromDatabase", () => {
  it("passes on the database's own refusals, which are written for people", () => {
    const refusals = [
      ["stale_revision", "stale_revision"],
      ["not_a_draft", "not_a_draft"],
      ["form_archived", "form_archived"],
      ["cannot_publish", "cannot_publish"],
      ["invalid_status_change", "invalid_status_change"],
      ["not_found", "not_found"],
      ["invalid_definition", "invalid"],
    ] as const
    for (const [hint, code] of refusals) {
      expect(formErrorFromDatabase({ code: "P0001", hint, message: `Refused: ${hint}` }, FALLBACK)).toEqual({
        code,
        message: `Refused: ${hint}`,
      })
    }
  })

  it("doesn't pass on other exceptions", () => {
    expect(
      formErrorFromDatabase({ code: "P0001", hint: "something_else", message: "Internal detail" }, FALLBACK),
    ).toEqual({ code: "failed", message: FALLBACK })
    expect(formErrorFromDatabase({ code: "P0001", hint: "toString", message: "Internal detail" }, FALLBACK)).toEqual({
      code: "failed",
      message: FALLBACK,
    })
  })

  it("explains a link name that's taken or badly formed", () => {
    expect(
      formErrorFromDatabase(
        { code: "23505", message: 'duplicate key value violates unique constraint "forms_slug_key"' },
        FALLBACK,
      ),
    ).toEqual({ code: "slug_taken", message: SLUG_TAKEN_MESSAGE, fieldErrors: { slug: SLUG_TAKEN_MESSAGE } })
    expect(
      formErrorFromDatabase(
        { code: "23514", message: 'new row for relation "forms" violates check constraint "forms_slug_format"' },
        FALLBACK,
      ),
    ).toMatchObject({ code: "invalid", fieldErrors: { slug: expect.stringContaining("lower-case") } })
  })

  it("describes other failures without database detail", () => {
    const cases: [DatabaseError, FormErrorCode][] = [
      [{ code: "42501", message: "Administrator access is required." }, "forbidden"],
      [{ code: "23514", message: 'violates check constraint "questions_title_length"' }, "invalid"],
      [{ code: "22P02", message: 'invalid input syntax for type uuid: "x"' }, "invalid"],
      [{ code: "PGRST202", message: "Could not find the function public.save_form_draft" }, "failed"],
      [{ code: "", message: "TypeError: fetch failed" }, "failed"],
      [{}, "failed"],
    ]
    for (const [error, code] of cases) {
      const result = formErrorFromDatabase(error, FALLBACK)
      expect(result.code).toBe(code)
      expect(result.message).not.toContain(error.message ?? "<none>")
    }
    expect(formErrorFromDatabase({ code: "PGRST202" }, FALLBACK).message).toContain("Apply the latest migrations")
  })
})

describe("problemsFromIssues", () => {
  it("ties each issue to its question, by ID", () => {
    const good = createQuestion("short_text")
    const bad = { ...createQuestion("rating"), validation: { scale: 50 } }
    const definition = { title: "", description: null, confirmation_message: null, questions: [good, bad] }
    const result = formDefinitionSchema.safeParse(definition)
    expect(result.success).toBe(false)
    expect(problemsFromIssues(result.error!.issues, definition)).toEqual([
      { questionId: null, path: ["title"], message: "Give the form a title." },
      { questionId: bad.id, path: ["validation", "scale"], message: "Use a whole number from 3 to 10." },
    ])
  })

  it("keeps the whole path when the question has no readable ID", () => {
    const definition = { title: "Form", description: null, confirmation_message: null, questions: [{ type: "date" }] }
    const result = formDefinitionSchema.safeParse(definition)
    const problems = problemsFromIssues(result.error!.issues, definition)
    expect(problems.length).toBeGreaterThan(0)
    for (const problem of problems) {
      expect(problem.questionId).toBeNull()
      expect(problem.path.slice(0, 2)).toEqual(["questions", 0])
    }
  })
})

describe("summarizeProblems", () => {
  it("shows a single problem as it is", () => {
    const one = [{ questionId: null, path: [], message: "Add a question." }]
    expect(summarizeProblems(one, "Fix 2 problems.")).toBe("Add a question.")
    expect(summarizeProblems([...one, ...one], "Fix 2 problems.")).toBe("Fix 2 problems.")
  })
})
