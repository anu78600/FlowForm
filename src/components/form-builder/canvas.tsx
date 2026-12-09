"use client"

import { DragOverlay, useDroppable, type DraggableAttributes, type DraggableSyntheticListeners } from "@dnd-kit/core"
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable"
import { CSS as DndCSS } from "@dnd-kit/utilities"
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  Copy,
  FoldVertical,
  GripVertical,
  ListPlus,
  Plus,
  SlidersHorizontal,
  Trash2,
  TriangleAlert,
  UnfoldVertical,
} from "lucide-react"
import { memo, useCallback, useEffect, useId, useMemo, useRef, type KeyboardEvent } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { formParts, moveLimits, visibleQuestions, type BuilderAction } from "@/lib/forms/builder"
import { MAX_QUESTIONS, type FormDefinition, type Question } from "@/lib/forms/definition"
import { QUESTION_TYPE_INFO, type QuestionType } from "@/lib/forms/question-types"
import { cn } from "@/lib/utils"

import { DROP_CANVAS, DROP_END, useDragState, type DragData } from "./dnd"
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
  /** The selected card, such as a copy just made. */
  | { kind: "selected" }
  /** After a removal: the card now at `index` among those shown, else the one before, else the add button. */
  | { kind: "index"; index: number }
  /** After a move: stay with the card, from its toolbar button or the card itself. */
  | { kind: "move"; id: string; offset: -1 | 1; from: "toolbar" | "card" }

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

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`

/** "3 questions and 1 text block": what a folded section holds. */
function contentsOf(questions: readonly Question[]): string {
  const answerable = questions.filter((question) => QUESTION_TYPE_INFO[question.type].answerable).length
  const other = questions.length - answerable
  if (questions.length === 0) return "No questions yet"
  if (other === 0) return plural(answerable, "question")
  if (answerable === 0) return plural(other, "text block")
  return `${plural(answerable, "question")} and ${plural(other, "text block")}`
}

// ---------------------------------------------------------------------------
// One card
// ---------------------------------------------------------------------------

interface CardProps {
  question: Question
  /** Its place in the whole form, for putting it back after a removal. */
  index: number
  number: number | null
  selected: boolean
  /** Counts rather than an object, so a card re-renders only when its own count changes. Folded sections add their questions'. */
  errors: number
  warnings: number
  canMoveUp: boolean
  canMoveDown: boolean
  canCopy: boolean
  /** For sections: whether it's folded. Null for everything else. */
  folded: boolean | null
  /** For a folded section: what it holds, such as "3 questions: Name, Email, Phone". */
  hiddenText: string | null
  /** Shown in the drag overlay: looks the same, does nothing. */
  overlay?: boolean
  handleRef?: (element: HTMLElement | null) => void
  handleAttributes?: DraggableAttributes
  handleListeners?: DraggableSyntheticListeners
  onOpen: (id: string) => void
  onEdit: (id: string) => void
  onMove: (id: string, offset: -1 | 1) => void
  onCopy: (id: string) => void
  onRemove: (question: Question, index: number, name: string) => void
  onFold: (id: string, folded: boolean) => void
  onCardKeyDown: (
    event: KeyboardEvent<HTMLButtonElement>,
    card: { question: Question; index: number; name: string; canCopy: boolean },
  ) => void
}

const CardBody = memo(function CardBody({
  question,
  index,
  number,
  selected,
  errors,
  warnings,
  canMoveUp,
  canMoveDown,
  canCopy,
  folded,
  hiddenText,
  overlay = false,
  handleRef,
  handleAttributes,
  handleListeners,
  onOpen,
  onEdit,
  onMove,
  onCopy,
  onRemove,
  onFold,
  onCardKeyDown,
}: CardProps) {
  const info = QUESTION_TYPE_INFO[question.type]
  const Icon = QUESTION_ICONS[question.type]
  const name = blockName(question, number)
  const title = question.title.trim()
  // Questions have numbers; sections and information text are told apart by their titles.
  const lower = number === null && title ? `${name.toLowerCase()} “${shortTitle(title, 40)}”` : name.toLowerCase()
  const removedName = title ? `“${shortTitle(title)}”` : lower
  const section = question.type === "section"
  const summary = [
    `${name}: ${title || "no title yet"}`,
    `${info.label}${question.is_required ? ", required" : ""}`,
    folded && hiddenText ? `Folded: ${hiddenText}` : null,
    errors > 0 ? "Can't be saved until it's fixed" : warnings > 0 ? "Not ready to publish" : null,
  ]
    .filter(Boolean)
    .join(". ")
  // The controls are in the tab order only on the selected card, so tabbing through the list stays short.
  const tabIndex = selected && !overlay ? undefined : -1

  return (
    <div
      className={cn(
        "group/card relative rounded-lg bg-card shadow-xs ring-1 transition-[box-shadow,background-color]",
        question.type === "info" && "bg-muted/45",
        selected ? "ring-2 ring-primary" : "ring-border hover:ring-border-strong",
        overlay && "shadow-lg ring-2 ring-primary/60",
      )}
    >
      {section ? <span aria-hidden className="absolute inset-y-3 left-0 w-1 rounded-r-full bg-primary/70" /> : null}
      <button
        type="button"
        data-card-select
        className="absolute inset-0 rounded-lg"
        tabIndex={overlay ? -1 : undefined}
        aria-label={summary}
        aria-current={selected ? "true" : undefined}
        aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown Control+D Meta+D Delete"
        onClick={() => onOpen(question.id)}
        onKeyDown={(event) => onCardKeyDown(event, { question, index, name: removedName, canCopy })}
      />

      <div aria-hidden className="pointer-events-none relative flex gap-3 px-4 pt-3.5">
        <span
          className={cn(
            "w-7 shrink-0 pt-px text-xs font-semibold text-muted-foreground tabular-nums",
            selected && "text-primary",
          )}
        >
          {section ? null : number === null ? <Icon className="mt-0.5 size-4" /> : `Q${number}`}
        </span>
        <div className="min-w-0 flex-1">
          <p
            className={cn(
              "text-[0.9375rem] leading-5 font-medium break-words",
              section && "text-base leading-6 font-semibold",
              !title && "font-normal text-muted-foreground italic",
            )}
          >
            {title || "No title yet"}
            {question.is_required ? <span className="ml-0.5 text-destructive">*</span> : null}
          </p>
          {question.description && !folded ? (
            <p
              className={cn(
                "mt-1 text-[0.8125rem] leading-5 whitespace-pre-line text-text-secondary",
                question.type === "info" ? "line-clamp-4" : "line-clamp-2",
              )}
            >
              {question.description}
            </p>
          ) : null}
          {folded && hiddenText ? (
            <p className="mt-1 line-clamp-2 text-[0.8125rem] leading-5 text-text-secondary">{hiddenText}</p>
          ) : null}
          {info.answerable ? (
            <div className="mt-3 max-w-md">
              <QuestionPreview question={question} />
            </div>
          ) : null}
        </div>
      </div>

      {section ? (
        // Above the card's own button, like the toolbar.
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="absolute top-3 left-3 text-muted-foreground"
          tabIndex={overlay ? -1 : undefined}
          aria-expanded={!folded}
          aria-label={`${folded ? "Unfold" : "Fold"} section${title ? ` “${shortTitle(title)}”` : ""}`}
          title={folded ? "Show the questions in this section" : "Hide the questions in this section"}
          onClick={() => onFold(question.id, !folded)}
        >
          {folded ? <ChevronRight aria-hidden /> : <ChevronDown aria-hidden />}
        </Button>
      ) : null}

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
          aria-label={`${lower.charAt(0).toUpperCase()}${lower.slice(1)} actions`}
          className={cn(
            "pointer-events-auto flex shrink-0 items-center gap-0.5 transition-opacity",
            selected || overlay
              ? "opacity-100"
              : "opacity-0 group-focus-within/card:opacity-100 group-hover/card:opacity-100 [@media(hover:none)]:opacity-100",
          )}
        >
          <Button
            ref={handleRef}
            type="button"
            variant="ghost"
            size="icon-sm"
            data-action="drag"
            className="cursor-grab touch-none active:cursor-grabbing"
            {...handleAttributes}
            {...handleListeners}
            aria-pressed={undefined}
            tabIndex={tabIndex}
            aria-label={`Move ${lower}`}
            title="Drag to move, or press Space to move with the arrow keys"
          >
            <GripVertical aria-hidden />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            data-action="edit"
            tabIndex={tabIndex}
            aria-label={`Edit ${lower}`}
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
            disabled={!canMoveUp}
            aria-label={`Move ${lower} up`}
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
            disabled={!canMoveDown}
            aria-label={`Move ${lower} down`}
            onClick={() => onMove(question.id, 1)}
          >
            <ArrowDown aria-hidden />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            data-action="copy"
            tabIndex={tabIndex}
            disabled={!canCopy}
            aria-label={`Duplicate ${lower}${section ? " with its questions" : ""}`}
            aria-keyshortcuts="Control+D Meta+D"
            onClick={() => onCopy(question.id)}
          >
            <Copy aria-hidden />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            data-action="delete"
            tabIndex={tabIndex}
            className="hover:bg-danger-bg hover:text-danger"
            aria-label={`Delete ${lower}`}
            onClick={() => onRemove(question, index, removedName)}
          >
            <Trash2 aria-hidden />
          </Button>
        </div>
      </div>
    </div>
  )
})

/** A card in the sortable list. Only this wrapper re-renders as a drag goes on; the card itself is memoized. */
const SortableCard = memo(function SortableCard({
  disabled,
  insertLine,
  ...props
}: Omit<CardProps, "handleRef" | "handleAttributes" | "handleListeners" | "overlay"> & {
  /** Not draggable or a place to drop, such as a question above the sections while a section is dragged. */
  disabled: boolean
  /** A dragged type would be added just above this card. */
  insertLine: boolean
}) {
  const { question } = props
  const { setNodeRef, setActivatorNodeRef, attributes, listeners, transform, transition, isDragging } = useSortable({
    id: question.id,
    disabled,
    data: { item: { kind: "card", id: question.id, section: question.type === "section" } } satisfies DragData,
  })

  return (
    <li
      ref={setNodeRef}
      data-card={question.id}
      data-insert={insertLine || undefined}
      style={{ transform: DndCSS.Translate.toString(transform), transition }}
      className={cn(
        "relative scroll-mt-40 motion-reduce:transition-none!",
        isDragging && "opacity-40",
        // Where a dragged type would go: a line in the gap above.
        "data-insert:before:absolute data-insert:before:inset-x-1 data-insert:before:-top-[7px] data-insert:before:h-0.5 data-insert:before:rounded-full data-insert:before:bg-primary",
      )}
      onPointerDown={(event) => {
        // With a mouse, the whole card can be dragged; on a touch screen, only the handle, so the page still scrolls.
        if (event.pointerType !== "mouse" || (event.target as Element).closest("[data-action]")) return
        listeners?.onPointerDown?.(event)
      }}
    >
      <CardBody {...props} handleRef={setActivatorNodeRef} handleAttributes={attributes} handleListeners={listeners} />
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

/** The question type being dragged from the list on the left. */
function TypeChip({ type }: { type: QuestionType }) {
  const Icon = QUESTION_ICONS[type]
  return (
    <div className="flex h-9 w-56 items-center gap-2.5 rounded-md bg-card px-2 text-[0.8125rem] font-medium shadow-lg ring-2 ring-primary/60">
      <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-primary-soft text-primary">
        <Icon className="size-3.5" aria-hidden />
      </span>
      {QUESTION_TYPE_INFO[type].label}
    </div>
  )
}

// ---------------------------------------------------------------------------
// The canvas
// ---------------------------------------------------------------------------

/**
 * The form as a list of cards, in order. A card selects its question; its
 * controls move, copy, edit or delete it, and it can be dragged into place.
 * Sections fold to their heading. Deleting can be undone from the message that
 * follows, and focus always lands somewhere sensible after a change.
 */
export function Canvas({
  definition,
  selectedId,
  folded,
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
  folded: ReadonlySet<string>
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
  onAdd: (type: QuestionType) => void
}) {
  const headingId = useId()
  const listRef = useRef<HTMLOListElement>(null)
  const addButton = useRef<HTMLButtonElement>(null)
  const announcer = useRef<HTMLParagraphElement>(null)
  const pendingFocus = useRef<FocusRequest | null>(null)
  const { questions } = definition
  const drag = useDragState()

  // While a section is dragged, every section shows folded, so sections move past each other whole.
  const sectionDrag = drag.item?.kind === "card" && drag.item.section
  const parts = useMemo(() => formParts(questions), [questions])
  const sectionIds = useMemo(() => new Set(parts.flatMap((part) => (part.section ? [part.section.id] : []))), [parts])
  const shownFolded = sectionDrag ? sectionIds : folded
  const shown = useMemo(() => visibleQuestions(questions, shownFolded), [questions, shownFolded])
  // What a card is dragged among. The same array while only text changes, as a
  // new one would redraw every card on every keystroke. (IDs are UUIDs, without spaces.)
  const sortableKey = (sectionDrag ? [...sectionIds] : shown.map((question) => question.id)).join(" ")
  const sortable = useMemo(() => (sortableKey ? sortableKey.split(" ") : []), [sortableKey])
  const limits = useMemo(() => moveLimits(questions), [questions])
  // A copy of a section brings its questions, so it needs room for them all.
  const copyable = useMemo(() => {
    const ids = new Set<string>()
    for (const part of parts) {
      for (const question of part.items) {
        const size = question === part.section ? part.items.length : 1
        if (questions.length + size <= MAX_QUESTIONS) ids.add(question.id)
      }
    }
    return ids
  }, [parts, questions.length])
  const indexes = useMemo(() => new Map(questions.map((question, index) => [question.id, index])), [questions])

  // What each folded section holds, and its questions' problems, shown on the section's card.
  const foldedInfo = useMemo(() => {
    const map = new Map<string, { text: string; errors: number; warnings: number }>()
    for (const part of parts) {
      if (!part.section || !shownFolded.has(part.section.id)) continue
      const inside = part.items.slice(1)
      const titles = inside
        .map((question) => question.title.trim())
        .filter(Boolean)
        .slice(0, 3)
        .map((title) => shortTitle(title, 40))
      const count = (kind: keyof IssueCount) =>
        part.items.reduce((sum, question) => sum + (issues.get(question.id)?.[kind] ?? 0), 0)
      map.set(part.section.id, {
        text: `${contentsOf(inside)}${titles.length > 0 ? `: ${titles.join(", ")}${inside.length > titles.length ? "…" : ""}` : ""}`,
        errors: count("errors"),
        warnings: count("warnings"),
      })
    }
    return map
  }, [parts, shownFolded, issues])

  const sectionCount = sectionIds.size
  const foldedCount = [...sectionIds].filter((id) => folded.has(id)).length
  const answerable = questions.filter((question) => QUESTION_TYPE_INFO[question.type].answerable).length
  const tally = [
    plural(answerable, "question"),
    questions.length - answerable - sectionCount > 0
      ? plural(questions.length - answerable - sectionCount, "text block")
      : null,
    sectionCount > 0 ? plural(sectionCount, "section") : null,
    foldedCount > 0 ? `${foldedCount} folded` : null,
  ]
    .filter(Boolean)
    .join(" · ")

  const announce = useCallback((message: string) => {
    if (announcer.current) announcer.current.textContent = message
  }, [])

  useEffect(() => {
    const request = pendingFocus.current
    if (!request) return
    pendingFocus.current = null
    const cards = [...(listRef.current?.querySelectorAll<HTMLElement>("[data-card]") ?? [])]
    const cardFor = (id: string) => cards.find((card) => card.dataset.card === id)
    const select = (card: HTMLElement | undefined) => card?.querySelector<HTMLElement>("[data-card-select]")
    // From a toast's Undo button: leave the toast first, or it hands focus back to where it came from.
    const current = document.activeElement
    if (current instanceof HTMLElement && current.closest("[data-sonner-toaster]")) current.blur()

    if (request.kind === "card" || request.kind === "selected") {
      const card =
        request.kind === "card"
          ? cardFor(request.id)
          : cards.find((each) => each.querySelector('[data-card-select][aria-current="true"]'))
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
      announce(`Moved to position ${cards.indexOf(card) + 1} of ${cards.length}.`)
      if (request.from === "card") {
        select(card)?.focus()
        return
      }
      // At either end the button pressed is now disabled: carry on from the other one.
      const pressed = card.querySelector<HTMLButtonElement>(`[data-action="${request.offset < 0 ? "up" : "down"}"]`)
      if (pressed?.disabled) {
        card.querySelector<HTMLButtonElement>(`[data-action="${request.offset < 0 ? "down" : "up"}"]`)?.focus()
      }
    }
  })

  const move = useCallback(
    (id: string, offset: -1 | 1, from: "toolbar" | "card" = "toolbar") => {
      pendingFocus.current = { kind: "move", id, offset, from }
      dispatch({ type: "question/move", id, offset })
    },
    [dispatch],
  )

  const copy = useCallback(
    (id: string) => {
      pendingFocus.current = { kind: "selected" }
      dispatch({ type: "question/duplicate", id })
      announce("Duplicated. The copy is just below, and selected.")
    },
    [dispatch, announce],
  )

  const remove = useCallback(
    (question: Question, index: number, name: string) => {
      const cards = [...(listRef.current?.querySelectorAll<HTMLElement>("[data-card]") ?? [])]
      const shownAt = cards.findIndex((card) => card.dataset.card === question.id)
      pendingFocus.current = { kind: "index", index: Math.max(shownAt, 0) }
      dispatch({ type: "question/remove", id: question.id })
      toast(`Deleted ${name}`, {
        description: question.type === "section" ? "Its questions stay where they were." : undefined,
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

  const fold = useCallback(
    (id: string, value: boolean) => {
      dispatch({ type: "section/fold", id, folded: value })
      announce(value ? "Section folded. Its questions are hidden." : "Section unfolded.")
    },
    [dispatch, announce],
  )

  const onCardKeyDown = useCallback(
    (
      event: KeyboardEvent<HTMLButtonElement>,
      { question, index, name, canCopy }: { question: Question; index: number; name: string; canCopy: boolean },
    ) => {
      const mod = event.metaKey || event.ctrlKey
      const key = event.key
      if (event.altKey && !mod && (key === "ArrowUp" || key === "ArrowDown")) {
        event.preventDefault()
        move(question.id, key === "ArrowUp" ? -1 : 1, "card")
      } else if (!event.altKey && !mod && !event.shiftKey && ["ArrowUp", "ArrowDown", "Home", "End"].includes(key)) {
        event.preventDefault()
        const buttons = [...(listRef.current?.querySelectorAll<HTMLElement>("[data-card-select]") ?? [])]
        const at = buttons.indexOf(event.currentTarget)
        const target =
          key === "Home"
            ? 0
            : key === "End"
              ? buttons.length - 1
              : Math.min(Math.max(at + (key === "ArrowUp" ? -1 : 1), 0), buttons.length - 1)
        buttons[target]?.focus()
        buttons[target]?.closest("[data-card]")?.scrollIntoView({ block: "nearest" })
      } else if (mod && !event.altKey && !event.shiftKey && key.toLowerCase() === "d") {
        event.preventDefault()
        if (canCopy) copy(question.id)
      } else if ((key === "Delete" || key === "Backspace") && !mod && !event.altKey && !event.shiftKey) {
        event.preventDefault()
        remove(question, index, name)
      } else if (key === "Enter" && event.currentTarget.getAttribute("aria-current") === "true") {
        // Enter selects a card; on a selected card, it goes on to its settings.
        event.preventDefault()
        onEdit(question.id)
      }
    },
    [move, copy, remove, onEdit],
  )

  const open = useCallback((id: string) => onOpen(id), [onOpen])

  const { setNodeRef: setCanvasRef } = useDroppable({ id: DROP_CANVAS })
  const { setNodeRef: setEndRef } = useDroppable({ id: DROP_END })

  const propsFor = (question: Question) => {
    const index = indexes.get(question.id) ?? 0
    const own = issues.get(question.id)
    const hidden = foldedInfo.get(question.id)
    const limit = limits.get(question.id)
    return {
      question,
      index,
      number: numbers[index] ?? null,
      selected: question.id === selectedId,
      errors: hidden ? hidden.errors : (own?.errors ?? 0),
      warnings: hidden ? hidden.warnings : (own?.warnings ?? 0),
      canMoveUp: limit?.up ?? false,
      canMoveDown: limit?.down ?? false,
      canCopy: copyable.has(question.id),
      folded: question.type === "section" ? shownFolded.has(question.id) : null,
      hiddenText: hidden?.text ?? null,
      onOpen: open,
      onEdit,
      onMove: move,
      onCopy: copy,
      onRemove: remove,
      onFold: fold,
      onCardKeyDown,
    }
  }

  const draggedId = drag.item?.kind === "card" ? drag.item.id : null
  const dragged = draggedId === null ? undefined : questions.find((question) => question.id === draggedId)
  const typeDragged = drag.item?.kind === "type" ? drag.item.questionType : null

  return (
    <section ref={setCanvasRef} aria-labelledby={headingId} className="flex min-w-0 flex-col gap-3">
      <h2 id={headingId} className="sr-only">
        Questions
      </h2>
      <FormCard
        definition={definition}
        selected={selectedId === null}
        issues={formIssues}
        onOpen={() => onOpen(null)}
      />

      {questions.length > 0 ? (
        <div className="-mb-1 flex min-h-8 flex-wrap items-center justify-between gap-x-3 gap-y-1 px-1">
          <p className="text-xs text-muted-foreground tabular-nums">{tally}</p>
          {sectionCount > 0 ? (
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="ghost"
                size="xs"
                disabled={foldedCount === sectionCount}
                onClick={() => {
                  dispatch({ type: "section/fold-all", folded: true })
                  announce("Every section folded.")
                }}
              >
                <FoldVertical data-icon="inline-start" aria-hidden />
                Fold all
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                disabled={foldedCount === 0}
                onClick={() => {
                  dispatch({ type: "section/fold-all", folded: false })
                  announce("Every section unfolded.")
                }}
              >
                <UnfoldVertical data-icon="inline-start" aria-hidden />
                Unfold all
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}

      {questions.length === 0 ? null : (
        <SortableContext items={sortable} strategy={verticalListSortingStrategy}>
          <ol ref={listRef} className="flex flex-col gap-3" aria-label="Questions in order">
            {shown.map((question) => (
              <SortableCard
                key={question.id}
                {...propsFor(question)}
                disabled={sectionDrag && question.type !== "section"}
                insertLine={typeDragged !== null && drag.insertBefore === question.id}
              />
            ))}
          </ol>
        </SortableContext>
      )}

      <div
        ref={setEndRef}
        data-insert={(typeDragged !== null && drag.insertBefore === null) || undefined}
        className="relative flex flex-col gap-3 data-insert:before:absolute data-insert:before:inset-x-1 data-insert:before:-top-[7px] data-insert:before:h-0.5 data-insert:before:rounded-full data-insert:before:bg-primary"
      >
        {questions.length === 0 ? (
          <div
            className={cn(
              "flex flex-col items-center rounded-lg border border-dashed border-border-strong px-6 py-12 text-center transition-colors",
              typeDragged !== null && drag.insertBefore === null && "border-primary bg-primary-soft/50",
            )}
          >
            <span className="flex size-11 items-center justify-center rounded-xl bg-card text-primary shadow-xs ring-1 ring-border">
              <ListPlus className="size-5" aria-hidden />
            </span>
            <p className="mt-3 text-sm font-semibold">No questions yet</p>
            <p className="mt-1 max-w-xs text-[0.8125rem] leading-5 text-text-secondary">
              <span className="hidden @5xl:inline">Choose a type from the list on the left, or drag one here.</span>
              <span className="@5xl:hidden">Use the button below to add the first one.</span> You can change its type
              later.
            </p>
          </div>
        ) : null}
        <AddQuestionMenu onAdd={onAdd} full={full}>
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
      </div>
      <p ref={announcer} className="sr-only" aria-live="polite" />

      <DragOverlay dropAnimation={null} zIndex={40}>
        {dragged ? (
          <div inert className="cursor-grabbing">
            <CardBody {...propsFor(dragged)} overlay />
          </div>
        ) : typeDragged ? (
          <div inert className="cursor-grabbing">
            <TypeChip type={typeDragged} />
          </div>
        ) : null}
      </DragOverlay>
    </section>
  )
}
