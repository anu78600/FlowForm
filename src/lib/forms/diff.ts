import type { FormDefinition, Question } from "./definition"
import { QUESTION_TYPE_INFO, type QuestionType } from "./question-types"

/**
 * What changed between two versions of a form, for the publish dialog and the
 * version history. Questions are matched by key, which stays the same from one
 * version to the next, so rewording a question shows as an edit rather than a
 * removal and an addition. Two copies of the same draft (after a save
 * conflict) are matched by question ID instead, as a draft's keys can still
 * follow their titles.
 */

export type FormField = "title" | "description" | "confirmation_message"

export type QuestionField =
  "title" | "key" | "type" | "is_required" | "description" | "placeholder" | "options" | "validation" | "settings"

export interface QuestionRef {
  key: string
  title: string
  type: QuestionType
}

export interface QuestionChange extends QuestionRef {
  fields: QuestionField[]
}

export interface ChangeSummary {
  /** No earlier version to compare with: everything is new. */
  first: boolean
  form: FormField[]
  added: QuestionRef[]
  removed: QuestionRef[]
  changed: QuestionChange[]
  /** The fewest questions that explain the new order. */
  moved: QuestionRef[]
}

const FORM_FIELDS: readonly FormField[] = ["title", "description", "confirmation_message"]

const QUESTION_FIELDS: readonly QuestionField[] = [
  "title",
  // Only differs when questions are matched by ID.
  "key",
  "type",
  "is_required",
  "description",
  "placeholder",
  "options",
  "validation",
  "settings",
]

const FORM_FIELD_WORDS: Record<FormField, string> = {
  title: "title",
  description: "description",
  confirmation_message: "confirmation message",
}

const QUESTION_FIELD_WORDS: Record<QuestionField, string> = {
  title: "wording",
  key: "key",
  type: "type",
  is_required: "required",
  description: "help text",
  placeholder: "placeholder",
  options: "options",
  validation: "rules",
  settings: "settings",
}

function refOf(question: Question): QuestionRef {
  return { key: question.key, title: question.title, type: question.type }
}

function fieldOf(question: Question, field: QuestionField): unknown {
  if (field === "options") return "options" in question ? question.options : []
  return question[field]
}

/** JSON with object keys sorted, so equal values compare equal whatever order their keys were stored in. */
function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, inner: unknown) =>
    inner && typeof inner === "object" && !Array.isArray(inner)
      ? Object.fromEntries(Object.entries(inner).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
      : inner,
  )
}

/** Positions (in `values`) of one longest strictly increasing run: the questions that kept their order. */
function longestIncreasing(values: readonly number[]): Set<number> {
  const tails: number[] = []
  const previous: number[] = values.map(() => -1)
  values.forEach((value, index) => {
    let low = 0
    let high = tails.length
    while (low < high) {
      const middle = (low + high) >> 1
      if (values[tails[middle]] < value) low = middle + 1
      else high = middle
    }
    if (low > 0) previous[index] = tails[low - 1]
    tails[low] = index
  })
  const kept = new Set<number>()
  for (let index = tails.at(-1) ?? -1; index !== -1; index = previous[index]) kept.add(index)
  return kept
}

export function summarizeChanges(
  before: FormDefinition | null,
  after: FormDefinition,
  { match: by = "key" }: { match?: "key" | "id" } = {},
): ChangeSummary {
  if (before === null) {
    return { first: true, form: [], added: after.questions.map(refOf), removed: [], changed: [], moved: [] }
  }

  const identity = (question: Question) => (by === "id" ? question.id : question.key)
  const earlier = new Map(before.questions.map((question, index) => [identity(question), { question, index }]))
  const laterKeys = new Set(after.questions.map(identity))

  const changed: QuestionChange[] = []
  const kept: { question: Question; earlierIndex: number }[] = []
  for (const question of after.questions) {
    const match = earlier.get(identity(question))
    if (!match) continue
    kept.push({ question, earlierIndex: match.index })
    const fields = QUESTION_FIELDS.filter(
      (field) => canonical(fieldOf(match.question, field)) !== canonical(fieldOf(question, field)),
    )
    if (fields.length > 0) changed.push({ ...refOf(question), fields })
  }
  const inOrder = longestIncreasing(kept.map((entry) => entry.earlierIndex))

  return {
    first: false,
    form: FORM_FIELDS.filter((field) => before[field] !== after[field]),
    added: after.questions.filter((question) => !earlier.has(identity(question))).map(refOf),
    removed: before.questions.filter((question) => !laterKeys.has(identity(question))).map(refOf),
    changed,
    moved: kept.filter((_, index) => !inOrder.has(index)).map((entry) => refOf(entry.question)),
  }
}

export function hasChanges(summary: ChangeSummary): boolean {
  return (
    summary.first ||
    summary.form.length > 0 ||
    summary.added.length > 0 ||
    summary.removed.length > 0 ||
    summary.changed.length > 0 ||
    summary.moved.length > 0
  )
}

// ---------------------------------------------------------------------------
// In words
// ---------------------------------------------------------------------------

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`
}

/** "a", "a and b", "a, b and c" */
function joined(items: readonly string[]): string {
  if (items.length <= 1) return items.join("")
  return `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`
}

function quoted(title: string): string {
  return `“${title.length > 60 ? `${title.slice(0, 59).trimEnd()}…` : title}”`
}

function nounFor(refs: readonly QuestionRef[]): string {
  if (refs.every((ref) => QUESTION_TYPE_INFO[ref.type].answerable)) return "question"
  if (refs.every((ref) => ref.type === "section")) return "section"
  if (refs.every((ref) => ref.type === "info")) return "text block"
  return "item"
}

/** “2 questions: “Site” and “Weather”” with at most three names. */
function itemsOf(refs: readonly QuestionRef[]): string {
  const names = refs.slice(0, 3).map((ref) => quoted(ref.title))
  if (refs.length > 3) names.push(`${refs.length - 3} more`)
  return `${plural(refs.length, nounFor(refs))}: ${joined(names)}`
}

const EDITS_LISTED = 5

/** One sentence per kind of change, for the publish dialog and the version history. */
export function describeChanges(summary: ChangeSummary): string[] {
  if (summary.first) {
    const questions = summary.added.filter((ref) => QUESTION_TYPE_INFO[ref.type].answerable).length
    return [
      questions === 0
        ? "First version, with no questions yet."
        : `First version, with ${plural(questions, "question")}.`,
    ]
  }

  const lines: string[] = []
  if (summary.form.length > 0) {
    lines.push(`Changed the form's ${joined(summary.form.map((field) => FORM_FIELD_WORDS[field]))}.`)
  }
  if (summary.added.length > 0) lines.push(`Added ${itemsOf(summary.added)}.`)
  if (summary.removed.length > 0) lines.push(`Removed ${itemsOf(summary.removed)}.`)
  for (const change of summary.changed.slice(0, EDITS_LISTED)) {
    lines.push(`Edited ${quoted(change.title)}: ${joined(change.fields.map((field) => QUESTION_FIELD_WORDS[field]))}.`)
  }
  if (summary.changed.length > EDITS_LISTED) {
    const rest = summary.changed.slice(EDITS_LISTED)
    lines.push(`Edited ${plural(rest.length, `more ${nounFor(rest)}`)}.`)
  }
  if (summary.moved.length > 0) lines.push(`Moved ${itemsOf(summary.moved)}.`)
  return lines.length > 0 ? lines : ["No changes."]
}
