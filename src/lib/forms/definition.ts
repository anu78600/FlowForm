import { z } from "zod"

import { isCalendarDate } from "@/lib/dates"

import { type ChoiceOption, keyFromTitle, OPTION_VALUE_PATTERN, QUESTION_KEY_PATTERN } from "./keys"
import { type AnswerKind, QUESTION_TYPE_INFO, type QuestionType } from "./question-types"

/**
 * A form's content as the builder edits it and the database stores it: the
 * form's own text and an ordered list of questions. Field names match the
 * database columns (form_versions, questions, question_options), so saving maps
 * them one to one. Each question type has its own rules (`validation`) and
 * presentation options (`settings`), listed in docs/02 §4.2.
 *
 * The schema holds what a draft needs to be saved, which is what the database
 * requires. Publishing also needs `publishProblems` to be empty, so an
 * unfinished draft (a choice question with one option so far) still autosaves.
 */

export const MAX_QUESTIONS = 250
export const MAX_OPTIONS = 250
export const FORM_TITLE_MAX = 200

/** The most characters a text answer can have, whatever its question allows. */
export const TEXT_ANSWER_LIMITS = { short_text: 500, long_text: 5000 } as const

/** Kinds of file an upload question can accept: the storage bucket's types (migration 08). */
export const FILE_KINDS = ["image", "pdf", "document", "spreadsheet"] as const
export type FileKind = (typeof FILE_KINDS)[number]

export const FILE_KIND_LABELS: Record<FileKind, string> = {
  image: "Images",
  pdf: "PDFs",
  document: "Documents",
  spreadsheet: "Spreadsheets",
}

export const MAX_FILES_PER_QUESTION = 10
/** The storage bucket refuses files over 10 MB. */
export const MAX_FILE_MB = 10

export const RATING_SCALE = { min: 3, max: 10, default: 5 } as const
export const RATING_ICONS = ["star", "number"] as const

/** "HH:MM" on a 24-hour clock. */
export const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/

const count = new Intl.NumberFormat("en-GB")

/**
 * The most a form's content can take up when saved, in bytes of JSON. A save
 * travels in one request, which the server refuses past 1 MB (Next.js's limit
 * for server actions); this leaves room for the rest of the request.
 */
export const MAX_DEFINITION_BYTES = 1_000_000

/** How many bytes `value` takes up as JSON, which is how a save sends it. */
export function definitionBytes(value: unknown): number {
  return new TextEncoder().encode(JSON.stringify(value)).length
}

/**
 * "850 KB", in thousands of bytes and rounded up, so a form even a byte over
 * the limit never reads as the limit itself.
 */
export function formatBytes(bytes: number): string {
  return `${count.format(Math.max(1, Math.ceil(bytes / 1000)))} KB`
}

/** Why a form too large to save can't be saved, and what to do about it. */
export function tooLargeMessage(bytes: number): string {
  return `This form is too large to save: ${formatBytes(bytes)}, and a save holds ${formatBytes(MAX_DEFINITION_BYTES)}. Shorten long lists of options or long texts, or split it into two forms.`
}

function fewerThan(max: number): string {
  return `Use ${count.format(max)} characters or fewer.`
}

/** A text column that may be empty: trimmed, and null when nothing is left. */
function optionalText(max: number) {
  return z
    .string()
    .trim()
    .max(max, fewerThan(max))
    .transform((value) => (value === "" ? null : value))
    .nullable()
}

/** A short label in `settings`, such as a unit. Left out when empty. */
function optionalLabel(max: number) {
  return z
    .string()
    .trim()
    .max(max, fewerThan(max))
    .transform((value) => value || undefined)
    .optional()
}

function wholeNumber(min: number, max: number) {
  const message = `Use a whole number from ${count.format(min)} to ${count.format(max)}.`
  return z.int(message).min(min, message).max(max, message)
}

