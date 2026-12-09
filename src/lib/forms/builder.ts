import {
  changeQuestionType,
  createQuestion,
  definitionBytes,
  formDefinitionSchema,
  isChoiceQuestion,
  MAX_DEFINITION_BYTES,
  MAX_OPTIONS,
  MAX_QUESTIONS,
  publishProblems,
  tooLargeMessage,
  type DefinitionProblem,
  type FormDefinition,
  type Question,
} from "./definition"
import { problemsFromIssues } from "./errors"
import { type ChoiceOption, keyFromTitle, optionValueFromLabel, parseOptionLines, uniqueQuestionKey } from "./keys"
import { type AnswerKind, QUESTION_TYPE_INFO, type QuestionType } from "./question-types"

/**
 * The form builder's edits, as one pure reducer over the draft so they can be
 * tested without a browser. The draft may be mid-edit (an empty title, say):
 * nothing here checks the wording, and `checkDraft` says what stops a save.
 * Every edit can be undone, and sections can be folded to just their heading.
 */

/** The draft at one moment, for undo and redo. */
interface Snapshot {
  definition: FormDefinition
  selectedId: string | null
}

export interface BuilderHistory {
  /** The drafts before each edit, the latest last. */
  past: readonly Snapshot[]
  /** The drafts undone, the latest undone last. A new edit clears them. */
  future: readonly Snapshot[]
  /**
   * The field the last edit typed into. More typing there joins the same undo
   * step, so undo takes back a word or a sentence rather than one letter.
   */
  typing: string | null
}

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
  /** Sections shown as just their heading, with their questions hidden. Never hides the selected question. */
  folded: ReadonlySet<string>
  history: BuilderHistory
}

/** How many edits can be undone. */
export const HISTORY_LIMIT = 100

const NO_HISTORY: BuilderHistory = { past: [], future: [], typing: null }

export function initialBuilderState(
  definition: FormDefinition,
  earlierKinds: ReadonlyMap<string, AnswerKind> = new Map(),
): BuilderState {
  return { definition, selectedId: null, earlierKinds, folded: new Set(), history: NO_HISTORY }
}

/** The fields every question has, as the settings panel edits them. */
export type QuestionPatch = Partial<Pick<Question, "title" | "description" | "placeholder" | "is_required" | "key">>

export type FormPatch = Partial<Pick<FormDefinition, "title" | "description" | "confirmation_message">>

export type BuilderAction =
  | { type: "select"; id: string | null }
  | { type: "form/update"; patch: FormPatch }
  /**
   * After the selected question, or at the end with `atEnd` (or when none is
   * selected), or just before the question `before` (a type dragged onto the form).
   */
  | { type: "question/add"; questionType: QuestionType; atEnd?: boolean; before?: string }
  | { type: "question/insert"; question: Question; index: number }
  | { type: "question/update"; id: string; patch: QuestionPatch }
  /** Puts back an earlier copy of a question, such as before a type change that dropped its options. */
  | { type: "question/replace"; question: Question }
  | { type: "question/change-type"; id: string; questionType: QuestionType }
  | { type: "question/rule"; id: string; name: string; value: unknown }
  | { type: "question/setting"; id: string; name: string; value: unknown }
  /** One place up or down. A section moves with its questions, past a whole section. */
  | { type: "question/move"; id: string; offset: -1 | 1 }
  /** Dragged to where `overId` was, and selected (see `droppedQuestions`). */
  | { type: "question/drop"; id: string; overId: string }
  /** A copy just after it, selected. A section is copied with its questions. */
  | { type: "question/duplicate"; id: string }
  | { type: "question/remove"; id: string }
  | { type: "option/add"; id: string }
  | { type: "option/update"; id: string; index: number; label: string }
  | { type: "option/move"; id: string; index: number; offset: -1 | 1 }
  | { type: "option/remove"; id: string; index: number }
  | { type: "option/paste"; id: string; text: string }
  | { type: "section/fold"; id: string; folded: boolean }
  | { type: "section/fold-all"; folded: boolean }
  /** The draft as saved somewhere else, chosen after a save conflict. Undo starts again from here. */
  | { type: "definition/replace"; definition: FormDefinition }
  | { type: "history/undo" }
  | { type: "history/redo" }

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

