import type { z } from "zod"

import type { DefinitionProblem } from "./definition"

/**
 * What the form builder's server actions return, and how a failed database
 * call becomes a message for the administrator. The database functions
 * (migration 09) refuse with SQLSTATE P0001, a message written for people and
 * a code in HINT; anything else is described here without database detail.
 */

export type FormErrorCode =
  /** No database: the app is running in preview mode. */
  | "preview"
  | "signed_out"
  | "forbidden"
  | "invalid"
  | "not_found"
  /** Someone saved a newer revision, in another tab or on another device. */
  | "stale_revision"
  | "not_a_draft"
  | "form_archived"
  | "cannot_publish"
  | "invalid_status_change"
  | "slug_taken"
  /** Anything else, including a network failure: worth trying again. */
  | "failed"

export interface FormError {
  code: FormErrorCode
  message: string
  /** Messages for single inputs, by name, such as `slug`. */
  fieldErrors?: Record<string, string>
  /** Problems with the form's content, each tied to its question where it has one. */
  problems?: DefinitionProblem[]
}

export type FormResult<T> = { ok: true; data: T } | { ok: false; error: FormError }

/** The parts of a PostgrestError this reads. */
export interface DatabaseError {
  code?: string | null
  message?: string | null
  hint?: string | null
}

/** The HINT codes of migration 09's refusals. */
const REFUSALS: Readonly<Record<string, FormErrorCode>> = {
  invalid_definition: "invalid",
  not_found: "not_found",
  stale_revision: "stale_revision",
  not_a_draft: "not_a_draft",
  form_archived: "form_archived",
  cannot_publish: "cannot_publish",
  invalid_status_change: "invalid_status_change",
}

export const SLUG_TAKEN_MESSAGE = "Another form already uses this link name."

/**
 * A failed database call as a FormError. `fallback` is the message for
 * failures that aren't the administrator's to fix, such as a lost connection.
 */
export function formErrorFromDatabase(error: DatabaseError, fallback: string): FormError {
  const code = error.code ?? ""
  const message = error.message ?? ""

  if (code === "P0001" && error.hint && Object.hasOwn(REFUSALS, error.hint) && message) {
    return { code: REFUSALS[error.hint], message }
  }
  if (code === "23505" && message.includes('"forms_slug_key"')) {
    return { code: "slug_taken", message: SLUG_TAKEN_MESSAGE, fieldErrors: { slug: SLUG_TAKEN_MESSAGE } }
  }
  if (code === "23514" && message.includes('"forms_slug_format"')) {
    const slug = "Use 3 to 80 lower-case letters and digits, with single hyphens between words."
    return { code: "invalid", message: "Check the link name.", fieldErrors: { slug } }
  }
  if (code === "42501") {
    return {
      code: "forbidden",
      message: "Your account can't change forms any more. Sign in again, or ask the owner for access.",
    }
  }
  if (code === "PGRST202") {
    return {
      code: "failed",
      message: "The database needs updating for this version of FormFlow. Apply the latest migrations, then try again.",
    }
  }
  if (code.startsWith("22") || code.startsWith("23")) {
    return { code: "invalid", message: "One of the values isn't allowed. Check the form and try again." }
  }
  return { code: "failed", message: fallback }
}

/** Zod's issues with a definition, as problems tied to the questions they concern. */
export function problemsFromIssues(issues: readonly z.core.$ZodIssue[], definition: unknown): DefinitionProblem[] {
  const list = typeof definition === "object" && definition !== null ? Reflect.get(definition, "questions") : null
  const questions: unknown[] = Array.isArray(list) ? list : []
  return issues.map((issue) => {
    const path = issue.path.map((part) => (typeof part === "symbol" ? String(part) : part))
    const [first, index, ...rest] = path
    if (first === "questions" && typeof index === "number") {
      const question = questions[index] as { id?: unknown } | null | undefined
      const id = typeof question?.id === "string" ? question.id : null
      return { questionId: id, path: id ? rest : path, message: issue.message }
    }
    return { questionId: null, path, message: issue.message }
  })
}

/** One message for a list of problems: the problem itself when there's one. */
export function summarizeProblems(problems: readonly DefinitionProblem[], several: string): string {
  return problems.length === 1 ? problems[0].message : several
}
