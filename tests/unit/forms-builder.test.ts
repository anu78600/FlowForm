/**
 * The form builder's edits (lib/forms/builder.ts): what each action does to
 * the draft, and the rules for question keys and option lists.
 */
import { describe, expect, it } from "vitest"

import {
  builderReducer,
  checkDraft,
  initialBuilderState,
  keyFollowsTitle,
  pastedOptions,
  type BuilderAction,
  type BuilderState,
} from "@/lib/forms/builder"
import { createQuestion, MAX_OPTIONS, MAX_QUESTIONS, type FormDefinition, type Question } from "@/lib/forms/definition"
import type { AnswerKind, QuestionType } from "@/lib/forms/question-types"

function form(questions: Question[] = []): FormDefinition {
  return { title: "Site visit", description: null, confirmation_message: null, questions }
}

function state(questions: Question[] = [], earlier: Record<string, AnswerKind> = {}): BuilderState {
  return initialBuilderState(form(questions), new Map(Object.entries(earlier)))
}

function run(start: BuilderState, ...actions: BuilderAction[]): BuilderState {
  return actions.reduce(builderReducer, start)
}

function question(type: QuestionType, overrides: Partial<Question> = {}): Question {
  return { ...createQuestion(type), ...overrides } as Question
}

const questionsOf = (s: BuilderState) => s.definition.questions
const keysOf = (s: BuilderState) => questionsOf(s).map((item) => item.key)

describe("adding questions", () => {
  it("adds after the selected question and selects the new one", () => {
    const first = question("short_text", { title: "Name", key: "name" })
    const last = question("number", { title: "Age", key: "age" })
    const added = run(
      state([first, last]),
      { type: "select", id: first.id },
      { type: "question/add", questionType: "email" },
    )
    expect(questionsOf(added).map((item) => item.type)).toEqual(["short_text", "email", "number"])
    expect(added.selectedId).toBe(questionsOf(added)[1].id)
  })

  it("adds at the end when the form itself is selected", () => {
    const added = run(state([question("short_text", { key: "name" })]), { type: "question/add", questionType: "date" })
    expect(questionsOf(added).map((item) => item.type)).toEqual(["short_text", "date"])
  })

  it("adds at the end when asked, whatever is selected", () => {
    const first = question("short_text", { title: "Name", key: "name" })
    const last = question("number", { title: "Age", key: "age" })
    const added = run(
      state([first, last]),
      { type: "select", id: first.id },
      { type: "question/add", questionType: "email", atEnd: true },
    )
    expect(questionsOf(added).map((item) => item.type)).toEqual(["short_text", "number", "email"])
    expect(added.selectedId).toBe(questionsOf(added)[2].id)
  })

  it("never gives a new question a key from an earlier version", () => {
    const added = run(state([], { untitled_question: "text" }), { type: "question/add", questionType: "short_text" })
    expect(keysOf(added)).toEqual(["untitled_question_2"])
  })

  it("stops at the most questions a form can have", () => {
    const full = state(Array.from({ length: MAX_QUESTIONS }, (_, i) => question("info", { key: `info_${i}` })))
    expect(builderReducer(full, { type: "question/add", questionType: "short_text" })).toBe(full)
  })
})

describe("question keys", () => {
  it("follow the title until the key is edited by hand", () => {
    const start = run(state(), { type: "question/add", questionType: "short_text" })
    const id = start.selectedId!
    const titled = builderReducer(start, { type: "question/update", id, patch: { title: "Site manager" } })
    expect(keysOf(titled)).toEqual(["site_manager"])

    const edited = builderReducer(titled, { type: "question/update", id, patch: { key: "manager" } })
    const retitled = builderReducer(edited, { type: "question/update", id, patch: { title: "Site lead" } })
    expect(keysOf(retitled)).toEqual(["manager"])
  })

  it("never change once a version with them was published", () => {
    const published = question("short_text", { title: "Weather", key: "weather" })
    const s = state([published], { weather: "text" })
    expect(keyFollowsTitle(s, published)).toBe(false)
    const retitled = builderReducer(s, { type: "question/update", id: published.id, patch: { title: "Weather today" } })
    expect(keysOf(retitled)).toEqual(["weather"])
  })

  it("stay unique while following titles", () => {
    const start = run(
      state(),
      { type: "question/add", questionType: "short_text" },
      { type: "question/add", questionType: "short_text" },
    )
    const [a, b] = questionsOf(start)
    const named = run(
      start,
      { type: "question/update", id: a.id, patch: { title: "Notes" } },
      { type: "question/update", id: b.id, patch: { title: "Notes" } },
    )
    expect(keysOf(named)).toEqual(["notes", "notes_2"])
  })
})

