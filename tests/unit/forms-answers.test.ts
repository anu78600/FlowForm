import { describe, expect, it } from "vitest"

import { answerSchemaFor, buildAnswerSchema, isEmptyAnswer, type AnswerContext } from "@/lib/forms/answers"
import {
  createQuestion,
  formDefinitionSchema,
  type FormDefinition,
  type Question,
  type QuestionOf,
} from "@/lib/forms/definition"
import type { QuestionType } from "@/lib/forms/question-types"

const context: AnswerContext = { today: "2026-12-09", locale: "en-GB" }

let counter = 0

function make<T extends QuestionType>(type: T, changes: Partial<QuestionOf<T>> = {}): QuestionOf<T> {
  counter += 1
  return { ...(createQuestion(type) as QuestionOf<T>), key: `q${counter}`, ...changes }
}

/** The cleaned answer, or the first message explaining why it was refused. */
function answer(question: Question, value: unknown): { ok: true; value: unknown } | { ok: false; message: string } {
  const schema = answerSchemaFor(question, context)
  if (!schema) throw new Error(`${question.type} takes no answer`)
  const result = schema.safeParse(value)
  return result.success ? { ok: true, value: result.data } : { ok: false, message: result.error.issues[0].message }
}

const accepted = (value: unknown) => ({ ok: true, value })
const refused = (message: string) => ({ ok: false, message })

const FILE_A = "3b241101-e2bb-4255-8caf-4136c566a962"
const FILE_B = "9f8e7d6c-5b4a-4c3d-8e2f-1a0b9c8d7e6f"

describe("text answers", () => {
  it("are trimmed and kept within the limits", () => {
    const question = make("short_text", { validation: { min_length: 3, max_length: 10 } })
    expect(answer(question, "  Pune  ")).toEqual(accepted("Pune"))
    expect(answer(question, "ab")).toEqual(refused("Use at least 3 characters."))
    expect(answer(question, "a".repeat(11))).toEqual(refused("Use 10 characters or fewer."))
    expect(answer(question, 42)).toEqual(refused("Enter some text."))
  })

  it("have a ceiling even without a maximum", () => {
    expect(answer(make("short_text"), "a".repeat(501))).toEqual(refused("Use 500 characters or fewer."))
    expect(answer(make("long_text"), "a".repeat(5000)).ok).toBe(true)
    expect(answer(make("long_text"), "a".repeat(5001))).toEqual(refused("Use 5,000 characters or fewer."))
  })

  it("keep line breaks in long text", () => {
    expect(answer(make("long_text"), "Line one\nLine two\n")).toEqual(accepted("Line one\nLine two"))
  })
})

describe("email and phone answers", () => {
  it("need a real-looking email address", () => {
    expect(answer(make("email"), " name@example.com ")).toEqual(accepted("name@example.com"))
    for (const value of ["name@", "name.example.com", "a b@example.com"]) {
      expect(answer(make("email"), value)).toEqual(refused("Enter an email address, like name@example.com."))
    }
  })

  it("accept phone numbers as people write them", () => {
    for (const value of ["+91 98765 43210", "(022) 2345-6789", "98765.43210", "020 7946 0958"]) {
      expect(answer(make("phone"), value)).toEqual(accepted(value))
    }
    for (const value of ["12345", "call me", "+91 98765 43210 ext 5", "++919876543210"]) {
      expect(answer(make("phone"), value)).toEqual(
        refused("Enter a phone number, using digits and an optional + at the start."),
      )
    }
  })
})

