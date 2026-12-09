import {
  changeQuestionType,
  createQuestion,
  formDefinitionSchema,
  isChoiceQuestion,
  MAX_OPTIONS,
  MAX_QUESTIONS,
  publishProblems,
  type DefinitionProblem,
  type FormDefinition,
  type Question,
} from "./definition"
import { problemsFromIssues } from "./errors"
import { type ChoiceOption, keyFromTitle, optionValueFromLabel, parseOptionLines } from "./keys"
import { type AnswerKind, QUESTION_TYPE_INFO, type QuestionType } from "./question-types"

/**
 * The form builder's edits, as one pure reducer over the draft so they can be
 * tested without a browser. The draft may be mid-edit (an empty title, say):
 * nothing here checks the wording, and `checkDraft` says what stops a save.
 */

export interface BuilderState {
  definition: FormDefinition
  /** The selected question, or null when the form's own settings are shown. */
  selectedId: string | null
  /**
   * The keys of the form's earlier versions, with the kind of answer each took.
   * A new question never takes one of them, and a type change that would give
   * one a different kind of answer moves the question to a new key.
   */
  earlierKinds: ReadonlyMap<string, AnswerKind>
}

export function initialBuilderState(
  definition: FormDefinition,
  earlierKinds: ReadonlyMap<string, AnswerKind> = new Map(),
): BuilderState {
  return { definition, selectedId: null, earlierKinds }
}

/** The fields every question has, as the settings panel edits them. */
export type QuestionPatch = Partial<Pick<Question, "title" | "description" | "placeholder" | "is_required" | "key">>

export type FormPatch = Partial<Pick<FormDefinition, "title" | "description" | "confirmation_message">>

export type BuilderAction =
  | { type: "select"; id: string | null }
  | { type: "form/update"; patch: FormPatch }
  /** After the selected question, or at the end with `atEnd` (or when none is selected). */
  | { type: "question/add"; questionType: QuestionType; atEnd?: boolean }
  | { type: "question/insert"; question: Question; index: number }
  | { type: "question/update"; id: string; patch: QuestionPatch }
  /** Puts back an earlier copy of a question, such as before a type change that dropped its options. */
  | { type: "question/replace"; question: Question }
  | { type: "question/change-type"; id: string; questionType: QuestionType }
  | { type: "question/rule"; id: string; name: string; value: unknown }
  | { type: "question/setting"; id: string; name: string; value: unknown }
  | { type: "question/move"; id: string; offset: -1 | 1 }
  | { type: "question/remove"; id: string }
  | { type: "option/add"; id: string }
  | { type: "option/update"; id: string; index: number; label: string }
  | { type: "option/move"; id: string; index: number; offset: -1 | 1 }
  | { type: "option/remove"; id: string; index: number }
  | { type: "option/paste"; id: string; text: string }

// ---------------------------------------------------------------------------
// Keys
// ---------------------------------------------------------------------------

/** The keys a question can't take: every other question's, and every key of an earlier version. */
function takenKeys(state: BuilderState, exceptId: string | null): Set<string> {
  const taken = new Set(state.earlierKinds.keys())
  for (const question of state.definition.questions) if (question.id !== exceptId) taken.add(question.key)
  return taken
}

/**
 * Whether a question's key still follows its title: it was never published,
 * and it's what the title gives, perhaps numbered ("notes_2") to keep it
 * unique, so it hasn't been edited by hand. The number is allowed whatever it
 * is, because the key it avoided may have changed since.
 */
export function keyFollowsTitle(state: BuilderState, question: Question): boolean {
  if (state.earlierKinds.has(question.key)) return false
  const base = keyFromTitle(question.title)
  return question.key === base || new RegExp(`^${base}_\\d+$`).test(question.key)
}

// ---------------------------------------------------------------------------
// Options
// ---------------------------------------------------------------------------

/** "Option 1" with the value "option_1", as a new choice question starts. */
function isPlaceholderOption(option: ChoiceOption): boolean {
  return /^Option \d+$/.test(option.label) && /^option_\d+$/.test(option.value)
}

/** A new option, labelled "Option n" with the first n not in use. */
function nextOption(options: readonly ChoiceOption[]): ChoiceOption {
  const labels = new Set(options.map((option) => option.label))
  let n = options.length + 1
  while (labels.has(`Option ${n}`)) n++
  const label = `Option ${n}`
  return {
    label,
    value: optionValueFromLabel(
      label,
      options.map((option) => option.value),
    ),
  }
}

/**
 * The options that pasting `text` gives: one per line, after those already
 * there, up to the limit. A list still holding only the starting placeholders
 * ("Option 1", "Option 2") is replaced instead.
 */
export function pastedOptions(options: readonly ChoiceOption[], text: string): ChoiceOption[] {
  const placeholdersOnly = options.length > 0 && options.every(isPlaceholderOption)
  const base = placeholdersOnly ? [] : options
  const added = parseOptionLines(text, base).slice(0, Math.max(0, MAX_OPTIONS - base.length))
  return added.length === 0 ? [...options] : [...base, ...added]
}

// ---------------------------------------------------------------------------
// The reducer
// ---------------------------------------------------------------------------

function insertAt<T>(items: readonly T[], index: number, item: T): T[] {
  const at = Math.min(Math.max(index, 0), items.length)
  return [...items.slice(0, at), item, ...items.slice(at)]
}

function swap<T>(items: readonly T[], index: number, offset: -1 | 1): T[] {
  const other = index + offset
  if (index < 0 || other < 0 || other >= items.length) return [...items]
  const next = [...items]
  ;[next[index], next[other]] = [next[other], next[index]]
  return next
}

