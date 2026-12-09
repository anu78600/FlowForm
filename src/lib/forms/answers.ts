import { z } from "zod"

import { DEFAULT_REGION, formatCalendarDate, isCalendarDate } from "@/lib/dates"

import { type FormDefinition, type Question, TEXT_ANSWER_LIMITS, TIME_PATTERN } from "./definition"

/**
 * What a person's answers must look like, built from a form version. The server
 * checks every submission with it, and the preview uses the same rules, so a
 * form behaves the same in both.
 *
 * Answers are keyed by question key and stored as JSON (submission_answers.value):
 * text, a number, true or false, a date ("2026-12-31"), a time ("09:30"), an
 * option's value, a list of option values, or a list of uploaded file IDs.
 * Sections and information text take no answer.
 */

export type AnswerValue = string | number | boolean | string[]
export type Answers = Record<string, AnswerValue>

export interface AnswerContext {
  /** Today in the organisation's time zone (YYYY-MM-DD), for date limits set to "today". */
  today: string
  /** How numbers and dates are written in messages. */
  locale?: string
}

/** Numbers beyond a quadrillion are refused: JSON can't carry every digit of them. */
export const LARGEST_NUMBER = 1e15

/** No answer: nothing, empty or blank text, or an empty list. False and 0 are answers. */
export function isEmptyAnswer(value: unknown): boolean {
  if (value === undefined || value === null) return true
  if (typeof value === "string") return value.trim() === ""
  if (Array.isArray(value)) return value.length === 0
  return false
}

/** Adds one plain-language message when `problem` finds something wrong. */
function checked<T>(schema: z.ZodType<T>, problem: (value: T) => string | null): z.ZodType<T> {
  return schema.superRefine((value, ctx) => {
    const message = problem(value)
    if (message !== null) ctx.addIssue({ code: "custom", message })
  })
}

/** Whether `value` has at most `places` decimal places, allowing for binary rounding (0.1 + 0.2). */
function hasDecimalPlaces(value: number, places: number): boolean {
  const scaled = value * 10 ** places
  return Math.abs(scaled - Math.round(scaled)) <= 1e-9 * Math.max(1, Math.abs(scaled))
}

function isPhoneNumber(text: string): boolean {
  return text.length <= 30 && /^\+?\d{6,15}$/.test(text.replace(/[\s().-]/g, ""))
}

/** Inside the range, where a minimum after the maximum means the range runs through midnight. */
function timeInRange(time: string, min: string | undefined, max: string | undefined): boolean {
  if (min && max && min > max) return time >= min || time <= max
  return (!min || time >= min) && (!max || time <= max)
}

const emailFormat = z.email()

function wording(context: AnswerContext) {
  const locale = context.locale ?? DEFAULT_REGION.locale
  const numbers = new Intl.NumberFormat(locale, { maximumFractionDigits: 6 })
  return {
    number: (n: number) => numbers.format(n),
    count: (n: number, word: string) => `${numbers.format(n)} ${word}${n === 1 ? "" : "s"}`,
    day: (limit: string) => (limit === "today" ? "today" : formatCalendarDate(limit, locale)),
  }
}