/**
 * The key for a copy of `question`: what its title gives if its key follows
 * the title, otherwise its key numbered ("site_lead_2"), counting on from a
 * number it already has ("notes_2" is copied as "notes_3").
 */
function copyKey(state: BuilderState, question: Question, taken: ReadonlySet<string>): string {
  if (keyFollowsTitle(state, question)) return keyFromTitle(question.title, taken)
  const base = question.key.replace(/_\d+$/, "")
  return uniqueQuestionKey(base !== question.key && taken.has(base) ? base : question.key, taken)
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
// Sections
// ---------------------------------------------------------------------------

/** A section with the questions after it, up to the next section; or the questions before the first section. */
export interface FormPart {
  section: Question | null
  /** Its questions in order, the section first when there is one. */
  items: Question[]
}

export function formParts(questions: readonly Question[]): FormPart[] {
  const parts: FormPart[] = []
  for (const question of questions) {
    const last = parts.at(-1)
    if (question.type === "section" || !last) {
      parts.push({ section: question.type === "section" ? question : null, items: [question] })
    } else {
      last.items.push(question)
    }
  }
  return parts
}

/** The section a question is in, or null before the first section. A section is in itself. */
export function sectionOf(questions: readonly Question[], id: string): Question | null {
  for (let index = questions.findIndex((question) => question.id === id); index >= 0; index--) {
    if (questions[index].type === "section") return questions[index]
  }
  return null
}

/** What the canvas shows: every question except those in folded sections. */
export function visibleQuestions(questions: readonly Question[], folded: ReadonlySet<string>): readonly Question[] {
  if (folded.size === 0) return questions
  const visible: Question[] = []
  let hiding = false
  for (const question of questions) {
    if (question.type === "section") hiding = folded.has(question.id)
    else if (hiding) continue
    visible.push(question)
  }
  return visible
}

export interface MoveLimits {
  up: boolean
  down: boolean
}

/** Which ways each question can move one place: a section only past another section, with its questions. */
export function moveLimits(questions: readonly Question[]): Map<string, MoveLimits> {
  const limits = new Map<string, MoveLimits>()
  questions.forEach((question, index) => {
    limits.set(question.id, { up: index > 0, down: index < questions.length - 1 })
  })
  const parts = formParts(questions)
  parts.forEach((part, index) => {
    if (part.section) {
      limits.set(part.section.id, { up: Boolean(parts[index - 1]?.section), down: index < parts.length - 1 })
    }
  })
  return limits
}

/** What a copy of the question at `index` copies: a section comes with its questions. */
function copied(questions: readonly Question[], index: number): readonly Question[] {
  if (questions[index].type !== "section") return [questions[index]]
  const next = questions.findIndex((item, at) => at > index && item.type === "section")
  return questions.slice(index, next === -1 ? questions.length : next)
}

/** Whether `id` can be copied without going over the most questions a form can have. */
export function canDuplicate(questions: readonly Question[], id: string): boolean {
  const index = questions.findIndex((question) => question.id === id)
  return index !== -1 && questions.length + copied(questions, index).length <= MAX_QUESTIONS
}

function arrayMove<T>(items: readonly T[], from: number, to: number): T[] {
  const next = [...items]
  next.splice(to, 0, ...next.splice(from, 1))
  return next
}

/** One place up or down, as `moveLimits` allows; null when it can't go that way. */
function movedQuestions(questions: readonly Question[], id: string, offset: -1 | 1): Question[] | null {
  const index = questions.findIndex((question) => question.id === id)
  if (index === -1) return null
  if (questions[index].type !== "section") {
    const other = index + offset
    return other < 0 || other >= questions.length ? null : swap(questions, index, offset)
  }
  const parts = formParts(questions)
  const from = parts.findIndex((part) => part.section?.id === id)
  const to = from + offset
  if (to < 0 || to >= parts.length || parts[to].section === null) return null
  return swap(parts, from, offset).flatMap((part) => part.items)
}

/**
 * The questions after `id` is dropped where `overId` was. The canvas lists
 * what's shown, each folded section standing for its questions, and the drop
 * moves `id` to `overId`'s place in that list, as dragging showed it. A
 * section is dragged among sections only, with its questions, and never above
 * the questions before the first section: dropped on one of those, it goes first.
 */
function droppedQuestions(
  questions: readonly Question[],
  folded: ReadonlySet<string>,
  id: string,
  overId: string,
): Question[] | null {
  const active = questions.find((question) => question.id === id)
  if (!active || id === overId) return null
  const parts = formParts(questions)

  if (active.type === "section") {
    const opening = parts[0]?.section === null ? parts[0] : null
    const sections = opening ? parts.slice(1) : parts
    const over = parts.find((part) => part.items.some((item) => item.id === overId))
    if (!over) return null
    const from = sections.findIndex((part) => part.section === active)
    const to = over === opening ? 0 : sections.indexOf(over)
    if (from === to) return null
    return [...(opening?.items ?? []), ...arrayMove(sections, from, to).flatMap((part) => part.items)]
  }

  const shown = visibleQuestions(questions, folded)
  const from = shown.indexOf(active)
  const to = shown.findIndex((question) => question.id === overId)
  if (from === -1 || to === -1) return null
  const hidden = new Map<string, Question[]>()
  for (const part of parts) {
    if (part.section && folded.has(part.section.id)) hidden.set(part.section.id, part.items.slice(1))
  }
  return arrayMove(shown, from, to).flatMap((question) => [question, ...(hidden.get(question.id) ?? [])])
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

/** One edit (or a change of selection or folding), before history and folding are seen to. */
function edit(state: BuilderState, action: Exclude<BuilderAction, NotAnEdit>): BuilderState {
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
      const before = action.before === undefined ? -1 : questions.findIndex((item) => item.id === action.before)
      const selected = action.atEnd ? -1 : questions.findIndex((item) => item.id === state.selectedId)
      const index = before !== -1 ? before : selected === -1 ? questions.length : selected + 1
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
      const moved = movedQuestions(questions, action.id, action.offset)
      return moved ? withQuestions(state, moved) : state
    }

    case "question/drop": {
      const dropped = droppedQuestions(questions, state.folded, action.id, action.overId)
      return dropped ? withQuestions(state, dropped, action.id) : state
    }

    case "question/duplicate": {
      const index = questions.findIndex((question) => question.id === action.id)
      if (index === -1 || !canDuplicate(questions, action.id)) return state
      const originals = copied(questions, index)
      const taken = takenKeys(state, null)
      const copies = originals.map((question) => {
        const key = copyKey(state, question, taken)
        taken.add(key)
        return { ...question, id: crypto.randomUUID(), key }
      })
      const at = index + originals.length
      const next = withQuestions(state, [...questions.slice(0, at), ...copies, ...questions.slice(at)], copies[0].id)
      // A folded section's copy is folded too, so the form looks as it did with one more section.
      return state.folded.has(action.id) ? { ...next, folded: new Set(state.folded).add(copies[0].id) } : next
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

    case "section/fold": {
      const section = questions.find((question) => question.id === action.id)
      if (section?.type !== "section" || state.folded.has(section.id) === action.folded) return state
      const folded = new Set(state.folded)
      if (action.folded) folded.add(section.id)
      else folded.delete(section.id)
      // Folding away the selected question selects its section, which stays in view.
      const hidesSelection =
        action.folded &&
        state.selectedId !== null &&
        state.selectedId !== section.id &&
        sectionOf(questions, state.selectedId) === section
      return { ...state, folded, selectedId: hidesSelection ? section.id : state.selectedId }
    }

    case "section/fold-all": {
      if (!action.folded) return state.folded.size === 0 ? state : { ...state, folded: new Set() }
      const sections = questions.filter((question) => question.type === "section")
      if (sections.every((section) => state.folded.has(section.id))) return state
      const home = state.selectedId === null ? null : sectionOf(questions, state.selectedId)
      return {
        ...state,
        folded: new Set(sections.map((section) => section.id)),
        selectedId: home?.id ?? state.selectedId,
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Undo, redo and folding
// ---------------------------------------------------------------------------

/** Actions the reducer handles before `edit`, as they change the history itself. */
type NotAnEdit = { type: "definition/replace" | "history/undo" | "history/redo" }

/**
 * Which field an edit typed into, when it's a keystroke in a text or number
 * field: more of the same joins the same undo step. Null for everything else,
 * including a switch, which is one step each time.
 */
function typingIn(action: BuilderAction): string | null {
  switch (action.type) {
    case "form/update":
      return `form:${Object.keys(action.patch).sort().join()}`
    case "question/update":
      return "is_required" in action.patch ? null : `${action.id}:${Object.keys(action.patch).sort().join()}`
    case "question/rule":
    case "question/setting":
      return typeof action.value === "boolean" ? null : `${action.id}:${action.type}:${action.name}`
    case "option/update":
      return `${action.id}:option:${action.index}`
    default:
      return null
  }
}

/** `after`, with `before` kept for undo when the edit changed the draft. */
function recorded(before: BuilderState, after: BuilderState, action: BuilderAction): BuilderState {
  if (after === before) return before
  const { history } = before
  if (after.definition === before.definition) {
    return history.typing === null ? after : { ...after, history: { ...history, typing: null } }
  }
  const typing = typingIn(action)
  if (typing !== null && typing === history.typing) {
    return { ...after, history: history.future.length === 0 ? history : { ...history, future: [] } }
  }
  const snapshot: Snapshot = { definition: before.definition, selectedId: before.selectedId }
  return { ...after, history: { past: [...history.past.slice(1 - HISTORY_LIMIT), snapshot], future: [], typing } }
}

/** Back to the draft before the last edit, or forward to the one last undone, with its selection. */
function travelled(state: BuilderState, back: boolean): BuilderState {
  const { past, future } = state.history
  const target = (back ? past : future).at(-1)
  if (!target) return state
  const now: Snapshot = { definition: state.definition, selectedId: state.selectedId }
  const history: BuilderHistory = back
    ? { past: past.slice(0, -1), future: [...future, now], typing: null }
    : { past: [...past, now], future: future.slice(0, -1), typing: null }
  return { ...state, definition: target.definition, selectedId: target.selectedId, history }
}

/** Unfolds a section hiding the selected question, or one just moved, so it's in view. */
function revealed(state: BuilderState, moved: string | null): BuilderState {
  if (state.folded.size === 0) return state
  let folded: Set<string> | null = null
  for (const id of [state.selectedId, moved]) {
    if (id === null) continue
    const section = sectionOf(state.definition.questions, id)
    if (section && section.id !== id && (folded ?? state.folded).has(section.id)) {
      folded ??= new Set(state.folded)
      folded.delete(section.id)
    }
  }
  return folded ? { ...state, folded } : state
}

export function builderReducer(state: BuilderState, action: BuilderAction): BuilderState {
  let next: BuilderState
  switch (action.type) {
    case "history/undo":
    case "history/redo":
      next = travelled(state, action.type === "history/undo")
      break
    case "definition/replace": {
      const { definition } = action
      const kept = definition.questions.some((question) => question.id === state.selectedId)
      next = { ...state, definition, selectedId: kept ? state.selectedId : null, history: NO_HISTORY }
      break
    }
    default:
      next = recorded(state, edit(state, action), action)
  }
  if (next === state) return state
  return revealed(next, action.type === "question/move" || action.type === "question/drop" ? action.id : null)
}

/** Whether there's an edit to undo, or one to redo. */
export function canUndo(state: BuilderState): boolean {
  return state.history.past.length > 0
}

export function canRedo(state: BuilderState): boolean {
  return state.history.future.length > 0
}

// ---------------------------------------------------------------------------
// Checks
// ---------------------------------------------------------------------------

export interface DraftCheck {
  /** What stops the draft from saving, such as a question with no title. */
  errors: DefinitionProblem[]
  /** What only stops it from being published, such as a choice question with one option. */
  warnings: DefinitionProblem[]
  /** How much a save of the draft sends, in bytes; a save holds MAX_DEFINITION_BYTES. */
  bytes: number
}

/** The problems in a draft as the builder holds it, tied to questions by ID. */
export function checkDraft(
  definition: FormDefinition,
  earlierKinds: ReadonlyMap<string, AnswerKind> = new Map(),
): DraftCheck {
  const parsed = formDefinitionSchema.safeParse(definition)
  const errors = parsed.success ? [] : problemsFromIssues(parsed.error.issues, definition)
  const bytes = definitionBytes(definition)
  if (bytes > MAX_DEFINITION_BYTES) errors.push({ questionId: null, path: [], message: tooLargeMessage(bytes) })
  return { errors, warnings: publishProblems(parsed.success ? parsed.data : definition, earlierKinds), bytes }
}
