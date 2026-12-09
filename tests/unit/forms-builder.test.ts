/**
 * The form builder's edits (lib/forms/builder.ts): what each action does to
 * the draft, and the rules for question keys and option lists.
 */
import { describe, expect, it } from "vitest"

import {
  builderReducer,
  canDuplicate,
  canRedo,
  canUndo,
  checkDraft,
  HISTORY_LIMIT,
  initialBuilderState,
  keyFollowsTitle,
  moveLimits,
  pastedOptions,
  visibleQuestions,
  type BuilderAction,
  type BuilderState,
} from "@/lib/forms/builder"
import {
  createQuestion,
  definitionBytes,
  MAX_DEFINITION_BYTES,
  MAX_OPTIONS,
  MAX_QUESTIONS,
  type FormDefinition,
  type Question,
} from "@/lib/forms/definition"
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

/** Short text questions keyed `a`, `b` … and sections keyed `s1`, `s2` …, as written: "q0 s1 a b s2 c". */
function layout(keys: string): Question[] {
  return keys.split(" ").map((key) => question(/^s\d/.test(key) ? "section" : "short_text", { key, title: key }))
}

/** The question keyed `key`. */
function byKey(s: BuilderState, key: string): Question {
  const found = questionsOf(s).find((item) => item.key === key)
  if (!found) throw new Error(`No question keyed ${key}`)
  return found
}

