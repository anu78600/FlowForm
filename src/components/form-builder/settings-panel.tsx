"use client"

import { ChevronRight, Settings2, type LucideIcon } from "lucide-react"
import { useState, type ReactNode } from "react"
import { toast } from "sonner"

import { Notice } from "@/components/feedback/notice"
import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOptGroup, NativeSelectOption } from "@/components/ui/native-select"
import { Textarea } from "@/components/ui/textarea"
import type { BuilderAction, DraftCheck, QuestionPatch } from "@/lib/forms/builder"
import {
  FORM_TITLE_MAX,
  isChoiceQuestion,
  type DefinitionProblem,
  type FormDefinition,
  type Question,
} from "@/lib/forms/definition"
import { QUESTION_GROUPS, QUESTION_TYPE_INFO, type AnswerKind, type QuestionType } from "@/lib/forms/question-types"
import { cn } from "@/lib/utils"

import { QUESTION_ICONS } from "./question-icons"
import { describedBy, SwitchSetting } from "./settings/fields"
import { TypeSettings, type IssueAt, type IssuePath } from "./settings/type-settings"

type Dispatch = (action: BuilderAction) => void

/**
 * Whether a problem at `problem` belongs to the field at `field`: the same
 * place, or an item of a list there (a file kind in "accept"). A problem with
 * one option isn't the option list's.
 */
function belongsTo(problem: DefinitionProblem["path"], field: IssuePath): boolean {
  if (problem.length < field.length || !field.every((part, index) => problem[index] === part)) return false
  return problem.slice(field.length).every((part) => typeof part === "number")
}

function issueFinder(errors: readonly DefinitionProblem[], warnings: readonly DefinitionProblem[]): IssueAt {
  return (path) => ({
    error: errors.find((problem) => belongsTo(problem.path, path))?.message,
    warning: warnings.find((problem) => belongsTo(problem.path, path))?.message,
  })
}

/** The fields the panel shows a problem under. Anything else is listed at the top so it's never hidden. */
const SHOWN_IN_PLACE = new Set(["title", "description", "placeholder", "key", "options", "validation", "settings"])

/** What a question's two text fields are called, by kind of block. */
function wording(type: QuestionType) {
  if (type === "section") {
    return {
      heading: "Section",
      title: "Section title",
      description: "Description",
      descriptionHint: "Shown under the section title.",
    }
  }
  if (type === "info") {
    return {
      heading: "Information",
      title: "Heading",
      description: "Text",
      descriptionHint: "What people read here. Line breaks are kept.",
    }
  }
  return {
    heading: "Question",
    title: "Question",
    description: "Help text",
    descriptionHint: "Shown under the question in smaller text, for an example or an explanation.",
  }
}

function ProblemList({ problems }: { problems: readonly DefinitionProblem[] }) {
  if (problems.length === 1) return <p>{problems[0].message}</p>
  return (
    <ul className="ml-4 list-disc space-y-0.5">
      {problems.map((problem, index) => (
        <li key={index}>{problem.message}</li>
      ))}
    </ul>
  )
}

function PanelHeader({
  icon: Icon,
  headingId,
  title,
  description,
  action,
  inset,
}: {
  icon: LucideIcon
  headingId: string
  title: string
  description?: string
  action?: ReactNode
  /** Leaves room on the right for a sheet's close button. */
  inset?: boolean
}) {
  return (
    <div className={cn("flex items-start gap-3", inset && "pr-9")}>
      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary-soft-foreground">
        <Icon className="size-4.5" aria-hidden />
      </span>
      <div className={cn("min-w-0 flex-1", !description && "self-center")}>
        <h2 id={headingId} className="text-[0.9375rem] leading-5 font-semibold">
          {title}
        </h2>
        {description ? <p className="mt-0.5 text-xs leading-4 text-muted-foreground">{description}</p> : null}
      </div>
      {action}
    </div>
  )
}

// ---------------------------------------------------------------------------
// The form's own settings
// ---------------------------------------------------------------------------