/** A record with `name` set to `value`, or left out when `value` is undefined. */
function withEntry(record: object, name: string, value: unknown): Record<string, unknown> {
  const next: Record<string, unknown> = { ...record }
  if (value === undefined) delete next[name]
  else next[name] = value
  return next
}

function withQuestions(state: BuilderState, questions: Question[], selectedId = state.selectedId): BuilderState {
  return { ...state, definition: { ...state.definition, questions }, selectedId }
}

function mapQuestion(state: BuilderState, id: string, change: (question: Question) => Question): BuilderState {
  let changed = false
  const questions = state.definition.questions.map((question) => {
    if (question.id !== id) return question
    changed = true
    return change(question)
  })
  return changed ? withQuestions(state, questions) : state
}

function mapOptions(
  state: BuilderState,
  id: string,
  change: (options: readonly ChoiceOption[]) => ChoiceOption[],
): BuilderState {
  return mapQuestion(state, id, (question) =>
    isChoiceQuestion(question) ? { ...question, options: change(question.options) } : question,
  )
}

export function builderReducer(state: BuilderState, action: BuilderAction): BuilderState {
  const { questions } = state.definition
  switch (action.type) {
    case "select":
      return action.id === null || questions.some((question) => question.id === action.id)
        ? { ...state, selectedId: action.id }
        : state

    case "form/update":
      return { ...state, definition: { ...state.definition, ...action.patch } }

    case "question/add": {
      if (questions.length >= MAX_QUESTIONS) return state
      const question = createQuestion(action.questionType, takenKeys(state, null))
      const selected = action.atEnd ? -1 : questions.findIndex((item) => item.id === state.selectedId)
      const index = selected === -1 ? questions.length : selected + 1
      return withQuestions(state, insertAt(questions, index, question), question.id)
    }

    case "question/insert": {
      if (questions.length >= MAX_QUESTIONS || questions.some((item) => item.id === action.question.id)) return state
      const keys = takenKeys(state, null)
      const question = keys.has(action.question.key)
        ? { ...action.question, key: keyFromTitle(action.question.title, keys) }
        : action.question
      return withQuestions(state, insertAt(questions, action.index, question), question.id)
    }

    case "question/update":
      return mapQuestion(state, action.id, (question) => {
        const next = { ...question, ...action.patch } as Question
        if (action.patch.title !== undefined && action.patch.key === undefined && keyFollowsTitle(state, question)) {
          return { ...next, key: keyFromTitle(action.patch.title, takenKeys(state, question.id)) }
        }
        return next
      })

    case "question/replace":
      return mapQuestion(state, action.question.id, () => {
        const keys = takenKeys(state, action.question.id)
        return keys.has(action.question.key)
          ? { ...action.question, key: keyFromTitle(action.question.title, keys) }
          : action.question
      })

    case "question/change-type":
      return mapQuestion(state, action.id, (question) => {
        const follows = keyFollowsTitle(state, question)
        const changed = changeQuestionType(question, action.questionType)
        if (changed === question) return question
        const earlier = state.earlierKinds.get(changed.key)
        const kind = QUESTION_TYPE_INFO[changed.type].answerKind
        const kindClash = earlier !== undefined && earlier !== "none" && kind !== "none" && earlier !== kind
        return follows || kindClash
          ? { ...changed, key: keyFromTitle(changed.title, takenKeys(state, question.id)) }
          : changed
      })

    case "question/rule":
      return mapQuestion(
        state,
        action.id,
        (question) =>
          ({ ...question, validation: withEntry(question.validation, action.name, action.value) }) as Question,
      )

    case "question/setting":
      return mapQuestion(
        state,
        action.id,
        (question) => ({ ...question, settings: withEntry(question.settings, action.name, action.value) }) as Question,
      )

    case "question/move": {
      const index = questions.findIndex((question) => question.id === action.id)
      return index === -1 ? state : withQuestions(state, swap(questions, index, action.offset))
    }

    case "question/remove": {
      const index = questions.findIndex((question) => question.id === action.id)
      if (index === -1) return state
      const remaining = questions.filter((question) => question.id !== action.id)
      const selectedId =
        state.selectedId === action.id
          ? ((remaining[index] ?? remaining[index - 1] ?? null)?.id ?? null)
          : state.selectedId
      return withQuestions(state, remaining, selectedId)
    }

    case "option/add":
      return mapOptions(state, action.id, (options) =>
        options.length >= MAX_OPTIONS ? [...options] : [...options, nextOption(options)],
      )

    case "option/update":
      return mapOptions(state, action.id, (options) =>
        options.map((option, index) => (index === action.index ? { ...option, label: action.label } : option)),
      )

    case "option/move":
      return mapOptions(state, action.id, (options) => swap(options, action.index, action.offset))

    case "option/remove":
      return mapOptions(state, action.id, (options) => options.filter((_, index) => index !== action.index))

    case "option/paste":
      return mapOptions(state, action.id, (options) => pastedOptions(options, action.text))
  }
}

// ---------------------------------------------------------------------------
// Checks
// ---------------------------------------------------------------------------

export interface DraftCheck {
  /** What stops the draft from saving, such as a question with no title. */
  errors: DefinitionProblem[]
  /** What only stops it from being published, such as a choice question with one option. */
  warnings: DefinitionProblem[]
}

/** The problems in a draft as the builder holds it, tied to questions by ID. */
export function checkDraft(
  definition: FormDefinition,
  earlierKinds: ReadonlyMap<string, AnswerKind> = new Map(),
): DraftCheck {
  const parsed = formDefinitionSchema.safeParse(definition)
  return {
    errors: parsed.success ? [] : problemsFromIssues(parsed.error.issues, definition),
    warnings: publishProblems(parsed.success ? parsed.data : definition, earlierKinds),
  }
}