describe("number answers", () => {
  it("are numbers, not text", () => {
    expect(answer(make("number"), 12.5)).toEqual(accepted(12.5))
    expect(answer(make("number"), -3)).toEqual(accepted(-3))
    expect(answer(make("number"), "12")).toEqual(refused("Enter a number."))
    expect(answer(make("number"), Number.POSITIVE_INFINITY)).toEqual(refused("Enter a number."))
    expect(answer(make("number"), 1e16)).toEqual(refused("Enter a smaller number."))
  })

  it("stay within the range", () => {
    expect(answer(make("number", { validation: { min: 0, max: 100 } }), 101)).toEqual(
      refused("Enter a number from 0 to 100."),
    )
    expect(answer(make("number", { validation: { min: 5 } }), 4)).toEqual(refused("Enter 5 or more."))
    expect(answer(make("number", { validation: { max: 100000 } }), 100001)).toEqual(refused("Enter 100,000 or less."))
    expect(answer(make("number", { validation: { min: 5 } }), 5).ok).toBe(true)
  })

  it("have no more decimal places than allowed", () => {
    expect(answer(make("number", { validation: { decimals: 0 } }), 2.5)).toEqual(refused("Enter a whole number."))
    expect(answer(make("number", { validation: { decimals: 2 } }), 0.1 + 0.2).ok).toBe(true)
    expect(answer(make("number", { validation: { decimals: 2 } }), 1.005)).toEqual(
      refused("Use up to 2 decimal places."),
    )
    expect(answer(make("number", { validation: { decimals: 1 } }), 2.25)).toEqual(refused("Use up to 1 decimal place."))
  })

  it("are 0 to 100 for percentages", () => {
    expect(answer(make("percentage"), 0)).toEqual(accepted(0))
    expect(answer(make("percentage"), 100)).toEqual(accepted(100))
    expect(answer(make("percentage"), 120)).toEqual(refused("Enter a percentage from 0 to 100."))
    expect(answer(make("percentage", { validation: { min: 50 } }), 40)).toEqual(
      refused("Enter a percentage from 50 to 100."),
    )
  })

  it("are whole steps on the rating scale", () => {
    const question = make("rating", { validation: { scale: 5 } })
    expect(answer(question, 5)).toEqual(accepted(5))
    for (const value of [0, 6, 2.5]) {
      expect(answer(question, value)).toEqual(refused("Choose a rating from 1 to 5."))
    }
  })
})

describe("date and time answers", () => {
  it("are real calendar days", () => {
    expect(answer(make("date"), "2028-02-29")).toEqual(accepted("2028-02-29"))
    for (const value of ["2026-02-30", "09/12/2026", "2026-12-9"]) {
      expect(answer(make("date"), value)).toEqual(refused("Enter a date like 2026-12-31."))
    }
  })

  it("respect limits, including today", () => {
    const notFuture = make("date", { validation: { max: "today" } })
    expect(answer(notFuture, "2026-12-09").ok).toBe(true)
    expect(answer(notFuture, "2026-12-10")).toEqual(refused("Choose today or an earlier date."))
    const notPast = make("date", { validation: { min: "today" } })
    expect(answer(notPast, "2026-12-08")).toEqual(refused("Choose today or a later date."))
    const thisMonth = make("date", { validation: { min: "2026-12-01", max: "today" } })
    expect(answer(thisMonth, "2026-11-30")).toEqual(refused("Choose a date from 1 Dec 2026 to today."))
    expect(answer(make("date", { validation: { min: "2027-01-01" } }), "2026-12-31")).toEqual(
      refused("Choose 1 Jan 2027 or later."),
    )
  })

  it("are 24-hour times within the limits", () => {
    expect(answer(make("time"), "09:30")).toEqual(accepted("09:30"))
    for (const value of ["9:30", "24:00", "09:60", "9.30am"]) {
      expect(answer(make("time"), value)).toEqual(refused("Enter a time like 09:30."))
    }
    const dayShift = make("time", { validation: { min: "06:00", max: "18:00" } })
    expect(answer(dayShift, "19:00")).toEqual(refused("Choose a time from 06:00 to 18:00."))
    expect(answer(make("time", { validation: { min: "06:00" } }), "05:59")).toEqual(refused("Choose 06:00 or later."))
  })

  it("can run through midnight", () => {
    const nightShift = make("time", { validation: { min: "22:00", max: "06:00" } })
    expect(answer(nightShift, "23:30").ok).toBe(true)
    expect(answer(nightShift, "03:00").ok).toBe(true)
    expect(answer(nightShift, "12:00")).toEqual(refused("Choose a time from 22:00 to 06:00."))
  })
})

describe("choice answers", () => {
  const options = [
    { value: "red", label: "Red" },
    { value: "green", label: "Green" },
    { value: "blue", label: "Blue" },
  ]

  it("are one of the options' values", () => {
    for (const type of ["single_choice", "dropdown"] as const) {
      expect(answer(make(type, { options }), "green")).toEqual(accepted("green"))
      expect(answer(make(type, { options }), "Green")).toEqual(refused("Choose one of the options."))
    }
  })

  it("are stored in the form's order when several are ticked", () => {
    expect(answer(make("multiple_choice", { options }), ["blue", "red"])).toEqual(accepted(["red", "blue"]))
    expect(answer(make("multiple_choice", { options }), ["red", "red"])).toEqual(
      refused("Choose each option only once."),
    )
    expect(answer(make("multiple_choice", { options }), ["purple"])).toEqual(refused("Choose from the options."))
    expect(answer(make("multiple_choice", { options }), "red")).toEqual(refused("Choose from the options."))
  })

  it("respect the number of choices", () => {
    const atLeastTwo = make("multiple_choice", { options, validation: { min_selections: 2 } })
    expect(answer(atLeastTwo, ["red"])).toEqual(refused("Choose at least 2 options."))
    const atMostOne = make("multiple_choice", { options, validation: { max_selections: 1 } })
    expect(answer(atMostOne, ["red", "blue"])).toEqual(refused("Choose up to 1 option."))
    const exactlyTwo = make("multiple_choice", { options, validation: { min_selections: 2, max_selections: 2 } })
    expect(answer(exactlyTwo, ["red"])).toEqual(refused("Choose exactly 2 options."))
    expect(answer(exactlyTwo, ["red", "green"]).ok).toBe(true)
  })

  it("are true or false for yes-or-no questions", () => {
    expect(answer(make("yes_no"), false)).toEqual(accepted(false))
    expect(answer(make("yes_no"), "yes")).toEqual(refused("Choose yes or no."))
  })
})