// ---------------------------------------------------------------------------
// Rules and settings for each type
// ---------------------------------------------------------------------------

const noRules = z.strictObject({})
const noSettings = z.strictObject({})

function lengthRules(limit: number) {
  return z.strictObject({
    min_length: wholeNumber(1, limit).optional(),
    max_length: wholeNumber(1, limit).optional(),
  })
}

const numberRules = z.strictObject({
  min: z.number("Enter a number.").optional(),
  max: z.number("Enter a number.").optional(),
  decimals: wholeNumber(0, 6).optional(),
})

const percent = z.number("Enter a number.").min(0, "Use 0 to 100.").max(100, "Use 0 to 100.")

const percentageRules = z.strictObject({
  min: percent.optional(),
  max: percent.optional(),
  decimals: wholeNumber(0, 2).optional(),
})

const ratingRules = z.strictObject({
  scale: wholeNumber(RATING_SCALE.min, RATING_SCALE.max).default(RATING_SCALE.default),
})

/** A fixed day, or "today", which moves with the calendar. */
const dateLimit = z
  .string()
  .refine((value) => value === "today" || isCalendarDate(value), "Use a date like 2026-12-31, or today.")

const dateRules = z.strictObject({ min: dateLimit.optional(), max: dateLimit.optional() })

const timeLimit = z.string().regex(TIME_PATTERN, "Use a time like 09:30.")

/** A minimum later than the maximum is a range through midnight, such as a night shift. */
const timeRules = z.strictObject({ min: timeLimit.optional(), max: timeLimit.optional() })

const selectionRules = z.strictObject({
  min_selections: wholeNumber(1, MAX_OPTIONS).optional(),
  max_selections: wholeNumber(1, MAX_OPTIONS).optional(),
})

const fileRules = z.strictObject({
  max_files: wholeNumber(1, MAX_FILES_PER_QUESTION).default(1),
  max_file_mb: wholeNumber(1, MAX_FILE_MB).default(MAX_FILE_MB),
  accept: z
    .array(z.enum(FILE_KINDS))
    .min(1, "Choose at least one kind of file.")
    .refine((kinds) => new Set(kinds).size === kinds.length, "List each kind of file once.")
    .default(() => [...FILE_KINDS]),
})

const choiceSettings = z.strictObject({ shuffle: z.boolean().optional() })

const numberSettings = z.strictObject({ unit: optionalLabel(12) })

const ratingSettings = z.strictObject({
  icon: z.enum(RATING_ICONS).optional(),
  low_label: optionalLabel(40),
  high_label: optionalLabel(40),
})

const yesNoSettings = z.strictObject({ yes_label: optionalLabel(20), no_label: optionalLabel(20) })

/** On phones, open the camera instead of the photo library. */
const fileSettings = z.strictObject({ use_camera: z.boolean().optional() })

export const VALIDATION_SCHEMAS = {
  short_text: lengthRules(TEXT_ANSWER_LIMITS.short_text),
  long_text: lengthRules(TEXT_ANSWER_LIMITS.long_text),
  number: numberRules,
  email: noRules,
  phone: noRules,
  date: dateRules,
  time: timeRules,
  dropdown: noRules,
  single_choice: noRules,
  multiple_choice: selectionRules,
  yes_no: noRules,
  rating: ratingRules,
  percentage: percentageRules,
  file_upload: fileRules,
  section: noRules,
  info: noRules,
} satisfies Record<QuestionType, z.ZodType>

export const SETTINGS_SCHEMAS = {
  short_text: noSettings,
  long_text: noSettings,
  number: numberSettings,
  email: noSettings,
  phone: noSettings,
  date: noSettings,
  time: noSettings,
  dropdown: choiceSettings,
  single_choice: choiceSettings,
  multiple_choice: choiceSettings,
  yes_no: yesNoSettings,
  rating: ratingSettings,
  percentage: noSettings,
  file_upload: fileSettings,
  section: noSettings,
  info: noSettings,
} satisfies Record<QuestionType, z.ZodType>

