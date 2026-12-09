import { describe, expect, it } from "vitest"

import {
  changeQuestionType,
  copyTitle,
  createQuestion,
  definitionBytes,
  FILE_KINDS,
  formatBytes,
  formDefinitionSchema,
  MAX_QUESTIONS,
  publishProblems,
  questionSchema,
  type FormDefinition,
  type Question,
  type QuestionOf,
} from "@/lib/forms/definition"
import { QUESTION_TYPE_INFO, QUESTION_TYPES, type QuestionType } from "@/lib/forms/question-types"

let counter = 0

/** A question of `type` with a fresh key, and any fields changed. */
function make<T extends QuestionType>(type: T, changes: Partial<QuestionOf<T>> = {}): QuestionOf<T> {
  counter += 1
  return { ...(createQuestion(type) as QuestionOf<T>), key: `q${counter}`, ...changes }
}

function form(...questions: Question[]): FormDefinition {
  return formDefinitionSchema.parse({ title: "Site report", description: null, confirmation_message: null, questions })
}

/** Each problem as "path: message", for compact assertions. */
function issuesOf(input: unknown): string[] {
  const result = formDefinitionSchema.safeParse(input)
  return result.success ? [] : result.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`)
}

function definitionWith(question: unknown) {
  return { title: "Site report", description: null, confirmation_message: null, questions: [question] }
}

function problemsOf(definition: FormDefinition): string[] {
  return publishProblems(definition).map((problem) => problem.message)
}

describe("createQuestion", () => {
  it("makes a valid question of every type", () => {
    for (const type of QUESTION_TYPES) {
      const question = createQuestion(type)
      expect(questionSchema.parse(question)).toEqual(question)
      expect(question.title).toBe(QUESTION_TYPE_INFO[type].defaultTitle)
      expect(question.is_required).toBe(false)
      expect("options" in question).toBe(QUESTION_TYPE_INFO[type].hasOptions)
    }
  })

  it("fills in each type's defaults", () => {
    expect(createQuestion("rating").validation).toEqual({ scale: 5 })
    expect(createQuestion("file_upload").validation).toEqual({
      max_files: 1,
      max_file_mb: 10,
      accept: [...FILE_KINDS],
    })
    expect(make("single_choice").options).toEqual([
      { value: "option_1", label: "Option 1" },
      { value: "option_2", label: "Option 2" },
    ])
  })

  it("gives each question its own ID and a free key", () => {
    const first = createQuestion("short_text")
    const second = createQuestion("short_text", [first.key])
    expect(second.id).not.toBe(first.id)
    expect(first.key).toBe("untitled_question")
    expect(second.key).toBe("untitled_question_2")
  })

  it("doesn't share default lists between questions", () => {
    const first = make("file_upload")
    const second = make("file_upload")
    first.validation.accept.pop()
    expect(second.validation.accept).toHaveLength(FILE_KINDS.length)
  })
})

describe("formDefinitionSchema", () => {
  it("accepts a form with one question of every type", () => {
    const definition = form(...QUESTION_TYPES.map((type) => make(type)))
    expect(definition.questions.map((question) => question.type)).toEqual([...QUESTION_TYPES])
  })

  it("trims text and stores empty text as null", () => {
    const definition = formDefinitionSchema.parse({
      title: "  Site report  ",
      description: "   ",
      confirmation_message: " Thank you. ",
      questions: [make("short_text", { title: "  Name ", description: "", placeholder: " Your name " })],
    })
    expect(definition.title).toBe("Site report")
    expect(definition.description).toBeNull()
    expect(definition.confirmation_message).toBe("Thank you.")
    expect(definition.questions[0]).toMatchObject({ title: "Name", description: null, placeholder: "Your name" })
  })

  it("leaves out empty labels in settings", () => {
    const question = questionSchema.parse(make("number", { settings: { unit: "  " } }))
    expect(question.settings).toEqual({})
  })

  it("needs a title on the form and on every question", () => {
    expect(issuesOf({ ...definitionWith(make("short_text")), title: " " })).toEqual(["title: Give the form a title."])
    expect(issuesOf(definitionWith(make("short_text", { title: "" })))).toEqual([
      "questions.0.title: Give the question a title.",
    ])
    expect(issuesOf(definitionWith(make("short_text", { title: "x".repeat(501) })))).toEqual([
      "questions.0.title: Use 500 characters or fewer.",
    ])
  })

  it("checks keys and option values like the database does", () => {
    expect(issuesOf(definitionWith(make("short_text", { key: "Site name" })))).toEqual([
      "questions.0.key: Start with a letter, then use lower-case letters, digits and underscores (63 at most).",
    ])
    const options = [
      { value: "north", label: "North" },
      { value: "north", label: "North again" },
    ]
    expect(issuesOf(definitionWith(make("single_choice", { options })))).toEqual([
      "questions.0.options.1.value: Another option already uses this value.",
    ])
    expect(issuesOf(definitionWith(make("dropdown", { options: [{ value: "-x", label: "X" }] })))).toHaveLength(1)
  })

  it("refuses two questions with the same ID or key", () => {
    const first = make("short_text")
    expect(issuesOf({ ...definitionWith(first), questions: [first, { ...first, key: "other" }] })).toEqual([
      "questions.1.id: Another question has this ID.",
    ])
    const second = make("long_text", { key: first.key })
    expect(issuesOf({ ...definitionWith(first), questions: [first, second] })).toEqual([
      "questions.1.key: Another question already uses this key.",
    ])
  })

  it("never makes sections or information text required", () => {
    for (const type of ["section", "info"] as const) {
      expect(issuesOf(definitionWith({ ...make(type), is_required: true }))).toEqual([
        "questions.0.is_required: Sections and information text can't be required.",
      ])
    }
  })

  it("accepts placeholder text only where the input shows it", () => {
    for (const type of QUESTION_TYPES) {
      const result = questionSchema.safeParse({ ...make(type), placeholder: "For example" })
      expect(result.success, type).toBe(QUESTION_TYPE_INFO[type].hasPlaceholder)
    }
  })

  it("refuses fields and rules a type doesn't have", () => {
    expect(issuesOf(definitionWith({ ...make("short_text"), options: [] }))).toHaveLength(1)
    expect(issuesOf(definitionWith(make("short_text", { validation: { pattern: ".*" } as never })))).toHaveLength(1)
    expect(issuesOf(definitionWith(make("yes_no", { settings: { shuffle: true } as never })))).toHaveLength(1)
    expect(issuesOf(definitionWith({ ...make("short_text"), type: "signature" }))).toHaveLength(1)
  })

  it("keeps each type's rules within their limits", () => {
    const cases: [Question, string][] = [
      [make("short_text", { validation: { max_length: 501 } }), "Use a whole number from 1 to 500."],
      [make("long_text", { validation: { min_length: 0 } }), "Use a whole number from 1 to 5,000."],
      [make("number", { validation: { decimals: 7 } }), "Use a whole number from 0 to 6."],
      [make("percentage", { validation: { max: 120 } }), "Use 0 to 100."],
      [make("rating", { validation: { scale: 11 } }), "Use a whole number from 3 to 10."],
      [make("rating", { validation: { scale: 2 } }), "Use a whole number from 3 to 10."],
      [make("date", { validation: { max: "tomorrow" } }), "Use a date like 2026-12-31, or today."],
      [make("date", { validation: { min: "2026-02-30" } }), "Use a date like 2026-12-31, or today."],
      [make("time", { validation: { max: "24:00" } }), "Use a time like 09:30."],
      [make("multiple_choice", { validation: { max_selections: 0 } }), "Use a whole number from 1 to 250."],
      [
        make("file_upload", { validation: { max_files: 1, max_file_mb: 11, accept: ["image"] } }),
        "Use a whole number from 1 to 10.",
      ],
      [
        make("file_upload", { validation: { max_files: 1, max_file_mb: 5, accept: [] } }),
        "Choose at least one kind of file.",
      ],
      [
        make("file_upload", { validation: { max_files: 1, max_file_mb: 5, accept: ["pdf", "pdf"] } }),
        "List each kind of file once.",
      ],
    ]
    for (const [question, message] of cases) {
      expect(
        issuesOf(definitionWith(question)).map((issue) => issue.split(": ")[1]),
        question.type,
      ).toEqual([message])
    }
  })

  it(`allows up to ${MAX_QUESTIONS} questions`, () => {
    const questions = Array.from({ length: MAX_QUESTIONS + 1 }, () => make("short_text"))
    expect(issuesOf({ ...definitionWith(null), questions })).toEqual([
      "questions: A form can have up to 250 questions, sections and text blocks.",
    ])
    expect(issuesOf({ ...definitionWith(null), questions: questions.slice(1) })).toEqual([])
  })
})

describe("copyTitle", () => {
  it("names a copy, shortened to fit the 200-character limit", () => {
    expect(copyTitle("  Event feedback ")).toBe("Copy of Event feedback")
    const long = copyTitle("x".repeat(200))
    expect(long).toHaveLength(200)
    expect(long.startsWith("Copy of xxx")).toBe(true)
    expect(long.endsWith("…")).toBe(true)
    expect(formDefinitionSchema.shape.title.safeParse(long).success).toBe(true)
  })
})

describe("the size of a save", () => {
  it("counts the bytes a save sends, two for an accented letter", () => {
    expect(definitionBytes({ title: "abc" })).toBe(15)
    expect(definitionBytes({ title: "é" })).toBe(14)
  })

  it("writes sizes in kilobytes, rounded up so a form over the limit never reads as the limit", () => {
    expect(formatBytes(0)).toBe("1 KB")
    expect(formatBytes(850_400)).toBe("851 KB")
    expect(formatBytes(1_000_000)).toBe("1,000 KB")
    expect(formatBytes(1_000_001)).toBe("1,001 KB")
  })
})

describe("changeQuestionType", () => {
  it("keeps the ID, key, wording, help text and whether it's required", () => {
    const question = make("short_text", { title: "Site name", description: "As on the board", is_required: true })
    const changed = changeQuestionType(question, "dropdown")
    expect(changed).toMatchObject({
      id: question.id,
      key: question.key,
      type: "dropdown",
      title: "Site name",
      description: "As on the board",
      is_required: true,
    })
    expect(changed).toHaveProperty("options", [
      { value: "option_1", label: "Option 1" },
      { value: "option_2", label: "Option 2" },
    ])
  })

  it("swaps a default title for the new type's default", () => {
    expect(changeQuestionType(make("short_text"), "rating").title).toBe("How would you rate it?")
    expect(changeQuestionType(make("short_text", { title: "Mood" }), "rating").title).toBe("Mood")
  })

  it("moves options and settings between the choice types", () => {
    const options = [
      { value: "red", label: "Red" },
      { value: "blue", label: "Blue" },
    ]
    const question = make("single_choice", { options, settings: { shuffle: true } })
    const changed = changeQuestionType(question, "multiple_choice")
    expect(changed).toMatchObject({ options, settings: { shuffle: true }, validation: {} })
    const back = changeQuestionType(
      make("multiple_choice", { options, validation: { min_selections: 2 } }),
      "single_choice",
    )
    expect(back.validation).toEqual({})
    expect(changeQuestionType(changed, "short_text")).not.toHaveProperty("options")
  })

  it("keeps rules the new type accepts and resets the rest", () => {
    expect(changeQuestionType(make("long_text", { validation: { max_length: 300 } }), "short_text").validation).toEqual(
      {
        max_length: 300,
      },
    )
    expect(
      changeQuestionType(make("long_text", { validation: { max_length: 2000 } }), "short_text").validation,
    ).toEqual({})
    expect(changeQuestionType(make("number", { validation: { min: 5, max: 50 } }), "percentage").validation).toEqual({
      min: 5,
      max: 50,
    })
    expect(changeQuestionType(make("number", { validation: { max: 500 } }), "percentage").validation).toEqual({})
    expect(changeQuestionType(make("short_text"), "rating").validation).toEqual({ scale: 5 })
  })

  it("drops what layout blocks can't have", () => {
    const question = make("short_text", { is_required: true, placeholder: "Type here" })
    expect(changeQuestionType(question, "section")).toMatchObject({ is_required: false, placeholder: null })
    expect(changeQuestionType(question, "date")).toMatchObject({ is_required: true, placeholder: null })
  })

  it("returns the same question when the type doesn't change", () => {
    const question = make("email")
    expect(changeQuestionType(question, "email")).toBe(question)
  })
})

describe("publishProblems", () => {
  it("passes a finished form", () => {
    expect(publishProblems(form(make("section"), make("short_text"), make("single_choice")))).toEqual([])
  })

  it("needs a question people can answer", () => {
    expect(problemsOf(form())).toEqual(["Add at least one question that people can answer."])
    expect(problemsOf(form(make("info")))).toEqual(["Add at least one question that people can answer."])
  })

  it("needs enough options on choice questions", () => {
    const one = [{ value: "only", label: "Only" }]
    expect(problemsOf(form(make("single_choice", { options: one })))).toEqual(["Add at least 2 options."])
    expect(problemsOf(form(make("dropdown", { options: [] })))).toEqual(["Add at least 2 options."])
    expect(problemsOf(form(make("multiple_choice", { options: one })))).toEqual([])
    expect(problemsOf(form(make("multiple_choice", { options: [] })))).toEqual(["Add at least 1 option."])
  })

  it("finds options with the same label", () => {
    const options = [
      { value: "yes", label: "Yes" },
      { value: "yes_2", label: "YES" },
    ]
    const question = make("single_choice", { options })
    expect(publishProblems(form(question))).toEqual([
      { questionId: question.id, path: ["options", 1, "label"], message: "“YES” is in the list twice." },
    ])
  })

  it("finds limits that contradict each other", () => {
    expect(problemsOf(form(make("short_text", { validation: { min_length: 20, max_length: 10 } })))).toEqual([
      "The minimum length is more than the maximum.",
    ])
    expect(problemsOf(form(make("number", { validation: { min: 10, max: 1 } })))).toEqual([
      "The lowest number allowed is more than the highest.",
    ])
    expect(problemsOf(form(make("date", { validation: { min: "2027-01-01", max: "2026-01-01" } })))).toEqual([
      "The earliest date is after the latest date.",
    ])
    expect(problemsOf(form(make("date", { validation: { min: "2027-01-01", max: "today" } })))).toEqual([])
    expect(problemsOf(form(make("time", { validation: { min: "22:00", max: "06:00" } })))).toEqual([])
  })

  it("checks the number of choices against the options", () => {
    const options = [
      { value: "a", label: "A" },
      { value: "b", label: "B" },
    ]
    expect(
      problemsOf(form(make("multiple_choice", { options, validation: { min_selections: 2, max_selections: 1 } }))),
    ).toEqual(["The minimum number of choices is more than the maximum."])
    expect(problemsOf(form(make("multiple_choice", { options, validation: { min_selections: 3 } })))).toEqual([
      "People must choose at least 3, but there are only 2 options.",
    ])
  })

  it("keeps each key's kind of answer from earlier versions", () => {
    const workers = make("short_text", { key: "workers" })
    expect(problemsOf(form(workers))).toEqual([])
    const problems = publishProblems(form(workers), new Map([["workers", "number"]]))
    expect(problems).toEqual([
      {
        questionId: workers.id,
        path: ["key"],
        message:
          "This question takes a different kind of answer than in earlier versions. Give it a new key, so old and new answers aren't mixed.",
      },
    ])
    expect(publishProblems(form(make("long_text", { key: "notes" })), new Map([["notes", "text"]]))).toEqual([])
    expect(
      publishProblems(form(make("section", { key: "intro" }), make("short_text")), new Map([["intro", "text"]])),
    ).toEqual([])
  })

  it("finds empty sections", () => {
    const empty = make("section")
    const problems = publishProblems(form(empty, make("section"), make("info"), make("short_text"), make("section")))
    expect(problems.map((problem) => problem.message)).toEqual([
      "This section is empty. Add questions after it, or remove it.",
      "This section is empty. Add questions after it, or remove it.",
    ])
    expect(problems[0]).toMatchObject({ questionId: empty.id, path: [] })
  })
})
