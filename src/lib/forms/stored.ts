import { z } from "zod"

import { Constants, type Enums } from "@/types/database"

import {
  createQuestion,
  formDefinitionSchema,
  MAX_OPTIONS,
  MAX_QUESTIONS,
  optionSchema,
  questionSchema,
  type FormDefinition,
  type Question,
} from "./definition"
import { type ChoiceOption, keyFromTitle } from "./keys"
import { ANSWER_KINDS, type AnswerKind, isQuestionType, type QuestionType } from "./question-types"

/**
 * Reading a form version back from the database (get_form_version, migration
 * 09) into the form model the builder edits.
 */

export type FormStatus = Enums<"form_status">
export type VersionStatus = Enums<"version_status">

/** Something stored that the form model no longer accepts, reset to its default. */
export interface Repair {
  /** The question it concerns, or null for the form's own text. */
  questionId: string | null
  /** What to call it: the question's title, or a part of the form such as "The form's title". */
  label: string
}

/** A sentence about a repair, for the builder's notice and the publish checks. */
export function describeRepair(repair: Repair): string {
  return repair.questionId
    ? `“${repair.label}” had settings that couldn't be read, so they were reset. Check them before publishing.`
    : `${repair.label} couldn't be read, so it was reset. Check it before publishing.`
}