const idOf = (s: BuilderState, key: string) => byKey(s, key).id
const order = (s: BuilderState) => keysOf(s).join(" ")
const foldedKeys = (s: BuilderState) =>
  questionsOf(s)
    .filter((item) => s.folded.has(item.id))
    .map((item) => item.key)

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

  it("adds just before a question when a type is dropped on the form", () => {
    const s = state(layout("a b"))
    const added = builderReducer(s, { type: "question/add", questionType: "date", before: idOf(s, "b") })
    expect(questionsOf(added).map((item) => item.type)).toEqual(["short_text", "date", "short_text"])
    expect(added.selectedId).toBe(questionsOf(added)[1].id)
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

describe("sections", () => {
  it("move with their questions, past a whole section", () => {
    const s = state(layout("q0 s1 a b s2 c"))
    expect(order(builderReducer(s, { type: "question/move", id: idOf(s, "s2"), offset: -1 }))).toBe("q0 s2 c s1 a b")
    expect(order(builderReducer(s, { type: "question/move", id: idOf(s, "s1"), offset: 1 }))).toBe("q0 s2 c s1 a b")
  })

  it("never move above the questions before the first section, or past the end", () => {
    const s = state(layout("q0 s1 a s2 b"))
    expect(builderReducer(s, { type: "question/move", id: idOf(s, "s1"), offset: -1 })).toBe(s)
    expect(builderReducer(s, { type: "question/move", id: idOf(s, "s2"), offset: 1 })).toBe(s)
    const limits = moveLimits(questionsOf(s))
    expect(limits.get(idOf(s, "s1"))).toEqual({ up: false, down: true })
    expect(limits.get(idOf(s, "s2"))).toEqual({ up: true, down: false })
    expect(limits.get(idOf(s, "q0"))).toEqual({ up: false, down: true })
    expect(limits.get(idOf(s, "b"))).toEqual({ up: true, down: false })
  })

  it("take a question moved past their heading", () => {
    const s = state(layout("s1 a s2 b"))
    expect(order(builderReducer(s, { type: "question/move", id: idOf(s, "a"), offset: 1 }))).toBe("s1 s2 a b")
    expect(order(builderReducer(s, { type: "question/move", id: idOf(s, "b"), offset: -1 }))).toBe("s1 a b s2")
  })

  it("fold to their heading, and the selected question stays in view", () => {
    const s = state(layout("s1 a s2 b"))
    const a = idOf(s, "a")
    const folded = run(s, { type: "select", id: a }, { type: "section/fold", id: idOf(s, "s1"), folded: true })
    expect(foldedKeys(folded)).toEqual(["s1"])
    expect(folded.selectedId).toBe(idOf(s, "s1"))
    expect(visibleQuestions(questionsOf(folded), folded.folded).map((item) => item.key)).toEqual(["s1", "s2", "b"])

    // Selecting a hidden question, from a list of problems say, unfolds its section.
    const shown = builderReducer(folded, { type: "select", id: a })
    expect(foldedKeys(shown)).toEqual([])
  })

  it("fold and unfold all at once", () => {
    const s = state(layout("q0 s1 a s2 b"))
    const all = run(s, { type: "select", id: idOf(s, "b") }, { type: "section/fold-all", folded: true })
    expect(foldedKeys(all)).toEqual(["s1", "s2"])
    expect(all.selectedId).toBe(idOf(s, "s2"))
    expect(foldedKeys(builderReducer(all, { type: "section/fold-all", folded: false }))).toEqual([])
    expect(builderReducer(all, { type: "section/fold-all", folded: true })).toBe(all)
  })

  it("open when a question is moved into them", () => {
    const s = state(layout("s1 a s2 b"))
    const folded = builderReducer(s, { type: "section/fold", id: idOf(s, "s2"), folded: true })
    const moved = builderReducer(folded, { type: "question/move", id: idOf(s, "a"), offset: 1 })
    expect(order(moved)).toBe("s1 s2 a b")
    expect(foldedKeys(moved)).toEqual([])
  })
})

describe("dragging", () => {
  it("drops a question where the form showed it, a folded section standing for its questions", () => {
    const s = state(layout("q0 s1 a b s2 c"))
    const folded = builderReducer(s, { type: "section/fold", id: idOf(s, "s1"), folded: true })

    // Shown: q0 s1 s2 c. Dropping c where s2 was puts it after s1's questions, which opens s1 to show it.
    const intoFolded = builderReducer(folded, { type: "question/drop", id: idOf(s, "c"), overId: idOf(s, "s2") })
    expect(order(intoFolded)).toBe("q0 s1 a b c s2")
    expect(intoFolded.selectedId).toBe(idOf(s, "c"))
    expect(foldedKeys(intoFolded)).toEqual([])

    const pastFolded = builderReducer(folded, { type: "question/drop", id: idOf(s, "q0"), overId: idOf(s, "s2") })
    expect(order(pastFolded)).toBe("s1 a b s2 q0 c")
    expect(foldedKeys(pastFolded)).toEqual(["s1"])
  })

  it("drops a section among sections, with its questions", () => {
    const s = state(layout("q0 s1 a s2 b s3 c"))
    expect(order(builderReducer(s, { type: "question/drop", id: idOf(s, "s3"), overId: idOf(s, "s1") }))).toBe(
      "q0 s3 c s1 a s2 b",
    )
    expect(order(builderReducer(s, { type: "question/drop", id: idOf(s, "s1"), overId: idOf(s, "c") }))).toBe(
      "q0 s2 b s3 c s1 a",
    )
    // Over the questions before the first section, a section goes as high as it can: first among sections.
    expect(order(builderReducer(s, { type: "question/drop", id: idOf(s, "s2"), overId: idOf(s, "q0") }))).toBe(
      "q0 s2 b s1 a s3 c",
    )
  })

  it("ignores a drop where it started, or on a question that isn't there", () => {
    const s = state(layout("a b"))
    expect(builderReducer(s, { type: "question/drop", id: idOf(s, "a"), overId: idOf(s, "a") })).toBe(s)
    expect(builderReducer(s, { type: "question/drop", id: idOf(s, "a"), overId: crypto.randomUUID() })).toBe(s)
  })
})

describe("duplicating", () => {
  it("copies a question just after it, with its own ID and key, and selects the copy", () => {
    const weather = question("single_choice", { title: "Weather", key: "weather" })
    const last = question("short_text", { title: "Notes", key: "notes" })
    const s = builderReducer(state([weather, last]), { type: "question/duplicate", id: weather.id })
    const [, copy] = questionsOf(s)
    expect(keysOf(s)).toEqual(["weather", "weather_2", "notes"])
    expect(copy).toEqual({ ...weather, id: copy.id, key: "weather_2" })
    expect(copy.id).not.toBe(weather.id)
    expect(s.selectedId).toBe(copy.id)
  })

  it("numbers a key typed by hand, counting on from a number it has", () => {
    const lead = question("short_text", { title: "Who leads?", key: "site_lead" })
    const notes = question("short_text", { title: "Remarks", key: "notes_2" })
    const taken = question("short_text", { title: "Notes", key: "notes" })
    const s = run(
      state([lead, notes, taken]),
      { type: "question/duplicate", id: lead.id },
      { type: "question/duplicate", id: notes.id },
    )
    expect(keysOf(s)).toEqual(["site_lead", "site_lead_2", "notes_2", "notes_3", "notes"])
  })

  it("copies a section with its questions, folded if it was", () => {
    const s = state(layout("s1 a b s2 c"))
    const folded = builderReducer(s, { type: "section/fold", id: idOf(s, "s1"), folded: true })
    const copied = builderReducer(folded, { type: "question/duplicate", id: idOf(s, "s1") })
    expect(order(copied)).toBe("s1 a b s1_2 a_2 b_2 s2 c")
    expect(foldedKeys(copied)).toEqual(["s1", "s1_2"])
    expect(copied.selectedId).toBe(idOf(copied, "s1_2"))
  })

  it("stops at the most questions a form can have", () => {
    const others = Array.from({ length: MAX_QUESTIONS - 4 }, (_, i) => question("info", { key: `info_${i}` }))
    const s = state([...others, ...layout("s1 a b")])
    expect(canDuplicate(questionsOf(s), idOf(s, "a"))).toBe(true)
    expect(canDuplicate(questionsOf(s), idOf(s, "s1"))).toBe(false)
    expect(builderReducer(s, { type: "question/duplicate", id: idOf(s, "s1") })).toBe(s)
  })
})

describe("undo and redo", () => {
  it("take back an edit and put it back, with the question that was selected", () => {
    const [a, b] = layout("a b")
    const s = run(state([a, b]), { type: "select", id: a.id }, { type: "question/remove", id: a.id })
    expect(canUndo(s)).toBe(true)
    const undone = builderReducer(s, { type: "history/undo" })
    expect(order(undone)).toBe("a b")
    expect(undone.selectedId).toBe(a.id)
    expect(canRedo(undone)).toBe(true)
    const redone = builderReducer(undone, { type: "history/redo" })
    expect(order(redone)).toBe("b")
    expect(redone.selectedId).toBe(b.id)
  })

  it("take back typing in one field as one step", () => {
    const [a] = layout("a")
    const typed = run(
      state([a]),
      { type: "question/update", id: a.id, patch: { title: "S" } },
      { type: "question/update", id: a.id, patch: { title: "Si" } },
      { type: "question/update", id: a.id, patch: { title: "Site" } },
      { type: "question/update", id: a.id, patch: { description: "Where" } },
      { type: "question/update", id: a.id, patch: { title: "Site name" } },
    )
    const once = builderReducer(typed, { type: "history/undo" })
    expect(questionsOf(once)[0]).toMatchObject({ title: "Site", description: "Where" })
    const twice = builderReducer(once, { type: "history/undo" })
    expect(questionsOf(twice)[0]).toMatchObject({ title: "Site", description: null })
    const thrice = builderReducer(twice, { type: "history/undo" })
    expect(questionsOf(thrice)[0]).toMatchObject({ title: "a", description: null })
    expect(canUndo(thrice)).toBe(false)
  })

  it("start a new step after another question is selected", () => {
    const [a, b] = layout("a b")
    const s = run(
      state([a, b]),
      { type: "question/update", id: a.id, patch: { title: "A1" } },
      { type: "select", id: b.id },
      { type: "select", id: a.id },
      { type: "question/update", id: a.id, patch: { title: "A12" } },
    )
    expect(questionsOf(builderReducer(s, { type: "history/undo" }))[0].title).toBe("A1")
  })

  it("take back each flip of a switch on its own", () => {
    const [a] = layout("a")
    const s = run(
      state([a]),
      { type: "question/update", id: a.id, patch: { is_required: true } },
      { type: "question/update", id: a.id, patch: { is_required: false } },
    )
    expect(questionsOf(builderReducer(s, { type: "history/undo" }))[0].is_required).toBe(true)
  })

  it("forget what was undone once something else is changed", () => {
    const [a] = layout("a")
    const s = run(
      state([a]),
      { type: "question/update", id: a.id, patch: { title: "One" } },
      { type: "history/undo" },
      { type: "question/add", questionType: "date" },
    )
    expect(canRedo(s)).toBe(false)
    expect(builderReducer(s, { type: "history/redo" })).toBe(s)
  })

  it(`keep the last ${HISTORY_LIMIT} edits`, () => {
    const adds = Array.from({ length: HISTORY_LIMIT + 5 }, (): BuilderAction => ({
      type: "question/add",
      questionType: "info",
    }))
    const s = run(state(), ...adds)
    expect(s.history.past).toHaveLength(HISTORY_LIMIT)
    const back = run(s, ...Array.from({ length: HISTORY_LIMIT + 5 }, (): BuilderAction => ({ type: "history/undo" })))
    expect(questionsOf(back)).toHaveLength(5)
  })

  it("leave nothing to undo when nothing changed", () => {
    const s = run(state(layout("a")), { type: "select", id: null }, { type: "section/fold-all", folded: false })
    expect(canUndo(s)).toBe(false)
    expect(builderReducer(s, { type: "history/undo" })).toBe(s)
  })

  it("start again from a draft saved somewhere else", () => {
    const [a, b] = layout("a b")
    const edited = run(
      state([a, b]),
      { type: "select", id: b.id },
      { type: "question/update", id: b.id, patch: { title: "Mine" } },
    )
    const theirs = form([a, { ...b, title: "Theirs" }])
    const replaced = builderReducer(edited, { type: "definition/replace", definition: theirs })
    expect(replaced.definition).toBe(theirs)
    expect(replaced.selectedId).toBe(b.id)
    expect(canUndo(replaced)).toBe(false)
    const without = builderReducer(edited, { type: "definition/replace", definition: form([a]) })
    expect(without.selectedId).toBeNull()
  })

  it("open a folded section to show the question an undo selects", () => {
    const s = state(layout("s1 a"))
    const a = idOf(s, "a")
    const edited = run(
      s,
      { type: "select", id: a },
      { type: "question/update", id: a, patch: { title: "Changed" } },
      { type: "section/fold", id: idOf(s, "s1"), folded: true },
    )
    expect(foldedKeys(edited)).toEqual(["s1"])
    const undone = builderReducer(edited, { type: "history/undo" })
    expect(undone.selectedId).toBe(a)
    expect(foldedKeys(undone)).toEqual([])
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
    expect(checkDraft(form([ready]))).toEqual({ errors: [], warnings: [], bytes: definitionBytes(form([ready])) })
  })

  it("says a draft too large for one save can't be saved", () => {
    const options = Array.from({ length: MAX_OPTIONS }, (_, i) => ({
      value: `v${i}`,
      label: `${"x".repeat(250)} ${i}`,
    }))
    const lists = Array.from({ length: 20 }, (_, i) =>
      question("dropdown", { title: `List ${i}`, key: `list_${i}`, options } as Partial<Question>),
    )
    const { errors, bytes } = checkDraft(form(lists))
    expect(bytes).toBeGreaterThan(MAX_DEFINITION_BYTES)
    expect(errors).toEqual([
      {
        questionId: null,
        path: [],
        message: expect.stringMatching(/^This form is too large to save: 1,\d{3} KB, and a save holds 1,000 KB\./),
      },
    ])
  })

  it("says a draft with no questions to answer can't be published yet", () => {
    expect(checkDraft(form()).warnings).toEqual([
      { questionId: null, path: ["questions"], message: "Add at least one question that people can answer." },
    ])
  })
})