// ---------------------------------------------------------------------------
// Questions
// ---------------------------------------------------------------------------

export const optionSchema = z.strictObject({
  value: z
    .string()
    .regex(
      OPTION_VALUE_PATTERN,
      "Start with a letter or digit, then use lower-case letters, digits, hyphens and underscores (63 at most).",
    ),
  label: z.string().trim().min(1, "Give the option a label.").max(300, fewerThan(300)),
})

const optionsSchema = z
  .array(optionSchema)
  .max(MAX_OPTIONS, `Use ${MAX_OPTIONS} options or fewer.`)
  .superRefine((options, ctx) => {
    const values = new Set<string>()
    options.forEach((option, index) => {
      if (values.has(option.value)) {
        ctx.addIssue({ code: "custom", path: [index, "value"], message: "Another option already uses this value." })
      }
      values.add(option.value)
    })
  })

const common = {
  id: z.uuid("Each question needs an ID."),
  key: z
    .string()
    .regex(
      QUESTION_KEY_PATTERN,
      "Start with a letter, then use lower-case letters, digits and underscores (63 at most).",
    ),
  title: z.string().trim().min(1, "Give the question a title.").max(500, fewerThan(500)),
  description: optionalText(5000),
}

const withPlaceholder = { ...common, placeholder: optionalText(200), is_required: z.boolean() }
const withoutPlaceholder = { ...common, placeholder: z.null(), is_required: z.boolean() }
const layoutBlock = {
  ...common,
  placeholder: z.null(),
  is_required: z.literal(false, "Sections and information text can't be required."),
}

function typeRules<const T extends QuestionType>(type: T) {
  return { type: z.literal(type), validation: VALIDATION_SCHEMAS[type], settings: SETTINGS_SCHEMAS[type] }
}

export const questionSchema = z.discriminatedUnion("type", [
  z.strictObject({ ...withPlaceholder, ...typeRules("short_text") }),
  z.strictObject({ ...withPlaceholder, ...typeRules("long_text") }),
  z.strictObject({ ...withPlaceholder, ...typeRules("email") }),
  z.strictObject({ ...withPlaceholder, ...typeRules("phone") }),
  z.strictObject({ ...withPlaceholder, ...typeRules("number") }),
  z.strictObject({ ...withPlaceholder, ...typeRules("percentage") }),
  z.strictObject({ ...withoutPlaceholder, ...typeRules("rating") }),
  z.strictObject({ ...withoutPlaceholder, ...typeRules("date") }),
  z.strictObject({ ...withoutPlaceholder, ...typeRules("time") }),
  z.strictObject({ ...withoutPlaceholder, ...typeRules("single_choice"), options: optionsSchema }),
  z.strictObject({ ...withoutPlaceholder, ...typeRules("multiple_choice"), options: optionsSchema }),
  z.strictObject({ ...withPlaceholder, ...typeRules("dropdown"), options: optionsSchema }),
  z.strictObject({ ...withoutPlaceholder, ...typeRules("yes_no") }),
  z.strictObject({ ...withoutPlaceholder, ...typeRules("file_upload") }),
  z.strictObject({ ...layoutBlock, ...typeRules("section") }),
  z.strictObject({ ...layoutBlock, ...typeRules("info") }),
])

export type Question = z.output<typeof questionSchema>
export type QuestionInput = z.input<typeof questionSchema>
export type QuestionOf<T extends QuestionType> = Extract<Question, { type: T }>
export type ChoiceQuestion = QuestionOf<"single_choice" | "multiple_choice" | "dropdown">

export function isChoiceQuestion(question: Question): question is ChoiceQuestion {
  return "options" in question
}

// ---------------------------------------------------------------------------
// The whole form
// ---------------------------------------------------------------------------