function FormSettings({
  definition,
  check,
  dispatch,
  idPrefix,
  headerInset,
}: {
  definition: FormDefinition
  check: DraftCheck
  dispatch: Dispatch
  idPrefix: string
  headerInset?: boolean
}) {
  const errors = check.errors.filter((problem) => problem.questionId === null)
  const warnings = check.warnings.filter((problem) => problem.questionId === null)
  const issueAt = issueFinder(errors, warnings)
  const elsewhere = errors.filter(
    (problem) => !["title", "description", "confirmation_message"].includes(String(problem.path[0])),
  )
  const fields = [
    {
      name: "description",
      label: "Description",
      hint: "Shown under the title. Say what the form is for and how long it takes.",
      max: 5000,
      value: definition.description,
    },
    {
      name: "confirmation_message",
      label: "After submitting",
      hint: "Shown once someone sends their answers. Leave it empty for a short thank-you.",
      max: 2000,
      value: definition.confirmation_message,
    },
  ] as const
  const titleError = issueAt(["title"]).error
  const titleId = `${idPrefix}-form-title`

  return (
    <div className="flex flex-col gap-5">
      <PanelHeader
        icon={Settings2}
        headingId={`${idPrefix}-heading`}
        title="Form settings"
        description="The title and the text around the questions."
        inset={headerInset}
      />
      {elsewhere.length > 0 ? (
        // "Show problem" focuses this when the problem isn't in a field.
        <div
          data-problem
          tabIndex={-1}
          className="rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Notice tone="danger" title="Can't be saved yet">
            <ProblemList problems={elsewhere} />
          </Notice>
        </div>
      ) : null}
      {warnings.length > 0 ? (
        <Notice tone="warning" title="Before publishing">
          <ProblemList problems={warnings} />
        </Notice>
      ) : null}
      <Field data-invalid={titleError ? true : undefined}>
        <FieldLabel htmlFor={titleId}>Title</FieldLabel>
        <Input
          id={titleId}
          value={definition.title}
          maxLength={FORM_TITLE_MAX}
          aria-invalid={titleError ? true : undefined}
          aria-describedby={describedBy(titleId, true, Boolean(titleError))}
          onChange={(event) => dispatch({ type: "form/update", patch: { title: event.target.value } })}
        />
        <FieldDescription id={`${titleId}-hint`}>People see it at the top of the form.</FieldDescription>
        {titleError ? <FieldError id={`${titleId}-error`}>{titleError}</FieldError> : null}
      </Field>
      {fields.map((field) => {
        const id = `${idPrefix}-form-${field.name}`
        const error = issueAt([field.name]).error
        return (
          <Field key={field.name} data-invalid={error ? true : undefined}>
            <FieldLabel htmlFor={id}>
              {field.label} <span className="font-normal text-muted-foreground">(optional)</span>
            </FieldLabel>
            <Textarea
              id={id}
              value={field.value ?? ""}
              maxLength={field.max}
              // Grows with its text up to a point, then scrolls: a long text shouldn't stretch the panel.
              className="max-h-80 min-h-20"
              aria-invalid={error ? true : undefined}
              aria-describedby={describedBy(id, true, Boolean(error))}
              onChange={(event) =>
                dispatch({
                  type: "form/update",
                  patch: { [field.name]: event.target.value === "" ? null : event.target.value },
                })
              }
            />
            <FieldDescription id={`${id}-hint`}>{field.hint}</FieldDescription>
            {error ? <FieldError id={`${id}-error`}>{error}</FieldError> : null}
          </Field>
        )
      })}
    </div>
  )
}

// ---------------------------------------------------------------------------
// One question's settings
// ---------------------------------------------------------------------------

