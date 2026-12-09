"use client"

import { ArrowDown, ArrowUp, ClipboardPaste, Plus, X } from "lucide-react"
import { useEffect, useRef, useState } from "react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { FieldError } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { pastedOptions, type BuilderAction } from "@/lib/forms/builder"
import { MAX_OPTIONS, type ChoiceQuestion } from "@/lib/forms/definition"
import type { ChoiceOption } from "@/lib/forms/keys"
import { cn } from "@/lib/utils"

import type { IssueAt } from "./type-settings"

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** What pasting `text` would do to `options`, in words. */
function pasteSummary(options: readonly ChoiceOption[], text: string): { added: number; summary: string } {
  const next = pastedOptions(options, text)
  const kept = next.filter((option) => options.includes(option)).length
  const added = next.length - kept
  if (added === 0)
    return { added, summary: text.trim() ? "Nothing new to add: those options are already in the list." : "" }
  const replaced = options.length - kept
  const parts = [`Adds ${plural(added, "option", "options")}`]
  if (replaced > 0) parts.push(`in place of the ${plural(replaced, "starting option", "starting options")}`)
  const limited =
    next.length >= MAX_OPTIONS ? ` A question can have ${MAX_OPTIONS} options, so the rest are left out.` : ""
  return { added, summary: `${parts.join(" ")}.${limited}` }
}

function PasteOptionsDialog({
  options,
  onPaste,
}: {
  options: readonly ChoiceOption[]
  onPaste: (text: string) => void
}) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState("")
  const { added, summary } = pasteSummary(options, text)
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) setText("")
      }}
    >
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="sm" disabled={options.length >= MAX_OPTIONS}>
          <ClipboardPaste data-icon="inline-start" aria-hidden />
          Paste a list
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Paste a list of options</DialogTitle>
          <DialogDescription>
            One option per line, from a spreadsheet, a document or an email. Bullets and numbering are removed, and
            options already in the list are skipped.
          </DialogDescription>
        </DialogHeader>
        <Textarea
          value={text}
          onChange={(event) => setText(event.target.value)}
          rows={8}
          className="max-h-72 min-h-40"
          placeholder={"Sunny\nCloudy\nRain"}
          aria-label="Options, one per line"
          aria-describedby="paste-summary"
        />
        <p id="paste-summary" className="min-h-5 text-sm text-text-secondary" aria-live="polite">
          {summary}
        </p>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline">
              Cancel
            </Button>
          </DialogClose>
          <Button
            type="button"
            disabled={added === 0}
            onClick={() => {
              onPaste(text)
              setOpen(false)
              setText("")
            }}
          >
            {added > 0 ? `Add ${plural(added, "option", "options")}` : "Add options"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/**
 * A choice question's options: rename, reorder, remove, add one at a time
 * (Enter in the last one adds the next) or paste a whole list. Pasting several
 * lines into an option splits them into options too.
 */
export function OptionsEditor({
  question,
  idPrefix,
  dispatch,
  issueAt,
}: {
  question: ChoiceQuestion
  idPrefix: string
  dispatch: (action: BuilderAction) => void
  issueAt: IssueAt
}) {
  const { options } = question
  const full = options.length >= MAX_OPTIONS
  const listError = issueAt(["options"]).error
  // An option to focus after the list changes: one just added, or the neighbour of one removed.
  const focusIndex = useRef<number | null>(null)
  const addButton = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (focusIndex.current === null) return
    const input = document.getElementById(`${idPrefix}-option-${focusIndex.current}`)
    focusIndex.current = null
    if (input instanceof HTMLInputElement) {
      input.focus()
      input.select()
    } else {
      addButton.current?.focus()
    }
  })

  const add = () => {
    focusIndex.current = options.length
    dispatch({ type: "option/add", id: question.id })
  }

  return (
    <div className="flex flex-col gap-3">
      <ol className="flex flex-col gap-2" aria-label="Options">
        {options.map((option, index) => {
          const id = `${idPrefix}-option-${index}`
          const { error, warning } = issueAt(["options", index, "label"])
          const message = error ?? issueAt(["options", index, "value"]).error ?? warning
          return (
            <li key={option.value} className="flex flex-col gap-1">
              <div className="flex items-center gap-1">
                <span
                  aria-hidden
                  className={cn(
                    "mr-1 size-3.5 shrink-0 border border-border-strong",
                    question.type === "multiple_choice" ? "rounded-[3px]" : "rounded-full",
                  )}
                />
                <Input
                  id={id}
                  value={option.label}
                  maxLength={300}
                  className="h-8 min-w-0 flex-1"
                  aria-label={`Option ${index + 1}`}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={message ? `${id}-message` : undefined}
                  onChange={(event) =>
                    dispatch({ type: "option/update", id: question.id, index, label: event.target.value })
                  }
                  onPaste={(event) => {
                    const text = event.clipboardData.getData("text")
                    if (!/\r?\n/.test(text.trim())) return
                    event.preventDefault()
                    focusIndex.current = null
                    dispatch({ type: "option/paste", id: question.id, text })
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                      event.preventDefault()
                      if (index === options.length - 1 && !full) add()
                      else document.getElementById(`${idPrefix}-option-${index + 1}`)?.focus()
                    }
                  }}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Move option ${index + 1} up`}
                  disabled={index === 0}
                  onClick={() => {
                    focusIndex.current = index - 1
                    dispatch({ type: "option/move", id: question.id, index, offset: -1 })
                  }}
                >
                  <ArrowUp aria-hidden />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Move option ${index + 1} down`}
                  disabled={index === options.length - 1}
                  onClick={() => {
                    focusIndex.current = index + 1
                    dispatch({ type: "option/move", id: question.id, index, offset: 1 })
                  }}
                >
                  <ArrowDown aria-hidden />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Remove option ${index + 1}`}
                  onClick={() => {
                    focusIndex.current = options.length > 1 ? Math.min(index, options.length - 2) : null
                    dispatch({ type: "option/remove", id: question.id, index })
                    if (options.length === 1) addButton.current?.focus()
                  }}
                >
                  <X aria-hidden />
                </Button>
              </div>
              {message ? (
                <p
                  id={`${id}-message`}
                  className={cn("pl-6 text-xs", error ? "text-destructive" : "text-warning")}
                  role={error ? "alert" : undefined}
                >
                  {message}
                </p>
              ) : null}
            </li>
          )
        })}
      </ol>
      {listError ? <FieldError>{listError}</FieldError> : null}
      <div className="flex flex-wrap items-center gap-2">
        <Button ref={addButton} type="button" variant="outline" size="sm" disabled={full} onClick={add}>
          <Plus data-icon="inline-start" aria-hidden />
          Add option
        </Button>
        <PasteOptionsDialog
          options={options}
          onPaste={(text) => dispatch({ type: "option/paste", id: question.id, text })}
        />
        {options.length > MAX_OPTIONS - 50 ? (
          <span className="text-xs text-muted-foreground">
            {options.length} of {MAX_OPTIONS}
          </span>
        ) : null}
      </div>
    </div>
  )
}