describe("changing a question's type", () => {
  it("keeps a published key when the kind of answer stays the same", () => {
    const weather = question("single_choice", { title: "Weather", key: "weather" })
    const changed = builderReducer(state([weather], { weather: "choice" }), {
      type: "question/change-type",
      id: weather.id,
      questionType: "dropdown",
    })
    expect(questionsOf(changed)[0]).toMatchObject({ type: "dropdown", key: "weather" })
  })

  it("moves a published key to a new one when the kind of answer changes", () => {
    const count = question("number", { title: "Workers on site", key: "workers" })
    const changed = builderReducer(state([count], { workers: "number" }), {
      type: "question/change-type",
      id: count.id,
      questionType: "short_text",
    })
    expect(questionsOf(changed)[0]).toMatchObject({ type: "short_text", key: "workers_on_site" })
    expect(checkDraft(changed.definition, changed.earlierKinds).warnings).toEqual([])
  })

  it("lets a following key follow the new default title", () => {
    const added = run(state(), { type: "question/add", questionType: "short_text" })
    const changed = builderReducer(added, {
      type: "question/change-type",
      id: added.selectedId!,
      questionType: "rating",
    })
    expect(questionsOf(changed)[0]).toMatchObject({ title: "How would you rate it?", key: "how_would_you_rate_it" })
  })

  it("puts a question back as it was before the change (undo), options and all", () => {
    const weather = question("single_choice", {
      title: "Weather",
      key: "weather",
      options: [
        { value: "sun", label: "Sun" },
        { value: "rain", label: "Rain" },
        { value: "snow", label: "Snow" },
      ],
    } as Partial<Question>)
    const changed = builderReducer(state([weather]), {
      type: "question/change-type",
      id: weather.id,
      questionType: "short_text",
    })
    expect(questionsOf(changed)[0]).not.toHaveProperty("options")
    const undone = builderReducer(changed, { type: "question/replace", question: weather })
    expect(questionsOf(undone)[0]).toEqual(weather)
  })

  it("gives a question put back a new key if another question has taken its own", () => {
    const notes = question("short_text", { title: "Notes", key: "notes" })
    const other = question("long_text", { title: "Notes", key: "notes_2" })
    const taken = builderReducer(state([notes, other]), {
      type: "question/update",
      id: other.id,
      patch: { key: "notes_old" },
    })
    const renamed = builderReducer(taken, { type: "question/update", id: notes.id, patch: { key: "site_notes" } })
    const clash = builderReducer(renamed, { type: "question/update", id: other.id, patch: { key: "notes" } })
    const undone = builderReducer(clash, { type: "question/replace", question: notes })
    expect(keysOf(undone)).toEqual(["notes_2", "notes"])
  })

  it("works on a question whose title is empty mid-edit", () => {
    const blank = question("short_text", { title: "", key: "notes" })
    const changed = builderReducer(state([blank]), { type: "question/change-type", id: blank.id, questionType: "date" })
    expect(questionsOf(changed)[0]).toMatchObject({ type: "date", title: "", placeholder: null })
  })
})

describe("rules, settings, moving and removing", () => {
  it("sets a rule or setting, and leaves it out when cleared", () => {
    const number = question("number", { key: "amount" })
    const id = number.id
    const set = run(
      state([number]),
      { type: "question/rule", id, name: "max", value: 100 },
      { type: "question/setting", id, name: "unit", value: "kg" },
    )
    expect(questionsOf(set)[0]).toMatchObject({ validation: { max: 100 }, settings: { unit: "kg" } })
    const cleared = builderReducer(set, { type: "question/rule", id, name: "max", value: undefined })
    expect(questionsOf(cleared)[0].validation).toEqual({})
  })

  it("moves a question up or down, and not past either end", () => {
    const [a, b, c] = ["a", "b", "c"].map((key) => question("short_text", { key }))
    const s = state([a, b, c])
    expect(keysOf(builderReducer(s, { type: "question/move", id: c.id, offset: -1 }))).toEqual(["a", "c", "b"])
    expect(keysOf(builderReducer(s, { type: "question/move", id: a.id, offset: -1 }))).toEqual(["a", "b", "c"])
    expect(keysOf(builderReducer(s, { type: "question/move", id: c.id, offset: 1 }))).toEqual(["a", "b", "c"])
  })

  it("selects the next question after a removal, then the one before, then the form", () => {
    const [a, b] = ["a", "b"].map((key) => question("short_text", { key }))
    const afterA = run(state([a, b]), { type: "select", id: a.id }, { type: "question/remove", id: a.id })
    expect(afterA.selectedId).toBe(b.id)
    const afterB = run(state([a, b]), { type: "select", id: b.id }, { type: "question/remove", id: b.id })
    expect(afterB.selectedId).toBe(a.id)
    const empty = run(state([a]), { type: "select", id: a.id }, { type: "question/remove", id: a.id })
    expect(empty.selectedId).toBeNull()
  })

  it("puts a removed question back where it was (undo), with a new key if its own was taken", () => {
    const [a, b] = ["a", "b"].map((key) => question("short_text", { key, title: key.toUpperCase() }))
    const removed = builderReducer(state([a, b]), { type: "question/remove", id: a.id })
    expect(keysOf(builderReducer(removed, { type: "question/insert", question: a, index: 0 }))).toEqual(["a", "b"])

    const retaken = builderReducer(removed, { type: "question/update", id: b.id, patch: { key: "a" } })
    expect(keysOf(builderReducer(retaken, { type: "question/insert", question: a, index: 0 }))).toEqual(["a_2", "a"])
  })

  it("ignores a selection of a question that isn't there", () => {
    const s = state([question("short_text", { key: "a" })])
    expect(builderReducer(s, { type: "select", id: crypto.randomUUID() })).toBe(s)
  })
})