export const formDefinitionSchema = z
  .strictObject({
    title: z.string().trim().min(1, "Give the form a title.").max(FORM_TITLE_MAX, fewerThan(FORM_TITLE_MAX)),
    description: optionalText(5000),
    confirmation_message: optionalText(2000),
    questions: z
      .array(questionSchema)
      .max(MAX_QUESTIONS, `A form can have up to ${MAX_QUESTIONS} questions, sections and text blocks.`),
  })
  .superRefine((definition, ctx) => {
    const ids = new Set<string>()
    const keys = new Set<string>()
    definition.questions.forEach((question, index) => {
      if (ids.has(question.id)) {
        ctx.addIssue({ code: "custom", path: ["questions", index, "id"], message: "Another question has this ID." })
      }
      if (keys.has(question.key)) {
        ctx.addIssue({
          code: "custom",
          path: ["questions", index, "key"],
          message: "Another question already uses this key.",
        })
      }
      ids.add(question.id)
      keys.add(question.key)
    })
  })

export type FormDefinition = z.output<typeof formDefinitionSchema>
export type FormDefinitionInput = z.input<typeof formDefinitionSchema>

/** The title of a copy: "Copy of Event feedback", shortened to fit if needed. */
export function copyTitle(title: string): string {
  const copy = `Copy of ${title.trim()}`
  return copy.length <= FORM_TITLE_MAX ? copy : `${copy.slice(0, FORM_TITLE_MAX - 1).trimEnd()}…`
}

// ---------------------------------------------------------------------------
// Making and changing questions
// ---------------------------------------------------------------------------

export function defaultOptions(): ChoiceOption[] {
  return [
    { value: "option_1", label: "Option 1" },
    { value: "option_2", label: "Option 2" },
  ]
}

/** A new question of `type` with its default title, rules and settings, and a key not in `takenKeys`. */
export function createQuestion(type: QuestionType, takenKeys: Iterable<string> = []): Question {
  const info = QUESTION_TYPE_INFO[type]
  return questionSchema.parse({
    id: crypto.randomUUID(),
    key: keyFromTitle(info.defaultTitle, takenKeys),
    type,
    title: info.defaultTitle,
    description: null,
    placeholder: null,
    is_required: false,
    validation: {},
    settings: {},
    ...(info.hasOptions ? { options: defaultOptions() } : {}),
  })
}

/** Rules or settings the new type accepts as they are; otherwise the new type's defaults. */
function carryOver(schema: z.ZodType, value: unknown): unknown {
  const result = schema.safeParse(value)
  return result.success ? result.data : schema.parse({})
}

/**
 * The same question as another type. It keeps its ID, key, wording and help
 * text, and whatever else the new type can use: options move between the choice
 * types, and a text length limit stays if it fits. The wording isn't checked,
 * so this works on a question mid-edit in the builder (an empty title, say).
 */
export function changeQuestionType(question: Question, type: QuestionType): Question {
  if (question.type === type) return question
  const from = QUESTION_TYPE_INFO[question.type]
  const to = QUESTION_TYPE_INFO[type]
  const changed = {
    id: question.id,
    key: question.key,
    type,
    title: question.title === from.defaultTitle ? to.defaultTitle : question.title,
    description: question.description,
    placeholder: to.hasPlaceholder ? question.placeholder : null,
    is_required: to.answerable && question.is_required,
    validation: carryOver(VALIDATION_SCHEMAS[type], question.validation),
    settings: carryOver(SETTINGS_SCHEMAS[type], question.settings),
    ...(to.hasOptions ? { options: isChoiceQuestion(question) ? question.options : defaultOptions() } : {}),
  }
  // The rules, settings and options above come from the new type's own schemas.
  return changed as Question
}

// ---------------------------------------------------------------------------
// Checks before publishing
// ---------------------------------------------------------------------------

