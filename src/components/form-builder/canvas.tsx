"use client"

import { ArrowDown, ArrowUp, CircleAlert, ListPlus, Plus, SlidersHorizontal, Trash2, TriangleAlert } from "lucide-react"
import { memo, useCallback, useEffect, useId, useRef } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import type { BuilderAction } from "@/lib/forms/builder"
import type { FormDefinition, Question } from "@/lib/forms/definition"
import { QUESTION_TYPE_INFO, type QuestionType } from "@/lib/forms/question-types"
import { cn } from "@/lib/utils"

import { AddQuestionMenu } from "./palette"
import { QUESTION_ICONS } from "./question-icons"
import { QuestionPreview } from "./question-preview"

type Dispatch = (action: BuilderAction) => void

export interface IssueCount {
  errors: number
  warnings: number
}

/** Where focus goes once the list has changed. */
type FocusRequest =
  | { kind: "card"; id: string }
  /** After a removal: the card now at `index`, else the one before, else the add button. */
  | { kind: "index"; index: number }
  | { kind: "move"; id: string; offset: -1 | 1 }

/** "Question 2", "Section" or "Information": how a card and its controls are named. */
export function blockName(question: Question, number: number | null): string {
  if (question.type === "section") return "Section"
  if (question.type === "info") return "Information"
  return number === null ? "Question" : `Question ${number}`
}

function shortTitle(title: string, max = 60): string {
  const text = title.trim()
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text
}

// ---------------------------------------------------------------------------
// One question
// ---------------------------------------------------------------------------

interface CardProps {
  question: Question
  index: number
  number: number | null
  selected: boolean
  /** Counts rather than an object, so a card re-renders only when its own count changes. */
  errors: number
  warnings: number
  isFirst: boolean
  isLast: boolean
  onOpen: (id: string) => void
  onEdit: (id: string) => void
  onMove: (id: string, offset: -1 | 1) => void
  onRemove: (question: Question, index: number, name: string) => void
}

const QuestionCard = memo(function QuestionCard({
  question,
  index,
  number,
  selected,
  errors,
  warnings,
  isFirst,
  isLast,
  onOpen,
  onEdit,
  onMove,
  onRemove,
}: CardProps) {
  const info = QUESTION_TYPE_INFO[question.type]
  const Icon = QUESTION_ICONS[question.type]
  const name = blockName(question, number)
  const title = question.title.trim()
  const layout = !info.answerable
  const summary = [
    `${name}: ${title || "no title yet"}`,
    `${info.label}${question.is_required ? ", required" : ""}`,
    errors > 0 ? "Can't be saved until it's fixed" : warnings > 0 ? "Not ready to publish" : null,
  ]
    .filter(Boolean)
    .join(". ")
  // The controls are in the tab order only on the selected card, so tabbing through the list stays short.
  const tabIndex = selected ? undefined : -1

  return (
    <li data-card={question.id} className="scroll-mt-40">
      <div
        className={cn(
          "group/card relative rounded-lg bg-card shadow-xs ring-1 transition-[box-shadow,background-color]",
          question.type === "info" && "bg-muted/45",
          selected ? "ring-2 ring-primary" : "ring-border hover:ring-border-strong",
        )}
      >
        {question.type === "section" ? (
          <span aria-hidden className="absolute inset-y-3 left-0 w-1 rounded-r-full bg-primary/70" />
        ) : null}
        <button
          type="button"
          data-card-select
          className="absolute inset-0 rounded-lg"
          aria-label={summary}
          aria-current={selected ? "true" : undefined}
          onClick={() => onOpen(question.id)}
        />

        <div aria-hidden className="pointer-events-none relative flex gap-3 px-4 pt-3.5">
          <span
            className={cn(
              "w-7 shrink-0 pt-px text-xs font-semibold text-muted-foreground tabular-nums",
              selected && "text-primary",
            )}
          >
            {number === null ? <Icon className="mt-0.5 size-4" /> : `Q${number}`}
          </span>
          <div className="min-w-0 flex-1">
            <p
              className={cn(
                "text-[0.9375rem] leading-5 font-medium break-words",
                question.type === "section" && "text-base leading-6 font-semibold",
                !title && "font-normal text-muted-foreground italic",
              )}
            >
              {title || "No title yet"}
              {question.is_required ? <span className="ml-0.5 text-destructive">*</span> : null}
            </p>
            {question.description ? (
              <p
                className={cn(
                  "mt-1 text-[0.8125rem] leading-5 whitespace-pre-line text-text-secondary",
                  question.type === "info" ? "line-clamp-4" : "line-clamp-2",
                )}
              >
                {question.description}
              </p>
            ) : null}
            {layout ? null : (
              <div className="mt-3 max-w-md">
                <QuestionPreview question={question} />
              </div>
            )}
          </div>
        </div>

        <div className="pointer-events-none relative mt-2 flex min-h-10 items-center gap-2 pr-2 pb-1.5 pl-14">
          <div
            aria-hidden
            className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground"
          >
            <span className="inline-flex items-center gap-1">
              <Icon className="size-3.5" />
              {info.label}
            </span>
            {question.is_required ? <span>Required</span> : null}
            {errors > 0 ? (
              <span className="inline-flex items-center gap-1 font-medium text-destructive">
                <CircleAlert className="size-3.5" />
                Can&apos;t be saved
              </span>
            ) : warnings > 0 ? (
              <span className="inline-flex items-center gap-1 font-medium text-warning">
                <TriangleAlert className="size-3.5" />
                Not ready to publish
              </span>
            ) : null}
          </div>
          <div
            role="group"
            aria-label={`${name} actions`}
            className={cn(
              "pointer-events-auto flex shrink-0 items-center gap-0.5 transition-opacity",
              selected
                ? "opacity-100"
                : "opacity-0 group-focus-within/card:opacity-100 group-hover/card:opacity-100 [@media(hover:none)]:opacity-100",
            )}
          >
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              data-action="edit"
              tabIndex={tabIndex}
              aria-label={`Edit ${name.toLowerCase()}`}
              onClick={() => onEdit(question.id)}
            >
              <SlidersHorizontal aria-hidden />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              data-action="up"
              tabIndex={tabIndex}
              disabled={isFirst}
              aria-label={`Move ${name.toLowerCase()} up`}
              onClick={() => onMove(question.id, -1)}
            >
              <ArrowUp aria-hidden />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              data-action="down"
              tabIndex={tabIndex}
              disabled={isLast}
              aria-label={`Move ${name.toLowerCase()} down`}
              onClick={() => onMove(question.id, 1)}
            >
              <ArrowDown aria-hidden />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              data-action="delete"
              tabIndex={tabIndex}
              className="hover:bg-danger-bg hover:text-danger"
              aria-label={`Delete ${name.toLowerCase()}`}
              onClick={() => onRemove(question, index, title ? `“${shortTitle(title)}”` : name.toLowerCase())}
            >
              <Trash2 aria-hidden />
            </Button>
          </div>
        </div>
      </div>
    </li>
  )
})