describe("file answers", () => {
  it("are upload IDs, up to the question's limit", () => {
    const one = make("file_upload")
    expect(answer(one, [FILE_A])).toEqual(accepted([FILE_A]))
    expect(answer(one, [FILE_A, FILE_B])).toEqual(refused("Upload only 1 file."))
    const three = make("file_upload", { validation: { max_files: 3, max_file_mb: 10, accept: ["image"] } })
    expect(answer(three, [FILE_A, FILE_B]).ok).toBe(true)
    expect(answer(three, [FILE_A, FILE_A])).toEqual(refused("Attach each file only once."))
    expect(answer(three, ["photo.jpg"])).toEqual(refused("Upload the file again."))
  })
})

describe("layout blocks", () => {
  it("take no answer", () => {
    expect(answerSchemaFor(make("section"), context)).toBeNull()
    expect(answerSchemaFor(make("info"), context)).toBeNull()
  })
})

describe("isEmptyAnswer", () => {
  it("treats nothing, blank text and empty lists as no answer", () => {
    for (const value of [undefined, null, "", "   ", []]) expect(isEmptyAnswer(value)).toBe(true)
    for (const value of [false, 0, "0", ["a"]]) expect(isEmptyAnswer(value)).toBe(false)
  })
})

describe("buildAnswerSchema", () => {
  const name = make("short_text", { key: "name", is_required: true })
  const workers = make("number", { key: "workers" })
  const safe = make("yes_no", { key: "site_safe", is_required: true })
  const intro = make("section", { key: "intro" })
  const definition: FormDefinition = formDefinitionSchema.parse({
    title: "Site report",
    description: null,
    confirmation_message: null,
    questions: [intro, name, workers, safe],
  })
  const schema = buildAnswerSchema(definition, context)

  function errorsOf(input: unknown): Record<string, string> {
    const result = schema.safeParse(input)
    if (result.success) return {}
    return Object.fromEntries(result.error.issues.map((issue) => [issue.path.join("."), issue.message]))
  }

  it("returns clean answers and leaves out empty optional ones", () => {
    expect(schema.parse({ name: "  Asha ", workers: null, site_safe: false })).toEqual({
      name: "Asha",
      site_safe: false,
    })
    expect(schema.parse({ name: "Asha", workers: 0, site_safe: true })).toEqual({
      name: "Asha",
      workers: 0,
      site_safe: true,
    })
  })

  it("needs an answer to every required question", () => {
    expect(errorsOf({ name: "   ", workers: 4 })).toEqual({
      name: "Answer this question.",
      site_safe: "Answer this question.",
    })
  })

  it("reports every wrong answer at once", () => {
    expect(errorsOf({ name: 7, workers: "four", site_safe: "yes" })).toEqual({
      name: "Enter some text.",
      workers: "Enter a number.",
      site_safe: "Choose yes or no.",
    })
  })

  it("refuses answers to questions that aren't in the form", () => {
    expect(errorsOf({ name: "Asha", site_safe: true, intro: "x", extra: 1 })).toEqual({
      intro: "This question isn't in the form.",
      extra: "This question isn't in the form.",
    })
    // JSON.parse makes "__proto__" an ordinary key, as a request body would.
    expect(errorsOf(JSON.parse('{"name": "Asha", "site_safe": true, "__proto__": {"x": 1}}'))).toEqual({
      ["__proto__"]: "This question isn't in the form.",
    })
  })

  it("reads only the answers that were sent", () => {
    const tricky = make("short_text", { key: "constructor" })
    const schemaWithTrickyKey = buildAnswerSchema(
      formDefinitionSchema.parse({ ...definition, questions: [tricky] }),
      context,
    )
    expect(schemaWithTrickyKey.parse({})).toEqual({})
  })

  it("needs an object", () => {
    for (const input of [null, "answers", ["Asha"]]) {
      expect(errorsOf(input)).toEqual({ "": "Send the answers as an object keyed by question." })
    }
  })
})