export interface DefinitionProblem {
  /** The question it concerns, or null for the form as a whole. */
  questionId: string | null
  /** Where in the question (or the form), as in a Zod issue: ["validation", "min"]. */
  path: readonly (string | number)[]
  message: string
}

function plural(n: number, word: string): string {
  return `${count.format(n)} ${word}${n === 1 ? "" : "s"}`
}

/** Settings that contradict each other, or a choice question without enough options. */
export function questionProblems(question: Question): DefinitionProblem[] {
  const problems: DefinitionProblem[] = []
  const add = (path: DefinitionProblem["path"], message: string) =>
    problems.push({ questionId: question.id, path, message })

  switch (question.type) {
    case "short_text":
    case "long_text": {
      const { min_length: min, max_length: max } = question.validation
      if (min !== undefined && max !== undefined && min > max) {
        add(["validation", "min_length"], "The minimum length is more than the maximum.")
      }
      break
    }
    case "number":
    case "percentage": {
      const { min, max } = question.validation
      if (min !== undefined && max !== undefined && min > max) {
        add(["validation", "min"], "The lowest number allowed is more than the highest.")
      }
      break
    }
    case "date": {
      const { min, max } = question.validation
      if (min && max && min !== "today" && max !== "today" && min > max) {
        add(["validation", "min"], "The earliest date is after the latest date.")
      }
      break
    }
    case "single_choice":
    case "dropdown":
    case "multiple_choice": {
      const needed = question.type === "multiple_choice" ? 1 : 2
      if (question.options.length < needed) add(["options"], `Add at least ${plural(needed, "option")}.`)

      const labels = new Set<string>()
      question.options.forEach((option, index) => {
        const label = option.label.toLocaleLowerCase()
        if (labels.has(label)) add(["options", index, "label"], `“${option.label}” is in the list twice.`)
        labels.add(label)
      })

      if (question.type === "multiple_choice") {
        const { min_selections: min, max_selections: max } = question.validation
        if (min !== undefined && max !== undefined && min > max) {
          add(["validation", "min_selections"], "The minimum number of choices is more than the maximum.")
        }
        if (min !== undefined && min > question.options.length) {
          add(
            ["validation", "min_selections"],
            `People must choose at least ${count.format(min)}, but there ${
              question.options.length === 1
                ? "is only 1 option"
                : `are only ${plural(question.options.length, "option")}`
            }.`,
          )
        }
      }
      break
    }
  }
  return problems
}

/**
 * Everything that stops a draft from being published. Empty when it's ready.
 * `earlierKinds` maps the keys used in the form's earlier versions to their
 * answer kinds: a key can't change from numbers to text, for example, or
 * analytics would mix the two. publish_form_version (migration 09) checks the
 * essentials again.
 */
export function publishProblems(
  definition: FormDefinition,
  earlierKinds: ReadonlyMap<string, AnswerKind> = new Map(),
): DefinitionProblem[] {
  const problems: DefinitionProblem[] = []
  if (!definition.questions.some((question) => QUESTION_TYPE_INFO[question.type].answerable)) {
    problems.push({
      questionId: null,
      path: ["questions"],
      message: "Add at least one question that people can answer.",
    })
  }
  definition.questions.forEach((question, index) => {
    problems.push(...questionProblems(question))
    const kind = QUESTION_TYPE_INFO[question.type].answerKind
    const earlier = earlierKinds.get(question.key)
    if (earlier && earlier !== "none" && kind !== "none" && earlier !== kind) {
      problems.push({
        questionId: question.id,
        path: ["key"],
        message:
          "This question takes a different kind of answer than in earlier versions. Give it a new key, so old and new answers aren't mixed.",
      })
    }
    const next = definition.questions[index + 1]
    if (question.type === "section" && (next === undefined || next.type === "section")) {
      problems.push({
        questionId: question.id,
        path: [],
        message: "This section is empty. Add questions after it, or remove it.",
      })
    }
  })
  return problems
}