function QuestionSettings({
  question,
  number,
  earlierKinds,
  check,
  dispatch,
  idPrefix,
  headerInset,
}: {
  question: Question
  number: number | null
  earlierKinds: ReadonlyMap<string, AnswerKind>
  check: DraftCheck
  dispatch: Dispatch
  idPrefix: string
  headerInset?: boolean
}) {
  const [advancedOpen, setAdvancedOpen] = useState(false)
  const info = QUESTION_TYPE_INFO[question.type]
  const words = wording(question.type)
  const errors = check.errors.filter((problem) => problem.questionId === question.id)
  const warnings = check.warnings.filter((problem) => problem.questionId === question.id)
  const issueAt = issueFinder(errors, warnings)
  const elsewhere = errors.filter((problem) => !SHOWN_IN_PLACE.has(String(problem.path[0])))
  const published = earlierKinds.has(question.key)
  const update = (patch: QuestionPatch) => dispatch({ type: "question/update", id: question.id, patch })

  const ids = {
    type: `${idPrefix}-type`,
    title: `${idPrefix}-title`,
    description: `${idPrefix}-description`,
    placeholder: `${idPrefix}-placeholder`,
    required: `${idPrefix}-required`,
    key: `${idPrefix}-key`,
  }
  const titleError = issueAt(["title"]).error
  const descriptionError = issueAt(["description"]).error
  const placeholderError = issueAt(["placeholder"]).error
  const keyIssue = issueAt(["key"])
  const keyMessage = keyIssue.error ?? keyIssue.warning

  function changeType(type: QuestionType) {
    const before = question
    const to = QUESTION_TYPE_INFO[type]
    dispatch({ type: "question/change-type", id: question.id, questionType: type })
    const earlier = earlierKinds.get(question.key)
    if (earlier && earlier !== "none" && to.answerKind !== "none" && earlier !== to.answerKind) {
      toast.info("The question has a new key", {
        description:
          "Its answers will be a different kind from those to earlier versions, so the two are kept apart in exports and analytics.",
      })
    }
    if (isChoiceQuestion(before) && !to.hasOptions && before.options.length > 0) {
      const count = before.options.length
      toast(`${count === 1 ? "Its option was" : `Its ${count} options were`} removed`, {
        description: `${to.label} questions don't have options.`,
        action: { label: "Undo", onClick: () => dispatch({ type: "question/replace", question: before }) },
      })
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <PanelHeader
        icon={QUESTION_ICONS[question.type]}
        headingId={`${idPrefix}-heading`}
        title={number === null ? words.heading : `${words.heading} ${number}`}
        inset={headerInset}
        action={
          <Button
            type="button"
            variant="ghost"
            size="xs"
            className="-mr-1 shrink-0 self-center"
            onClick={() => dispatch({ type: "select", id: null })}
          >
            Form settings
          </Button>
        }
      />

      {elsewhere.length > 0 ? (
        // "Show problem" focuses this when the problem isn't in a field.
        <div
          data-problem
          tabIndex={-1}
          className="rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Notice tone="danger" title="Can't be saved yet">
            <ProblemList problems={elsewhere} />
          </Notice>
        </div>
      ) : null}
      {warnings.length > 0 ? (
        <Notice tone="warning" title="Before publishing">
          <ProblemList problems={warnings} />
        </Notice>
      ) : null}

      <Field>
        <FieldLabel htmlFor={ids.type}>Type</FieldLabel>
        <NativeSelect
          id={ids.type}
          className="w-full"
          value={question.type}
          aria-describedby={`${ids.type}-hint`}
          onChange={(event) => changeType(event.target.value as QuestionType)}
        >
          {QUESTION_GROUPS.map((group) => (
            <NativeSelectOptGroup key={group.group} label={group.label}>
              {group.types.map((type) => (
                <NativeSelectOption key={type} value={type}>
                  {QUESTION_TYPE_INFO[type].label}
                </NativeSelectOption>
              ))}
            </NativeSelectOptGroup>
          ))}
        </NativeSelect>
        <FieldDescription id={`${ids.type}-hint`}>{info.hint}.</FieldDescription>
      </Field>

      <Field data-invalid={titleError ? true : undefined}>
        <FieldLabel htmlFor={ids.title}>{words.title}</FieldLabel>
        <Textarea
          id={ids.title}
          value={question.title}
          maxLength={500}
          rows={1}
          className="min-h-9 resize-none"
          aria-invalid={titleError ? true : undefined}
          aria-describedby={describedBy(ids.title, false, Boolean(titleError))}
          onChange={(event) => update({ title: event.target.value.replace(/\r?\n/g, " ") })}
          onKeyDown={(event) => {
            // A title is one line: Enter moves on to the next field instead.
            if (event.key === "Enter" && !event.nativeEvent.isComposing) {
              event.preventDefault()
              document.getElementById(ids.description)?.focus()
            }
          }}
        />
        {titleError ? <FieldError id={`${ids.title}-error`}>{titleError}</FieldError> : null}
      </Field>

      <Field data-invalid={descriptionError ? true : undefined}>
        <FieldLabel htmlFor={ids.description}>
          {words.description}{" "}
          {question.type === "info" ? null : <span className="font-normal text-muted-foreground">(optional)</span>}
        </FieldLabel>
        <Textarea
          id={ids.description}
          value={question.description ?? ""}
          maxLength={5000}
          className={question.type === "info" ? "max-h-80 min-h-28" : "max-h-80 min-h-16"}
          aria-invalid={descriptionError ? true : undefined}
          aria-describedby={describedBy(ids.description, true, Boolean(descriptionError))}
          onChange={(event) => update({ description: event.target.value === "" ? null : event.target.value })}
        />
        <FieldDescription id={`${ids.description}-hint`}>{words.descriptionHint}</FieldDescription>
        {descriptionError ? <FieldError id={`${ids.description}-error`}>{descriptionError}</FieldError> : null}
      </Field>

      {info.hasPlaceholder ? (
        <Field data-invalid={placeholderError ? true : undefined}>
          <FieldLabel htmlFor={ids.placeholder}>
            Placeholder <span className="font-normal text-muted-foreground">(optional)</span>
          </FieldLabel>
          <Input
            id={ids.placeholder}
            value={question.placeholder ?? ""}
            maxLength={200}
            aria-invalid={placeholderError ? true : undefined}
            aria-describedby={describedBy(ids.placeholder, true, Boolean(placeholderError))}
            onChange={(event) => update({ placeholder: event.target.value === "" ? null : event.target.value })}
          />
          <FieldDescription id={`${ids.placeholder}-hint`}>
            {question.type === "dropdown"
              ? "Shown before an option is chosen, such as “Choose a site”."
              : "A faint example in the empty box, such as “Block C”. It disappears as people type, so don't put instructions here."}
          </FieldDescription>
          {placeholderError ? <FieldError id={`${ids.placeholder}-error`}>{placeholderError}</FieldError> : null}
        </Field>
      ) : null}

      {info.answerable ? (
        <SwitchSetting
          id={ids.required}
          label="Required"
          hint="The form can't be sent without an answer."
          checked={question.is_required}
          onChange={(checked) => update({ is_required: checked })}
        />
      ) : null}

      <TypeSettings question={question} idPrefix={idPrefix} dispatch={dispatch} issueAt={issueAt} />

      <details
        className="group/advanced border-t border-border pt-4"
        open={advancedOpen || Boolean(keyMessage)}
        onToggle={(event) => setAdvancedOpen(event.currentTarget.open)}
      >
        <summary className="flex cursor-pointer list-none items-center gap-1.5 rounded-sm text-sm font-semibold outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
          <ChevronRight
            className="size-4 text-muted-foreground transition-transform group-open/advanced:rotate-90"
            aria-hidden
          />
          Advanced
        </summary>
        <div className="mt-4">
          <Field data-invalid={keyIssue.error ? true : undefined}>
            <FieldLabel htmlFor={ids.key}>Key</FieldLabel>
            <Input
              id={ids.key}
              value={question.key}
              maxLength={63}
              spellCheck={false}
              autoCapitalize="none"
              autoComplete="off"
              className="font-mono text-[0.8125rem]"
              aria-invalid={keyIssue.error ? true : undefined}
              aria-describedby={describedBy(ids.key, true, Boolean(keyMessage))}
              onChange={(event) => update({ key: event.target.value.toLowerCase().replace(/[\s-]+/g, "_") })}
            />
            <FieldDescription id={`${ids.key}-hint`}>
              {published
                ? "Answers to earlier versions are stored under this key. Changing it starts a new column in exports and analytics."
                : "This question's name in exports and analytics. It follows the question until you change it."}
            </FieldDescription>
            {keyMessage ? (
              <p
                id={`${ids.key}-error`}
                role={keyIssue.error ? "alert" : undefined}
                className={cn("text-sm", keyIssue.error ? "text-destructive" : "text-warning")}
              >
                {keyMessage}
              </p>
            ) : null}
          </Field>
        </div>
      </details>
    </div>
  )
}

// ---------------------------------------------------------------------------
// The panel
// ---------------------------------------------------------------------------

/**
 * The right-hand panel: the selected question's settings, or the form's own
 * when no question is selected. Problems that stop a save are shown in red
 * where they are; what only stops publishing is listed at the top in amber.
 */
export function SettingsPanel({
  definition,
  question,
  number,
  earlierKinds,
  check,
  dispatch,
  idPrefix,
  headerInset,
  className,
}: {
  definition: FormDefinition
  /** The selected question, or null for the form's settings. */
  question: Question | null
  /** The question's number among those people answer; null for a section or information. */
  number: number | null
  earlierKinds: ReadonlyMap<string, AnswerKind>
  check: DraftCheck
  dispatch: Dispatch
  /** Prefixes the ids of the panel's fields, so the builder can focus the title. */
  idPrefix: string
  /** In a sheet, the header leaves room for the close button. */
  headerInset?: boolean
  className?: string
}) {
  return (
    <section aria-labelledby={`${idPrefix}-heading`} className={className}>
      {question ? (
        <QuestionSettings
          // A different question starts with fresh local state, such as a half-typed number.
          key={question.id}
          question={question}
          number={number}
          earlierKinds={earlierKinds}
          check={check}
          dispatch={dispatch}
          idPrefix={idPrefix}
          headerInset={headerInset}
        />
      ) : (
        <FormSettings
          definition={definition}
          check={check}
          dispatch={dispatch}
          idPrefix={idPrefix}
          headerInset={headerInset}
        />
      )}
    </section>
  )
}
