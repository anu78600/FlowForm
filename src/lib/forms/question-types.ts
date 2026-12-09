/**
 * The question types, in the order of the database enum `public.question_type`
 * (migration 01). The unit tests compare the two lists, so a type is added in
 * both places or neither.
 */
export const QUESTION_TYPES = [
  "short_text",
  "long_text",
  "number",
  "email",
  "phone",
  "date",
  "time",
  "dropdown",
  "single_choice",
  "multiple_choice",
  "yes_no",
  "rating",
  "percentage",
  "file_upload",
  "section",
  "info",
] as const

export type QuestionType = (typeof QUESTION_TYPES)[number]

export type QuestionGroup = "text" | "choice" | "number" | "datetime" | "media" | "layout"

/**
 * The kind of value a type's answers are. A question key keeps its kind from
 * one version to the next, so analytics never mix numbers with text. The
 * database's private.answer_kind() returns the same (migration 09; a test
 * compares them).
 */
export const ANSWER_KINDS = ["text", "number", "date", "time", "choice", "choices", "boolean", "files", "none"] as const

export type AnswerKind = (typeof ANSWER_KINDS)[number]

export interface QuestionTypeInfo {
  label: string
  /** One line for the palette: what the type is for. */
  hint: string
  group: QuestionGroup
  /** The title a new question of this type starts with. */
  defaultTitle: string
  /** False for layout blocks (sections and information text), which take no answer. */
  answerable: boolean
  answerKind: AnswerKind
  /** Choice types carry a list of options. */
  hasOptions: boolean
  /** Types whose input shows placeholder text. */
  hasPlaceholder: boolean
}

export const QUESTION_TYPE_INFO: Record<QuestionType, QuestionTypeInfo> = {
  short_text: {
    label: "Short text",
    hint: "One line, such as a name or a code",
    group: "text",
    defaultTitle: "Untitled question",
    answerable: true,
    answerKind: "text",
    hasOptions: false,
    hasPlaceholder: true,
  },
  long_text: {
    label: "Long text",
    hint: "Several lines, such as comments",
    group: "text",
    defaultTitle: "Untitled question",
    answerable: true,
    answerKind: "text",
    hasOptions: false,
    hasPlaceholder: true,
  },
  email: {
    label: "Email",
    hint: "An email address, checked as it's typed",
    group: "text",
    defaultTitle: "Email address",
    answerable: true,
    answerKind: "text",
    hasOptions: false,
    hasPlaceholder: true,
  },
  phone: {
    label: "Phone",
    hint: "A phone number, with the phone's number pad",
    group: "text",
    defaultTitle: "Phone number",
    answerable: true,
    answerKind: "text",
    hasOptions: false,
    hasPlaceholder: true,
  },
  single_choice: {
    label: "Single choice",
    hint: "Pick one option from a list",
    group: "choice",
    defaultTitle: "Untitled question",
    answerable: true,
    answerKind: "choice",
    hasOptions: true,
    hasPlaceholder: false,
  },
  multiple_choice: {
    label: "Multiple choice",
    hint: "Tick any number of options",
    group: "choice",
    defaultTitle: "Untitled question",
    answerable: true,
    answerKind: "choices",
    hasOptions: true,
    hasPlaceholder: false,
  },
  dropdown: {
    label: "Dropdown",
    hint: "Pick one option from a long list",
    group: "choice",
    defaultTitle: "Untitled question",
    answerable: true,
    answerKind: "choice",
    hasOptions: true,
    hasPlaceholder: true,
  },
  yes_no: {
    label: "Yes or no",
    hint: "A single yes-or-no answer",
    group: "choice",
    defaultTitle: "Untitled question",
    answerable: true,
    answerKind: "boolean",
    hasOptions: false,
    hasPlaceholder: false,
  },
  number: {
    label: "Number",
    hint: "A number, with optional limits and a unit",
    group: "number",
    defaultTitle: "Untitled question",
    answerable: true,
    answerKind: "number",
    hasOptions: false,
    hasPlaceholder: true,
  },
  percentage: {
    label: "Percentage",
    hint: "A percentage from 0 to 100",
    group: "number",
    defaultTitle: "Untitled question",
    answerable: true,
    answerKind: "number",
    hasOptions: false,
    hasPlaceholder: true,
  },
  rating: {
    label: "Rating",
    hint: "A score on a scale, such as 1 to 5",
    group: "number",
    defaultTitle: "How would you rate it?",
    answerable: true,
    answerKind: "number",
    hasOptions: false,
    hasPlaceholder: false,
  },
  date: {
    label: "Date",
    hint: "A calendar date",
    group: "datetime",
    defaultTitle: "Date",
    answerable: true,
    answerKind: "date",
    hasOptions: false,
    hasPlaceholder: false,
  },
  time: {
    label: "Time",
    hint: "A time of day",
    group: "datetime",
    defaultTitle: "Time",
    answerable: true,
    answerKind: "time",
    hasOptions: false,
    hasPlaceholder: false,
  },
  file_upload: {
    label: "File upload",
    hint: "Photos or documents",
    group: "media",
    defaultTitle: "Upload a file",
    answerable: true,
    answerKind: "files",
    hasOptions: false,
    hasPlaceholder: false,
  },
  section: {
    label: "Section",
    hint: "A heading that starts a new part of the form",
    group: "layout",
    defaultTitle: "Untitled section",
    answerable: false,
    answerKind: "none",
    hasOptions: false,
    hasPlaceholder: false,
  },
  info: {
    label: "Information",
    hint: "Text to read, with no answer",
    group: "layout",
    defaultTitle: "Information",
    answerable: false,
    answerKind: "none",
    hasOptions: false,
    hasPlaceholder: false,
  },
}

/** The builder's palette: groups in this order, types in this order within each. */
export const QUESTION_GROUPS: readonly { group: QuestionGroup; label: string; types: readonly QuestionType[] }[] = [
  { group: "text", label: "Text", types: ["short_text", "long_text", "email", "phone"] },
  { group: "choice", label: "Choice", types: ["single_choice", "multiple_choice", "dropdown", "yes_no"] },
  { group: "number", label: "Number & scale", types: ["number", "percentage", "rating"] },
  { group: "datetime", label: "Date & time", types: ["date", "time"] },
  { group: "media", label: "Media", types: ["file_upload"] },
  { group: "layout", label: "Layout", types: ["section", "info"] },
]

export function isQuestionType(value: unknown): value is QuestionType {
  return typeof value === "string" && (QUESTION_TYPES as readonly string[]).includes(value)
}