describe("options", () => {
  const choice = () => question("single_choice", { title: "Weather", key: "weather" })
  const optionsOf = (s: BuilderState) => {
    const first = questionsOf(s)[0]
    return "options" in first ? first.options : []
  }

  it("adds options named after the first free number", () => {
    const start = choice()
    const s = run(
      state([start]),
      { type: "option/remove", id: start.id, index: 0 },
      { type: "option/add", id: start.id },
    )
    expect(optionsOf(s).map((option) => option.label)).toEqual(["Option 2", "Option 3"])
  })

  it("keeps an option's value when its label changes, so earlier answers still match", () => {
    const start = choice()
    const s = builderReducer(state([start]), { type: "option/update", id: start.id, index: 0, label: "Sunny" })
    expect(optionsOf(s)[0]).toEqual({ value: "option_1", label: "Sunny" })
  })

  it("moves and removes options", () => {
    const start = choice()
    const moved = builderReducer(state([start]), { type: "option/move", id: start.id, index: 0, offset: 1 })
    expect(optionsOf(moved).map((option) => option.label)).toEqual(["Option 2", "Option 1"])
    const removed = builderReducer(moved, { type: "option/remove", id: start.id, index: 1 })
    expect(optionsOf(removed).map((option) => option.label)).toEqual(["Option 2"])
  })

  it("replaces the starting placeholders with a pasted list", () => {
    const start = choice()
    const s = builderReducer(state([start]), { type: "option/paste", id: start.id, text: "- Sunny\n- Rain\n\n- Wind" })
    expect(optionsOf(s)).toEqual([
      { value: "sunny", label: "Sunny" },
      { value: "rain", label: "Rain" },
      { value: "wind", label: "Wind" },
    ])
  })

  it("adds a pasted list after options already written, skipping repeats", () => {
    const options = [{ value: "sunny", label: "Sunny" }]
    expect(pastedOptions(options, "Sunny\nRain")).toEqual([...options, { value: "rain", label: "Rain" }])
    expect(pastedOptions(options, "\n  \n")).toEqual(options)
  })

  it("stops a pasted list at the most options a question can have", () => {
    const many = Array.from({ length: MAX_OPTIONS - 1 }, (_, i) => ({ value: `v${i}`, label: `Label ${i}` }))
    expect(pastedOptions(many, "One more\nToo many")).toHaveLength(MAX_OPTIONS)
  })
})

describe("checkDraft", () => {
  it("ties what stops a save to the question, and keeps publish checks apart", () => {
    const untitled = question("short_text", { title: " ", key: "notes" })
    const lonely = question("dropdown", { title: "Pick one", key: "pick", options: [{ value: "a", label: "A" }] })
    const { errors, warnings } = checkDraft(form([untitled, lonely]))
    expect(errors).toEqual([{ questionId: untitled.id, path: ["title"], message: "Give the question a title." }])
    expect(warnings).toContainEqual({ questionId: lonely.id, path: ["options"], message: "Add at least 2 options." })
  })

  it("finds nothing wrong with a finished draft", () => {
    const ready = question("short_text", { title: "Your name", key: "your_name" })
    expect(checkDraft(form([ready]))).toEqual({ errors: [], warnings: [] })
  })

  it("says a draft with no questions to answer can't be published yet", () => {
    expect(checkDraft(form()).warnings).toEqual([
      { questionId: null, path: ["questions"], message: "Add at least one question that people can answer." },
    ])
  })
})
