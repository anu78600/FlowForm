"use client"

import { useDraggable } from "@dnd-kit/core"
import { Plus } from "lucide-react"
import { Fragment, memo, useId, useRef, type ReactNode } from "react"

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { MAX_QUESTIONS } from "@/lib/forms/definition"
import { QUESTION_GROUPS, QUESTION_TYPE_INFO, type QuestionType } from "@/lib/forms/question-types"
import { cn } from "@/lib/utils"

import type { DragData } from "./dnd"
import { QUESTION_ICONS } from "./question-icons"

const FULL_MESSAGE = `A form can have up to ${MAX_QUESTIONS} questions, sections and text blocks.`

/**
 * One question type. A click adds it after the selected question; with a
 * mouse it can also be dragged onto the form, to just where it should go.
 * Touch screens keep tapping, so the list still scrolls.
 */
function PaletteItem({
  type,
  full,
  onAdd,
}: {
  type: QuestionType
  full: boolean
  onAdd: (type: QuestionType) => void
}) {
  const Icon = QUESTION_ICONS[type]
  const info = QUESTION_TYPE_INFO[type]
  const { setNodeRef, listeners, isDragging } = useDraggable({
    id: `type:${type}`,
    disabled: full,
    data: { item: { kind: "type", questionType: type } } satisfies DragData,
  })
  return (
    <li>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            ref={setNodeRef}
            type="button"
            disabled={full}
            onClick={() => onAdd(type)}
            onPointerDown={(event) => {
              if (event.pointerType === "mouse") listeners?.onPointerDown?.(event)
            }}
            className={cn(
              "group/type flex h-8 w-full items-center gap-2.5 rounded-md px-2 text-left text-[0.8125rem] font-medium transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-50 [@media(pointer:fine)]:cursor-grab",
              isDragging && "opacity-50",
            )}
          >
            <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-muted text-text-secondary ring-1 ring-border/70 transition-colors group-hover/type:bg-card group-hover/type:text-primary">
              <Icon className="size-3.5" aria-hidden />
            </span>
            <span className="min-w-0 truncate">{info.label}</span>
            <Plus
              className="ml-auto size-3.5 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover/type:opacity-100 group-focus-visible/type:opacity-100"
              aria-hidden
            />
          </button>
        </TooltipTrigger>
        <TooltipContent side="right">{info.hint}</TooltipContent>
      </Tooltip>
    </li>
  )
}

/**
 * The left-hand list of question types, in groups. Each one adds a question
 * of that type after the selected one (or at the end) and selects it, or can
 * be dragged into place. Memoized: it doesn't change as the form is typed into.
 */
export const QuestionPalette = memo(function QuestionPalette({
  onAdd,
  full,
  className,
}: {
  onAdd: (type: QuestionType) => void
  /** The form has as many questions as it can have. */
  full: boolean
  className?: string
}) {
  const id = useId()
  return (
    <section aria-labelledby={`${id}-heading`} className={className}>
      <div className="px-2">
        <h2 id={`${id}-heading`} className="text-sm font-semibold">
          Add a question
        </h2>
        <p className="mt-0.5 text-xs leading-4 text-muted-foreground">
          Click to add after the selected question, or drag into place.
        </p>
      </div>
      {full ? <p className="mt-3 px-2 text-xs leading-4 text-warning">{FULL_MESSAGE}</p> : null}
      <div className="mt-4 flex flex-col gap-4">
        {QUESTION_GROUPS.map((group) => (
          <div key={group.group} role="group" aria-labelledby={`${id}-${group.group}`}>
            <h3
              id={`${id}-${group.group}`}
              className="px-2 pb-1 text-[0.6875rem] font-semibold tracking-[0.04em] text-muted-foreground uppercase"
            >
              {group.label}
            </h3>
            <ul className="flex flex-col gap-px">
              {group.types.map((type) => (
                <PaletteItem key={type} type={type} full={full} onAdd={onAdd} />
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  )
})

/**
 * Every question type in a menu, for narrower screens and the end of the
 * list. After a choice, focus moves to the new question rather than back to
 * the button.
 */
export function AddQuestionMenu({
  onAdd,
  full,
  children,
  align = "center",
  className,
}: {
  onAdd: (type: QuestionType) => void
  full: boolean
  /** The button that opens the menu. */
  children: ReactNode
  align?: "start" | "center" | "end"
  className?: string
}) {
  const chosen = useRef(false)
  return (
    // Not modal: a modal menu holds focus while it closes, and focus should go to the new question.
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild disabled={full} title={full ? FULL_MESSAGE : undefined}>
        {children}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align={align}
        className={cn("w-72 max-w-[calc(100vw-2rem)]", className)}
        onCloseAutoFocus={(event) => {
          if (chosen.current) event.preventDefault()
          chosen.current = false
        }}
      >
        {QUESTION_GROUPS.map((group, index) => (
          <Fragment key={group.group}>
            {index > 0 ? <DropdownMenuSeparator /> : null}
            <DropdownMenuGroup>
              <DropdownMenuLabel>{group.label}</DropdownMenuLabel>
              {group.types.map((type) => {
                const Icon = QUESTION_ICONS[type]
                const info = QUESTION_TYPE_INFO[type]
                return (
                  <DropdownMenuItem
                    key={type}
                    className="items-start gap-2.5"
                    onSelect={() => {
                      chosen.current = true
                      onAdd(type)
                    }}
                  >
                    <Icon className="mt-0.5 text-text-secondary" aria-hidden />
                    <span className="flex min-w-0 flex-col">
                      <span className="font-medium">{info.label}</span>
                      <span className="text-xs leading-4 text-muted-foreground">{info.hint}</span>
                    </span>
                  </DropdownMenuItem>
                )
              })}
            </DropdownMenuGroup>
          </Fragment>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
