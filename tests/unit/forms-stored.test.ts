import { describe, expect, it } from "vitest"

import { createQuestion, MAX_QUESTIONS, type Question, type QuestionOf } from "@/lib/forms/definition"
import type { QuestionType } from "@/lib/forms/question-types"
import { describeRepair, parseStoredVersion, readStoredDefinition } from "@/lib/forms/stored"

function make<T extends QuestionType>(type: T, changes: Partial<QuestionOf<T>> = {}): QuestionOf<T> {
  return { ...(createQuestion(type) as QuestionOf<T>), ...changes }
}

function stored(questions: unknown[], title: unknown = "Site visit") {
  return { title, description: null, confirmation_message: null, questions }
}

describe("readStoredDefinition", () => {
  it("reads a definition the model accepts as it is, filling in defaults", () => {
    const rating = { ...make("rating", { key: "overall" }), validation: {} }
    const name = make("short_text", { key: "name", title: "Your name", is_required: true })
    const { definition, repairs } = readStoredDefinition(stored([name, rating]))
    expect(repairs).toEqual([])
    expect(definition.questions).toEqual([name, { ...rating, validation: { scale: 5 } }])
  })

  it("resets only the parts of a question it can't read", () => {
    const rating = make("rating", { key: "overall", title: "How was it?", is_required: true })
    const { definition, repairs } = readStoredDefinition(
      stored([
        {
          ...rating,
          description: 12,
          validation: { scale: 50 },
          settings: { icon: "heart", low_label: "Poor", colour: "red" },
        },
      ]),
    )
    expect(definition.questions).toEqual([
      { ...rating, description: null, validation: { scale: 5 }, settings: { low_label: "Poor" } },
    ])
    expect(repairs).toEqual([{ questionId: rating.id, label: "How was it?" }])
  })

  it("keeps the rules it can read when others can't be", () => {
    const upload = make("file_upload", { key: "photos" })
    const { definition } = readStoredDefinition(
      stored([{ ...upload, validation: { max_files: 4, max_file_mb: 500, accept: ["image", "video"] } }]),
    )
    expect(definition.questions[0].validation).toEqual({
      max_files: 4,
      max_file_mb: 10,
      accept: ["image", "pdf", "document", "spreadsheet"],
    })
  })

  it("keeps the options that can be read, each value once", () => {
    const choice = make("single_choice", { key: "site", title: "Which site?" })
    const options = [
      { value: "north", label: "North" },
      { value: "North!", label: "Bad value" },
      { value: "north", label: "North again" },
      { value: "south", label: "South" },
    ]
    const { definition, repairs } = readStoredDefinition(stored([{ ...choice, options }]))
    expect(definition.questions[0]).toEqual({
      ...choice,
      options: [
        { value: "north", label: "North" },
        { value: "south", label: "South" },
      ],
    })
    expect(repairs).toEqual([{ questionId: choice.id, label: "Which site?" }])
  })

  it("gives a repeated ID or key a new one", () => {
    const first = make("short_text", { key: "name", title: "Name" })
    const second = make("email", { id: first.id, key: "name", title: "Email address" })
    const { definition, repairs } = readStoredDefinition(stored([first, second]))
    const [kept, mended] = definition.questions
    expect(kept).toEqual(first)
    expect(mended.id).not.toBe(first.id)
    expect(mended).toMatchObject({ type: "email", key: "email_address", title: "Email address" })
    expect(repairs).toEqual([{ questionId: mended.id, label: "Email address" }])
  })

  it("stops a section or information text being required", () => {
    const section = { ...make("section", { title: "Safety" }), is_required: true }
    const { definition } = readStoredDefinition(stored([section]))
    expect(definition.questions[0]).toEqual({ ...section, is_required: false })
  })

  it("leaves out items of no known type", () => {
    const name = make("short_text", { key: "name" })
    const { definition, repairs } = readStoredDefinition(stored([{ type: "signature", title: "Sign here" }, name, 7]))
    expect(definition.questions).toEqual([name])
    expect(repairs).toEqual([
      { questionId: null, label: "A question of an unknown type, which was left out" },
      { questionId: null, label: "A question of an unknown type, which was left out" },
    ])
  })

  it("mends the form's own text", () => {
    const { definition, repairs } = readStoredDefinition({
      title: "   ",
      description: 42,
      confirmation_message: "x".repeat(2001),
      questions: [],
    })
    expect(definition).toEqual({ title: "Untitled form", description: null, confirmation_message: null, questions: [] })
    expect(repairs.map((repair) => repair.label)).toEqual([
      "The form's title",
      "The form's description",
      "The confirmation message",
    ])
  })

  it("makes an empty form of something that isn't one", () => {
    const { definition, repairs } = readStoredDefinition(null)
    expect(definition).toEqual({ title: "Untitled form", description: null, confirmation_message: null, questions: [] })
    expect(repairs.map((repair) => repair.label)).toContain("The list of questions")
  })

  it("keeps the first 250 questions of a longer list", () => {
    const questions: Question[] = Array.from({ length: MAX_QUESTIONS + 2 }, (_, index) =>
      make("short_text", { key: `q${index}` }),
    )
    const { definition, repairs } = readStoredDefinition(stored(questions))
    expect(definition.questions).toEqual(questions.slice(0, MAX_QUESTIONS))
    expect(repairs).toEqual([{ questionId: null, label: "Questions after the first 250, which were left out" }])
  })
})

describe("describeRepair", () => {
  it("names the question, or the part of the form", () => {
    expect(describeRepair({ questionId: "q", label: "Site name" })).toBe(
      "“Site name” had settings that couldn't be read, so they were reset. Check them before publishing.",
    )
    expect(describeRepair({ questionId: null, label: "The form's title" })).toBe(
      "The form's title couldn't be read, so it was reset. Check it before publishing.",
    )
  })
})

describe("parseStoredVersion", () => {
  const formId = "8b4ad5d6-7c38-4d68-9a4e-3a3f1f8f2b10"
  const versionId = "1f0c3a52-9b6e-4f0e-8d0d-5b8f3f8e7c21"
  const name = make("short_text", { key: "name", title: "Your name" })
  const raw = {
    form_id: formId,
    slug: "site-visit",
    form_status: "published",
    current_version_id: versionId,
    version_id: versionId,
    version_number: 3,
    status: "published",
    revision: 12,
    based_on_version_id: null,
    published_at: "2026-12-09T09:30:00.123456+00:00",
    change_note: "Added the name",
    definition: stored([name]),
    earlier_kinds: { name: "text", visit_date: "date" },
  }

  it("puts the database's answer in the app's terms", () => {
    const version = parseStoredVersion(raw)
    expect(version).toEqual({
      formId,
      slug: "site-visit",
      formStatus: "published",
      currentVersionId: versionId,
      versionId,
      versionNumber: 3,
      status: "published",
      revision: 12,
      basedOnVersionId: null,
      publishedAt: "2026-12-09T09:30:00.123456+00:00",
      changeNote: "Added the name",
      definition: stored([name]),
      repairs: [],
      earlierKinds: new Map([
        ["name", "text"],
        ["visit_date", "date"],
      ]),
    })
  })

  it("throws on an answer that isn't the expected shape", () => {
    expect(() => parseStoredVersion({ ...raw, status: "deleted" })).toThrow()
    expect(() => parseStoredVersion({ ...raw, earlier_kinds: { name: "colour" } })).toThrow()
    expect(() => parseStoredVersion(null)).toThrow()
  })
})
