import { describe, expect, it } from "vitest"

import {
  createQuestion,
  formDefinitionSchema,
  type FormDefinition,
  type Question,
  type QuestionOf,
} from "@/lib/forms/definition"
import { describeChanges, hasChanges, summarizeChanges } from "@/lib/forms/diff"
import type { QuestionType } from "@/lib/forms/question-types"

function make<T extends QuestionType>(type: T, key: string, changes: Partial<QuestionOf<T>> = {}): QuestionOf<T> {
  const title = key.charAt(0).toUpperCase() + key.slice(1).replaceAll("_", " ")
  return { ...(createQuestion(type) as QuestionOf<T>), key, title, ...changes }
}

function form(questions: Question[], changes: Partial<FormDefinition> = {}): FormDefinition {
  return formDefinitionSchema.parse({
    title: "Site report",
    description: null,
    confirmation_message: null,
    questions,
    ...changes,
  })
}

const site = make("short_text", "site")
const workers = make("number", "workers")
const weather = make("single_choice", "weather")
const photos = make("file_upload", "photos")
const v1 = form([site, workers, weather, photos])

function keys(refs: { key: string }[]): string[] {
  return refs.map((ref) => ref.key)
}

describe("summarizeChanges", () => {
  it("describes a first version by its questions", () => {
    const summary = summarizeChanges(null, form([make("section", "intro"), site, workers]))
    expect(summary.first).toBe(true)
    expect(hasChanges(summary)).toBe(true)
    expect(describeChanges(summary)).toEqual(["First version, with 2 questions."])
    expect(describeChanges(summarizeChanges(null, form([])))).toEqual(["First version, with no questions yet."])
  })

  it("finds nothing when nothing changed", () => {
    const summary = summarizeChanges(v1, form([site, workers, weather, photos]))
    expect(hasChanges(summary)).toBe(false)
    expect(describeChanges(summary)).toEqual(["No changes."])
  })

  it("finds changes to the form's own text", () => {
    const summary = summarizeChanges(v1, { ...v1, title: "Weekly site report", confirmation_message: "Thanks!" })
    expect(summary.form).toEqual(["title", "confirmation_message"])
    expect(describeChanges(summary)).toEqual(["Changed the form's title and confirmation message."])
  })

  it("finds added and removed questions", () => {
    const intro = make("section", "intro")
    const summary = summarizeChanges(form([intro, ...v1.questions]), form([site, workers, make("long_text", "notes")]))
    expect(keys(summary.added)).toEqual(["notes"])
    expect(keys(summary.removed)).toEqual(["intro", "weather", "photos"])
    expect(describeChanges(summary)).toEqual([
      "Added 1 question: “Notes”.",
      "Removed 3 items: “Intro”, “Weather” and “Photos”.",
    ])
  })

  it("matches questions by key, so rewording is an edit", () => {
    const after = form([{ ...site, title: "Site name", is_required: true }, workers, weather, photos])
    const summary = summarizeChanges(v1, after)
    expect(summary.added).toEqual([])
    expect(summary.removed).toEqual([])
    expect(summary.changed).toEqual([
      { key: "site", title: "Site name", type: "short_text", fields: ["title", "is_required"] },
    ])
    expect(describeChanges(summary)).toEqual(["Edited “Site name”: wording and required."])
  })

  it("finds changes to options, rules, settings and type", () => {
    const after = form([
      { ...site, type: "long_text" },
      { ...workers, validation: { min: 0 }, settings: { unit: "people" } },
      { ...weather, options: [{ value: "option_1", label: "Sunny" }, weather.options[1]] },
      { ...photos, description: "Show the whole site." },
    ])
    expect(summarizeChanges(v1, after).changed.map((change) => change.fields)).toEqual([
      ["type"],
      ["validation", "settings"],
      ["options"],
      ["description"],
    ])
  })

  it("ignores the order keys were stored in", () => {
    const before = form([make("number", "count", { validation: { min: 1, max: 9 } })])
    const after = form([make("number", "count", { validation: { max: 9, min: 1 } })])
    expect(hasChanges(summarizeChanges(before, after))).toBe(false)
  })

  it("can match two copies of one draft by question ID, where a key may follow its title", () => {
    const reworded = { ...site, title: "Site name", key: "site_name" }
    const after = form([reworded, workers, weather, photos])
    // By key (between versions), a new key is a different question.
    expect(describeChanges(summarizeChanges(v1, after))).toEqual([
      "Added 1 question: “Site name”.",
      "Removed 1 question: “Site”.",
    ])
    // By ID (after a save conflict), it's the same question, edited.
    const byId = summarizeChanges(v1, after, { match: "id" })
    expect(byId.added).toEqual([])
    expect(byId.removed).toEqual([])
    expect(describeChanges(byId)).toEqual(["Edited “Site name”: wording and key."])
    // A copy with a key of its own is still a new question.
    const copy = { ...site, id: crypto.randomUUID(), key: "site_2" }
    expect(keys(summarizeChanges(v1, form([...v1.questions, copy]), { match: "id" }).added)).toEqual(["site_2"])
  })

  it("reports the fewest moves that explain the new order", () => {
    const summary = summarizeChanges(v1, form([photos, site, workers, weather]))
    expect(keys(summary.moved)).toEqual(["photos"])
    expect(describeChanges(summary)).toEqual(["Moved 1 question: “Photos”."])
    expect(keys(summarizeChanges(v1, form([workers, site, weather, photos])).moved)).toHaveLength(1)
    expect(keys(summarizeChanges(v1, form([photos, weather, workers, site])).moved)).toHaveLength(3)
  })

  it("doesn't count additions and removals as moves", () => {
    const summary = summarizeChanges(v1, form([make("date", "visit_date"), site, weather, photos]))
    expect(summary.moved).toEqual([])
    expect(keys(summary.added)).toEqual(["visit_date"])
    expect(keys(summary.removed)).toEqual(["workers"])
  })
})

describe("describeChanges", () => {
  it("names at most three items, and five edits", () => {
    const many = ["a", "b", "c", "d", "e", "f", "g"].map((key) => make("short_text", `item_${key}`))
    const before = form(many)
    const added = summarizeChanges(form([]), before)
    expect(describeChanges(added)).toEqual(["Added 7 questions: “Item a”, “Item b”, “Item c” and 4 more."])

    const edited = summarizeChanges(before, form(many.map((question) => ({ ...question, is_required: true }))))
    const lines = describeChanges(edited)
    expect(lines).toHaveLength(6)
    expect(lines[0]).toBe("Edited “Item a”: required.")
    expect(lines[5]).toBe("Edited 2 more questions.")
  })

  it("shortens long titles", () => {
    const long = make("short_text", "long", { title: `Describe ${"the work ".repeat(12)}` })
    const [line] = describeChanges(summarizeChanges(form([]), form([long])))
    expect(line.length).toBeLessThan(90)
    expect(line).toMatch(/…”\.$/)
  })

  it("names sections and text blocks", () => {
    const summary = summarizeChanges(form([site]), form([site, make("section", "part_two"), make("info", "note")]))
    expect(describeChanges(summary)).toEqual(["Added 2 items: “Part two” and “Note”."])
    const sections = summarizeChanges(form([site]), form([site, make("section", "part_two")]))
    expect(describeChanges(sections)).toEqual(["Added 1 section: “Part two”."])
  })
})