/** The rules for one question's answer, or null for sections and information text. */
export function answerSchemaFor(question: Question, context: AnswerContext): z.ZodType<AnswerValue> | null {
  const words = wording(context)

  switch (question.type) {
    case "short_text":
    case "long_text": {
      const { min_length: min, max_length: max } = question.validation
      const limit = Math.min(max ?? Infinity, TEXT_ANSWER_LIMITS[question.type])
      return checked(z.string("Enter some text.").trim(), (text) => {
        if (text.length > limit) return `Use ${words.number(limit)} characters or fewer.`
        if (min !== undefined && text.length < min) return `Use at least ${words.count(min, "character")}.`
        return null
      })
    }

    case "email":
      return checked(z.string("Enter an email address.").trim(), (text) =>
        text.length <= 254 && emailFormat.safeParse(text).success
          ? null
          : "Enter an email address, like name@example.com.",
      )

    case "phone":
      return checked(z.string("Enter a phone number.").trim(), (text) =>
        isPhoneNumber(text) ? null : "Enter a phone number, using digits and an optional + at the start.",
      )

    case "number":
    case "percentage": {
      const { decimals } = question.validation
      const percentage = question.type === "percentage"
      const min = question.validation.min ?? (percentage ? 0 : undefined)
      const max = question.validation.max ?? (percentage ? 100 : undefined)
      const noun = percentage ? "a percentage" : "a number"
      return checked(z.number(`Enter ${noun}.`), (value) => {
        if (Math.abs(value) > LARGEST_NUMBER) return "Enter a smaller number."
        if ((min !== undefined && value < min) || (max !== undefined && value > max)) {
          if (min !== undefined && max !== undefined) {
            return `Enter ${noun} from ${words.number(min)} to ${words.number(max)}.`
          }
          return min !== undefined ? `Enter ${words.number(min)} or more.` : `Enter ${words.number(max ?? 0)} or less.`
        }
        if (decimals !== undefined && !hasDecimalPlaces(value, decimals)) {
          return decimals === 0 ? "Enter a whole number." : `Use up to ${words.count(decimals, "decimal place")}.`
        }
        return null
      })
    }

    case "rating": {
      const { scale } = question.validation
      return checked(z.number("Choose a rating."), (value) =>
        Number.isInteger(value) && value >= 1 && value <= scale ? null : `Choose a rating from 1 to ${scale}.`,
      )
    }

    case "date": {
      const { min, max } = question.validation
      const earliest = min === "today" ? context.today : min
      const latest = max === "today" ? context.today : max
      return checked(z.string("Choose a date."), (day) => {
        if (!isCalendarDate(day)) return "Enter a date like 2026-12-31."
        if ((earliest && day < earliest) || (latest && day > latest)) {
          if (min && max) return `Choose a date from ${words.day(min)} to ${words.day(max)}.`
          if (min) return min === "today" ? "Choose today or a later date." : `Choose ${words.day(min)} or later.`
          return max === "today" ? "Choose today or an earlier date." : `Choose ${words.day(max ?? "")} or earlier.`
        }
        return null
      })
    }

    case "time": {
      const { min, max } = question.validation
      return checked(z.string("Choose a time."), (time) => {
        if (!TIME_PATTERN.test(time)) return "Enter a time like 09:30."
        if (!timeInRange(time, min, max)) {
          if (min && max) return `Choose a time from ${min} to ${max}.`
          return min ? `Choose ${min} or later.` : `Choose ${max} or earlier.`
        }
        return null
      })
    }

    case "single_choice":
    case "dropdown": {
      const values = new Set(question.options.map((option) => option.value))
      return checked(z.string("Choose an option."), (value) =>
        values.has(value) ? null : "Choose one of the options.",
      )
    }

    case "multiple_choice": {
      const order = new Map(question.options.map((option, index) => [option.value, index]))
      const { min_selections: min, max_selections: max } = question.validation
      const choices = checked(z.array(z.string(), "Choose from the options."), (chosen) => {
        if (chosen.some((value) => !order.has(value))) return "Choose from the options."
        if (new Set(chosen).size !== chosen.length) return "Choose each option only once."
        if (min !== undefined && min === max && chosen.length !== min)
          return `Choose exactly ${words.count(min, "option")}.`
        if (min !== undefined && chosen.length < min) return `Choose at least ${words.count(min, "option")}.`
        if (max !== undefined && chosen.length > max) return `Choose up to ${words.count(max, "option")}.`
        return null
      })
      // Stored in the form's order, whatever order they were ticked in.
      return choices.transform((chosen) => [...chosen].sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0)))
    }

    case "yes_no":
      return z.boolean("Choose yes or no.")

    case "file_upload": {
      const { max_files: max } = question.validation
      return checked(z.array(z.uuid("Upload the file again."), "Upload a file."), (ids) => {
        if (ids.length > max) return max === 1 ? "Upload only 1 file." : `Upload up to ${words.count(max, "file")}.`
        if (new Set(ids).size !== ids.length) return "Attach each file only once."
        return null
      })
    }

    case "section":
    case "info":
      return null
  }
}

const answersObject = z.custom<Record<string, unknown>>(
  (value) => typeof value === "object" && value !== null && !Array.isArray(value),
  "Send the answers as an object keyed by question.",
)

/**
 * Checks a whole set of answers against a form. Unknown questions are refused,
 * required questions must have an answer, and empty answers to optional
 * questions are left out. The result holds only clean, canonical values.
 */
export function buildAnswerSchema(definition: FormDefinition, context: AnswerContext): z.ZodType<Answers> {
  const questions = definition.questions.flatMap((question) => {
    const schema = answerSchemaFor(question, context)
    return schema ? [{ question, schema }] : []
  })
  const known = new Set(questions.map(({ question }) => question.key))

  return answersObject.transform((input, ctx) => {
    const answers: Answers = {}
    for (const key of Object.keys(input)) {
      if (!known.has(key)) ctx.addIssue({ code: "custom", path: [key], message: "This question isn't in the form." })
    }
    for (const { question, schema } of questions) {
      // Own properties only: a question keyed "constructor" must not read Object.prototype.
      const value = Object.hasOwn(input, question.key) ? input[question.key] : undefined
      if (isEmptyAnswer(value)) {
        if (question.is_required) {
          ctx.addIssue({ code: "custom", path: [question.key], message: "Answer this question." })
        }
        continue
      }
      const result = schema.safeParse(value)
      if (result.success) {
        answers[question.key] = result.data
      } else {
        for (const issue of result.error.issues) {
          ctx.addIssue({ code: "custom", path: [question.key, ...issue.path], message: issue.message })
        }
      }
    }
    return answers
  })
}