export interface StoredDefinition {
  definition: FormDefinition
  /** Empty when everything could be read as stored, which is the normal case. */
  repairs: Repair[]
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

/** Each question type's own schema, from the discriminated union. */
const QUESTION_SHAPES = Object.fromEntries(
  questionSchema.options.map((member) => [member.shape.type.value, member.shape as Record<string, z.ZodType>]),
) as Record<QuestionType, Record<string, z.ZodType>>

/** The options that can still be read, each value once. */
function readOptions(raw: unknown): ChoiceOption[] {
  const options: ChoiceOption[] = []
  const values = new Set<string>()
  for (const item of Array.isArray(raw) ? raw.slice(0, MAX_OPTIONS) : []) {
    const option = optionSchema.safeParse(item)
    if (option.success && !values.has(option.data.value)) {
      options.push(option.data)
      values.add(option.data.value)
    }
  }
  return options
}

/**
 * For `validation` and `settings`: the stored entries the type's schema can
 * still read, with its defaults for the rest. Undefined for anything else.
 */
function readEntries(schema: z.ZodType, raw: unknown): unknown {
  if (!(schema instanceof z.ZodObject) || !isRecord(raw)) return undefined
  const kept: Record<string, unknown> = {}
  for (const [key, entry] of Object.entries(schema.shape as Record<string, z.ZodType>)) {
    if (raw[key] !== undefined && entry.safeParse(raw[key]).success) kept[key] = raw[key]
  }
  const result = schema.safeParse(kept)
  return result.success ? result.data : undefined
}

/**
 * A question as stored, or as near to it as the model allows: a field that
 * can't be read takes the type's default (rules and settings entry by entry),
 * options that can't be read are dropped, and a repeated ID or key is
 * replaced. Null for an item of no known type.
 */
function mendQuestion(item: unknown, ids: ReadonlySet<string>, keys: ReadonlySet<string>): Question | null {
  if (!isRecord(item) || !isQuestionType(item.type)) return null
  const base = createQuestion(item.type, keys) as Record<string, unknown>

  const fields: Record<string, unknown> = {}
  for (const [field, schema] of Object.entries(QUESTION_SHAPES[item.type])) {
    const value = schema.safeParse(item[field])
    if (value.success) fields[field] = value.data
    else if (field === "options") fields[field] = readOptions(item[field])
    else fields[field] = readEntries(schema, item[field]) ?? base[field]
  }
  if (ids.has(fields.id as string)) fields.id = base.id
  if (keys.has(fields.key as string)) fields.key = keyFromTitle(fields.title as string, keys)

  const mended = questionSchema.safeParse(fields)
  return mended.success ? mended.data : (base as Question)
}

/**
 * A stored definition as the builder edits it. The database holds only what
 * the form model accepted when it was saved, so this normally parses as it is.
 * If the model has since become stricter, or a row was written by hand, the
 * parts it no longer accepts are reset and listed in `repairs`: the builder
 * says so, rather than refusing to open the form.
 */
export function readStoredDefinition(raw: unknown): StoredDefinition {
  const whole = formDefinitionSchema.safeParse(raw)
  if (whole.success) return { definition: whole.data, repairs: [] }

  const source = isRecord(raw) ? raw : {}
  const repairs: Repair[] = []
  const { shape } = formDefinitionSchema

  const title = shape.title.safeParse(source.title)
  if (!title.success) repairs.push({ questionId: null, label: "The form's title" })
  const description = shape.description.safeParse(source.description)
  if (!description.success) repairs.push({ questionId: null, label: "The form's description" })
  const confirmation = shape.confirmation_message.safeParse(source.confirmation_message)
  if (!confirmation.success) repairs.push({ questionId: null, label: "The confirmation message" })

  const items: unknown[] = Array.isArray(source.questions) ? source.questions : []
  if (!Array.isArray(source.questions)) repairs.push({ questionId: null, label: "The list of questions" })
  if (items.length > MAX_QUESTIONS) {
    repairs.push({ questionId: null, label: `Questions after the first ${MAX_QUESTIONS}, which were left out` })
  }

  const questions: Question[] = []
  const ids = new Set<string>()
  const keys = new Set<string>()
  for (const item of items.slice(0, MAX_QUESTIONS)) {
    const parsed = questionSchema.safeParse(item)
    const intact = parsed.success && !ids.has(parsed.data.id) && !keys.has(parsed.data.key)
    const question = intact ? parsed.data : mendQuestion(item, ids, keys)
    if (!question) {
      repairs.push({ questionId: null, label: "A question of an unknown type, which was left out" })
      continue
    }
    if (!intact) repairs.push({ questionId: question.id, label: question.title })
    questions.push(question)
    ids.add(question.id)
    keys.add(question.key)
  }

  return {
    definition: formDefinitionSchema.parse({
      title: title.success ? title.data : "Untitled form",
      description: description.success ? description.data : null,
      confirmation_message: confirmation.success ? confirmation.data : null,
      questions,
    }),
    repairs,
  }
}

// ---------------------------------------------------------------------------
// A whole version
// ---------------------------------------------------------------------------

const storedVersionSchema = z.object({
  form_id: z.uuid(),
  slug: z.string(),
  form_status: z.enum(Constants.public.Enums.form_status),
  current_version_id: z.uuid().nullable(),
  version_id: z.uuid(),
  version_number: z.int(),
  status: z.enum(Constants.public.Enums.version_status),
  revision: z.int(),
  based_on_version_id: z.uuid().nullable(),
  published_at: z.string().nullable(),
  change_note: z.string().nullable(),
  definition: z.unknown(),
  earlier_kinds: z.record(z.string(), z.enum(ANSWER_KINDS)),
})

export interface FormVersionDetails extends StoredDefinition {
  formId: string
  slug: string
  formStatus: FormStatus
  /** The form's live version, if it has one. */
  currentVersionId: string | null
  versionId: string
  versionNumber: number
  status: VersionStatus
  /** Goes up by one with every save; a save or publish names the revision it started from. */
  revision: number
  basedOnVersionId: string | null
  publishedAt: string | null
  changeNote: string | null
  /** The kind of answer each key took in the form's earlier versions, for publishProblems. */
  earlierKinds: ReadonlyMap<string, AnswerKind>
}

/** What get_form_version returns, checked and in the app's terms. Throws if it isn't what migration 09 returns. */
export function parseStoredVersion(raw: unknown): FormVersionDetails {
  const version = storedVersionSchema.parse(raw)
  return {
    formId: version.form_id,
    slug: version.slug,
    formStatus: version.form_status,
    currentVersionId: version.current_version_id,
    versionId: version.version_id,
    versionNumber: version.version_number,
    status: version.status,
    revision: version.revision,
    basedOnVersionId: version.based_on_version_id,
    publishedAt: version.published_at,
    changeNote: version.change_note,
    earlierKinds: new Map(Object.entries(version.earlier_kinds)),
    ...readStoredDefinition(version.definition),
  }
}