// ---------------------------------------------------------------------------
// The form's own card
// ---------------------------------------------------------------------------

function FormCard({
  definition,
  selected,
  issues,
  onOpen,
}: {
  definition: FormDefinition
  selected: boolean
  issues: IssueCount
  onOpen: () => void
}) {
  const title = definition.title.trim()
  return (
    <div
      className={cn(
        "group/card relative overflow-hidden rounded-lg bg-card shadow-xs ring-1 transition-[box-shadow]",
        selected ? "ring-2 ring-primary" : "ring-border hover:ring-border-strong",
      )}
    >
      <span aria-hidden className="absolute inset-x-0 top-0 h-1 bg-primary" />
      <button
        type="button"
        data-form-card
        className="absolute inset-0 rounded-lg"
        aria-label={`Form settings: ${title || "no title yet"}`}
        aria-current={selected ? "true" : undefined}
        onClick={onOpen}
      />
      <div aria-hidden className="pointer-events-none relative px-5 pt-5 pb-4">
        <p className={cn("text-lg leading-6 font-semibold break-words", !title && "text-muted-foreground italic")}>
          {title || "Untitled form"}
        </p>
        {definition.description ? (
          <p className="mt-1.5 line-clamp-3 text-sm leading-5 whitespace-pre-line text-text-secondary">
            {definition.description}
          </p>
        ) : (
          <p className="mt-1.5 text-sm text-muted-foreground">No description</p>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span>Title, description and the message after submitting</span>
          {issues.errors > 0 ? (
            <span className="inline-flex items-center gap-1 font-medium text-destructive">
              <CircleAlert className="size-3.5" />
              Can&apos;t be saved
            </span>
          ) : issues.warnings > 0 ? (
            <span className="inline-flex items-center gap-1 font-medium text-warning">
              <TriangleAlert className="size-3.5" />
              Not ready to publish
            </span>
          ) : null}
        </div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// The canvas
// ---------------------------------------------------------------------------

/**
 * The form as a list of cards, in order. A card selects its question; its
 * controls edit, move or delete it. Deleting can be undone from the message
 * that follows, and focus always lands somewhere sensible after a change.
 */
export function Canvas({
  definition,
  selectedId,
  numbers,
  issues,
  formIssues,
  full,
  dispatch,
  onOpen,
  onEdit,
  onAdd,
}: {
  definition: FormDefinition
  selectedId: string | null
  /** Each question's number among those people answer, in list order; null for sections and information. */
  numbers: readonly (number | null)[]
  issues: ReadonlyMap<string, IssueCount>
  formIssues: IssueCount
  full: boolean
  dispatch: Dispatch
  /** Selects a question (or the form, with null) and shows its settings. */
  onOpen: (id: string | null) => void
  /** Selects a question and moves focus to its settings. */
  onEdit: (id: string) => void
  onAdd: (type: QuestionType, atEnd: boolean) => void
}) {
  const headingId = useId()
  const listRef = useRef<HTMLOListElement>(null)
  const addButton = useRef<HTMLButtonElement>(null)
  const announcer = useRef<HTMLParagraphElement>(null)
  const pendingFocus = useRef<FocusRequest | null>(null)
  const { questions } = definition

  useEffect(() => {
    const request = pendingFocus.current
    if (!request) return
    pendingFocus.current = null
    const cards = [...(listRef.current?.querySelectorAll<HTMLElement>("[data-card]") ?? [])]
    const cardFor = (id: string) => cards.find((card) => card.dataset.card === id)
    const select = (card: HTMLElement | undefined) => card?.querySelector<HTMLElement>("[data-card-select]")

    if (request.kind === "card") {
      // From a toast's Undo button: leave the toast first, or it hands focus back to where it came from.
      const current = document.activeElement
      if (current instanceof HTMLElement && current.closest("[data-sonner-toaster]")) current.blur()
      const card = cardFor(request.id)
      select(card)?.focus()
      card?.scrollIntoView({ block: "nearest" })
    } else if (request.kind === "index") {
      const target = select(cards[Math.min(request.index, cards.length - 1)])
      if (target) target.focus()
      else addButton.current?.focus()
    } else {
      const card = cardFor(request.id)
      if (!card) return
      card.scrollIntoView({ block: "nearest" })
      if (announcer.current) {
        announcer.current.textContent = `Moved to position ${cards.indexOf(card) + 1} of ${cards.length}.`
      }
      // At either end the button pressed is now disabled: carry on from the other one.
      const pressed = card.querySelector<HTMLButtonElement>(`[data-action="${request.offset < 0 ? "up" : "down"}"]`)
      if (pressed?.disabled) {
        card.querySelector<HTMLButtonElement>(`[data-action="${request.offset < 0 ? "down" : "up"}"]`)?.focus()
      }
    }
  })

  const move = useCallback(
    (id: string, offset: -1 | 1) => {
      pendingFocus.current = { kind: "move", id, offset }
      dispatch({ type: "question/move", id, offset })
    },
    [dispatch],
  )

  const remove = useCallback(
    (question: Question, index: number, name: string) => {
      pendingFocus.current = { kind: "index", index }
      dispatch({ type: "question/remove", id: question.id })
      toast(`Deleted ${name}`, {
        action: {
          label: "Undo",
          onClick: () => {
            pendingFocus.current = { kind: "card", id: question.id }
            dispatch({ type: "question/insert", question, index })
          },
        },
      })
    },
    [dispatch],
  )

  return (
    <section aria-labelledby={headingId} className="flex min-w-0 flex-col gap-3">
      <h2 id={headingId} className="sr-only">
        Questions
      </h2>
      <FormCard
        definition={definition}
        selected={selectedId === null}
        issues={formIssues}
        onOpen={() => onOpen(null)}
      />

      {questions.length === 0 ? (
        <div className="flex flex-col items-center rounded-lg border border-dashed border-border-strong px-6 py-12 text-center">
          <span className="flex size-11 items-center justify-center rounded-xl bg-card text-primary shadow-xs ring-1 ring-border">
            <ListPlus className="size-5" aria-hidden />
          </span>
          <p className="mt-3 text-sm font-semibold">No questions yet</p>
          <p className="mt-1 max-w-xs text-[0.8125rem] leading-5 text-text-secondary">
            <span className="hidden @5xl:inline">
              Choose a type from the list on the left, or use the button below.
            </span>
            <span className="@5xl:hidden">Use the button below to add the first one.</span> You can change its type
            later.
          </p>
        </div>
      ) : (
        <ol ref={listRef} className="flex flex-col gap-3" aria-label="Questions in order">
          {questions.map((question, index) => (
            <QuestionCard
              key={question.id}
              question={question}
              index={index}
              number={numbers[index] ?? null}
              selected={question.id === selectedId}
              errors={issues.get(question.id)?.errors ?? 0}
              warnings={issues.get(question.id)?.warnings ?? 0}
              isFirst={index === 0}
              isLast={index === questions.length - 1}
              onOpen={onOpen}
              onEdit={onEdit}
              onMove={move}
              onRemove={remove}
            />
          ))}
        </ol>
      )}

      <AddQuestionMenu onAdd={(type) => onAdd(type, true)} full={full}>
        <Button
          ref={addButton}
          type="button"
          variant="outline"
          className="h-11 w-full border-dashed bg-transparent text-text-secondary shadow-none hover:bg-card hover:text-foreground"
        >
          <Plus data-icon="inline-start" aria-hidden />
          Add question
        </Button>
      </AddQuestionMenu>
      <p ref={announcer} className="sr-only" aria-live="polite" />
    </section>
  )
}
