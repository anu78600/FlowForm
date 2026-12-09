"use client"

import { ExternalLink } from "lucide-react"
import type { Route } from "next"
import {
  useCallback,
  useDeferredValue,
  useEffect,
  useEffectEvent,
  useId,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react"
import { toast } from "sonner"

import { Notice } from "@/components/feedback/notice"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import {
  builderReducer,
  canRedo,
  canUndo,
  checkDraft,
  initialBuilderState,
  type BuilderAction,
  type DraftCheck,
} from "@/lib/forms/builder"
import {
  formatBytes,
  MAX_DEFINITION_BYTES,
  MAX_QUESTIONS,
  type FormDefinition,
  type Question,
} from "@/lib/forms/definition"
import type { FormErrorCode } from "@/lib/forms/errors"
import { QUESTION_TYPE_INFO, type AnswerKind, type QuestionType } from "@/lib/forms/question-types"
import { describeRepair, type FormStatus, type Repair } from "@/lib/forms/stored"

import { BuilderHeader } from "./builder-header"
import { blockName, Canvas, type IssueCount } from "./canvas"
import { ConflictDialog } from "./conflict-dialog"
import { BuilderDnd } from "./dnd"
import { QuestionPalette } from "./palette"
import { SettingsPanel } from "./settings-panel"
import { ShortcutsDialog } from "./shortcuts-dialog"
import { useAutosave } from "./use-autosave"

/** What the page hands the builder: plain data, so it can cross from the server. */
export interface BuilderSource {
  /** "try" is preview mode without a database: everything works except saving. */
  mode: "edit" | "try"
  formId: string | null
  slug: string | null
  versionId: string | null
  versionNumber: number
  revision: number
  /** The version people answer, if one is published. */
  liveVersionNumber: number | null
  formStatus: FormStatus | null
  definition: FormDefinition
  /** The answer kind of each key in earlier versions, as entries of a map. */
  earlierKinds: [string, AnswerKind][]
  repairs: Repair[]
}

/** The settings move into a sheet below this width of the builder, in pixels (the @3xl container size). */
const WIDE_PX = 768

/** A notice says the form is getting large past this share of what one save can hold. */
const SIZE_WARNING = 0.8

/** Each question's number among those people answer; null for sections and information. */
function questionNumbers(questions: readonly Question[]): (number | null)[] {
  const numbers: (number | null)[] = []
  let next = 1
  for (const question of questions) {
    if (QUESTION_TYPE_INFO[question.type].answerable) numbers.push(next++)
    else numbers.push(null)
  }
  return numbers
}

function countIssues(check: DraftCheck): { byQuestion: Map<string, IssueCount>; form: IssueCount } {
  const byQuestion = new Map<string, IssueCount>()
  const form: IssueCount = { errors: 0, warnings: 0 }
  const bump = (questionId: string | null, kind: keyof IssueCount) => {
    if (questionId === null) {
      form[kind]++
      return
    }
    const count = byQuestion.get(questionId) ?? { errors: 0, warnings: 0 }
    count[kind]++
    byQuestion.set(questionId, count)
  }
  for (const problem of check.errors) bump(problem.questionId, "errors")
  for (const problem of check.warnings) bump(problem.questionId, "warnings")
  return { byQuestion, form }
}

const STOPPED_TITLES: Partial<Record<FormErrorCode, string>> = {
  not_a_draft: "This draft has been published",
  form_archived: "This form has been archived",
  not_found: "This form no longer exists",
  signed_out: "You've been signed out",
  forbidden: "You can't edit this form",
}

function subtitleFor(source: BuilderSource): string {
  if (source.mode === "try") return "Preview mode: try every question type. Nothing is saved."
  const parts = [`Draft of version ${source.versionNumber}`]
  if (source.formStatus === "published" && source.liveVersionNumber !== null) {
    parts.push(`people are answering version ${source.liveVersionNumber}`)
  } else if (source.formStatus === "closed") {
    parts.push("closed to answers")
  } else if (source.liveVersionNumber === null) {
    parts.push("not published yet")
  }
  if (source.slug) parts.push(`/forms/${source.slug}`)
  return parts.join(" · ")
}

const TEXT_INPUT_TYPES = new Set([
  "text",
  "search",
  "email",
  "url",
  "tel",
  "password",
  "number",
  "date",
  "time",
  "datetime-local",
  "month",
  "week",
])

/** A field where typing goes, which keeps its own undo and shortcuts. */
function isTextEntry(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable || target instanceof HTMLTextAreaElement) return true
  return target instanceof HTMLInputElement && TEXT_INPUT_TYPES.has(target.type)
}

/** Inside a dialog or menu other than the builder's own settings sheet. */
function inOtherLayer(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false
  const layer = target.closest('[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]')
  return layer !== null && !layer.hasAttribute("data-builder-sheet")
}

/** Where a new question goes: after the selected one, at the end, or just before another (when dropped there). */
type AddAt = "after-selected" | "end" | { before: string }

/**
 * The form builder: question types on the left, the form in the middle and
 * the selected question's settings on the right. On narrower screens the
 * types are in a menu and the settings open in a sheet. Every change is kept
 * in one reducer (lib/forms/builder.ts), can be undone, and is saved a moment
 * later.
 */
export function FormBuilder({ source }: { source: BuilderSource }) {
  const [state, dispatch] = useReducer(builderReducer, source, (start) =>
    initialBuilderState(start.definition, new Map(start.earlierKinds)),
  )
  const { definition, selectedId, earlierKinds, folded } = state
  const { questions } = definition

  // The checks can lag a keystroke behind on a long form, so typing stays quick.
  const checked = useDeferredValue(definition)
  const check = useMemo(() => checkDraft(checked, earlierKinds), [checked, earlierKinds])
  const issues = useMemo(() => countIssues(check), [check])
  const numbers = useMemo(() => questionNumbers(questions), [questions])

  const autosave = useAutosave({
    enabled: source.mode === "edit",
    versionId: source.versionId,
    initialRevision: source.revision,
    definition,
    canSave: check.errors.length === 0,
  })
  const { status } = autosave

  const selectedIndex = selectedId === null ? -1 : questions.findIndex((question) => question.id === selectedId)
  const selected = selectedIndex === -1 ? null : questions[selectedIndex]
  const selectedNumber = selectedIndex === -1 ? null : (numbers[selectedIndex] ?? null)
  const full = questions.length >= MAX_QUESTIONS

  // Wide enough for the settings beside the form? Measured, because the sheet must not be open beside the panel.
  const root = useRef<HTMLDivElement>(null)
  const [wide, setWide] = useState(true)
  const [sheetOpen, setSheetOpen] = useState(false)
  useEffect(() => {
    const element = root.current
    if (!element) return
    const observer = new ResizeObserver(([entry]) => setWide(entry.contentRect.width >= WIDE_PX))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const [shortcutsOpen, setShortcutsOpen] = useState(false)
  const [conflictOpen, setConflictOpen] = useState(false)
  const announcer = useRef<HTMLParagraphElement>(null)
  const dragging = useRef(false)

  // Moving focus into the settings, once they show the right question.
  const panelId = useId()
  const pendingField = useRef<"title" | "problem" | null>(null)
  const [focusRequests, setFocusRequests] = useState(0)

  const focusPanelField = useCallback(
    (target: "title" | "problem") => {
      const panel = document.getElementById(`${panelId}-panel`)
      const field =
        target === "title"
          ? (document.getElementById(`${panelId}-title`) ?? document.getElementById(`${panelId}-form-title`))
          : (panel?.querySelector<HTMLElement>('[aria-invalid="true"]') ??
            panel?.querySelector<HTMLElement>("[data-problem]"))
      field?.focus()
      if (target === "title" && (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement)) {
        field.select()
      }
      // A question just added (or with the problem) may be below the fold: bring its card into view too.
      const card = document.querySelector('[data-card-select][aria-current="true"]')?.closest("[data-card]")
      const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches
      card?.scrollIntoView({ block: "nearest", behavior: smooth ? "smooth" : "auto" })
    },
    [panelId],
  )

  const requestFocus = useCallback((target: "title" | "problem") => {
    pendingField.current = target
    setFocusRequests((n) => n + 1)
  }, [])

  // Each question's settings start at the top, wherever the last ones were scrolled to.
  const panelScroller = useRef<HTMLDivElement>(null)
  useEffect(() => {
    panelScroller.current?.scrollTo({ top: 0 })
  }, [selectedId])

  // Beside the form, the field is there after this render; in a sheet, the sheet focuses it as it opens.
  useEffect(() => {
    const target = pendingField.current
    if (target === null || !wide) return
    pendingField.current = null
    focusPanelField(target)
  }, [focusRequests, wide, focusPanelField])

  const focusCard = (id: string | null) => {
    const selector = id === null ? "[data-form-card]" : `[data-card="${id}"] [data-card-select]`
    document.querySelector<HTMLElement>(selector)?.focus()
  }

  // After undo or redo, focus may have been on a card that's gone: go to the selected card instead.
  const afterHistory = useRef(false)
  useEffect(() => {
    if (!afterHistory.current) return
    afterHistory.current = false
    const active = document.activeElement
    if (active && active !== document.body && active.isConnected) return
    focusCard(selectedId)
  })

  const announce = (message: string) => {
    if (announcer.current) announcer.current.textContent = message
  }

  const undo = () => {
    if (!canUndo(state)) return announce("Nothing to undo.")
    afterHistory.current = true
    dispatch({ type: "history/undo" })
    announce("Undone.")
  }

  const redo = () => {
    if (!canRedo(state)) return announce("Nothing to redo.")
    afterHistory.current = true
    dispatch({ type: "history/redo" })
    announce("Redone.")
  }

  const open = useCallback(
    (id: string | null) => {
      dispatch({ type: "select", id })
      if (!wide) setSheetOpen(true)
    },
    [wide],
  )

  const edit = useCallback(
    (id: string) => {
      dispatch({ type: "select", id })
      requestFocus("title")
      if (!wide) setSheetOpen(true)
    },
    [wide, requestFocus],
  )

  const add = useCallback(
    (type: QuestionType, at: AddAt) => {
      const action: BuilderAction =
        at === "end"
          ? { type: "question/add", questionType: type, atEnd: true }
          : at === "after-selected"
            ? { type: "question/add", questionType: type }
            : { type: "question/add", questionType: type, before: at.before }
      dispatch(action)
      requestFocus("title")
      if (!wide) setSheetOpen(true)
    },
    [wide, requestFocus],
  )

  const addAfterSelected = useCallback((type: QuestionType) => add(type, "after-selected"), [add])

  const showProblem = useCallback(() => {
    const first = check.errors[0]
    if (!first) return
    dispatch({ type: "select", id: first.questionId })
    requestFocus("problem")
    if (!wide) setSheetOpen(true)
  }, [check, wide, requestFocus])

  /** Ctrl+S or ⌘S: save now, or say why it can't be. */
  const saveNow = () => {
    if (source.mode === "try") {
      toast.info("Preview mode: nothing is saved", {
        id: "save-now",
        description: "Connect the database to save forms.",
      })
    } else if (status.state === "blocked" || status.state === "rejected") {
      showProblem()
    } else if (status.state === "conflict") {
      setConflictOpen(true)
    } else if (status.state === "stopped") {
      toast.error(STOPPED_TITLES[status.error.code] ?? "Saving has stopped", {
        id: "save-now",
        description: status.error.message,
      })
    } else if (status.state === "saved") {
      toast("Everything is saved", { id: "save-now", duration: 2000 })
    } else {
      autosave.saveNow()
    }
  }

  // The builder's shortcuts, from anywhere on the page. Undo and redo leave text boxes their own.
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented || event.isComposing) return
    const mod = event.metaKey || event.ctrlKey
    const key = event.key.toLowerCase()
    if (mod && !event.altKey && !event.shiftKey && key === "s") {
      event.preventDefault()
      saveNow()
      return
    }
    if (dragging.current || isTextEntry(event.target) || inOtherLayer(event.target)) return
    if (mod && !event.altKey && key === "z") {
      event.preventDefault()
      if (event.shiftKey) redo()
      else undo()
    } else if (event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey && key === "y") {
      event.preventDefault()
      redo()
    } else if (event.key === "?" && !mod && !event.altKey) {
      event.preventDefault()
      setShortcutsOpen(true)
    }
  })
  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKeyDown(event)
    window.addEventListener("keydown", listener)
    return () => window.removeEventListener("keydown", listener)
  }, [])

  const panelTitle = selected ? blockName(selected, selectedNumber) : "Form settings"
  const panel = (inSheet: boolean) => (
    <SettingsPanel
      definition={definition}
      question={selected}
      number={selectedNumber}
      earlierKinds={earlierKinds}
      check={check}
      dispatch={dispatch}
      idPrefix={panelId}
      headerInset={inSheet}
    />
  )

  const stoppedTitle = status.state === "stopped" ? STOPPED_TITLES[status.error.code] : undefined
  const sticky = "sticky top-[8.25rem] max-h-[calc(100dvh-9.25rem)] overflow-y-auto overscroll-contain"
  const nearlyFull = check.bytes > MAX_DEFINITION_BYTES * SIZE_WARNING && check.bytes <= MAX_DEFINITION_BYTES

  return (
    <div ref={root} className="@container">
      <BuilderHeader
        title={definition.title}
        subtitle={subtitleFor(source)}
        back={
          source.mode === "edit" && source.formId
            ? { href: `/admin/forms/${source.formId}` as Route, label: "Back to the form" }
            : { href: "/admin/forms/create", label: "Back to create form" }
        }
        status={status}
        history={{ canUndo: canUndo(state), canRedo: canRedo(state), onUndo: undo, onRedo: redo }}
        onRetry={autosave.retryNow}
        onShowProblem={showProblem}
        onChooseVersion={() => setConflictOpen(true)}
        onShortcuts={() => setShortcutsOpen(true)}
      />

      <div className="flex flex-col gap-3 empty:hidden [&:not(:empty)]:mb-4">
        {status.state === "conflict" ? (
          <Notice tone="danger" title="This draft was changed somewhere else">
            <p>
              Someone saved it from another tab or device since this page last opened or saved it. Saving is paused, so
              nothing is overwritten until you choose which version to keep.
            </p>
            <div className="mt-2.5">
              <Button type="button" size="sm" variant="outline" onClick={() => setConflictOpen(true)}>
                Compare and choose
              </Button>
            </div>
          </Notice>
        ) : null}
        {status.state === "stopped" ? (
          <Notice tone="danger" title={stoppedTitle ?? "Saving has stopped"}>
            <p>
              {status.error.message}{" "}
              {status.error.code === "signed_out"
                ? "Sign in again in a new tab, then try again here: your changes are still on this page."
                : "Reload to see the form as it is now. Changes made here since the last save will be lost."}
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {status.error.code === "signed_out" ? (
                <>
                  <Button asChild size="sm" variant="outline">
                    <a href="/login" target="_blank" rel="noreferrer">
                      Sign in
                      <ExternalLink data-icon="inline-end" aria-hidden />
                      <span className="sr-only"> (opens a new tab)</span>
                    </a>
                  </Button>
                  <Button type="button" size="sm" variant="outline" onClick={autosave.retryNow}>
                    Try again
                  </Button>
                </>
              ) : (
                <Button type="button" size="sm" variant="outline" onClick={() => window.location.reload()}>
                  Reload
                </Button>
              )}
            </div>
          </Notice>
        ) : null}
        {nearlyFull ? (
          <Notice tone="warning" title="This form is close to the most one save can hold">
            <p>
              It takes up {formatBytes(check.bytes)} of {formatBytes(MAX_DEFINITION_BYTES)}. Long lists of options and
              long texts take the most room; past the limit, changes can&apos;t be saved.
            </p>
          </Notice>
        ) : null}
        {source.repairs.length > 0 ? (
          <Notice tone="warning" title="Some settings were reset">
            <ul className="ml-4 list-disc space-y-0.5">
              {source.repairs.slice(0, 5).map((repair, index) => (
                <li key={index}>{describeRepair(repair)}</li>
              ))}
            </ul>
            {source.repairs.length > 5 ? <p className="mt-1">And {source.repairs.length - 5} more.</p> : null}
          </Notice>
        ) : null}
      </div>

      <BuilderDnd
        questions={questions}
        folded={folded}
        numbers={numbers}
        dispatch={dispatch}
        draggingRef={dragging}
        onAddAt={(type, before) => add(type, before === null ? "end" : { before })}
      >
        <div className="grid items-start gap-4 @3xl:grid-cols-[minmax(0,1fr)_20rem] @5xl:grid-cols-[13rem_minmax(0,1fr)_20rem] @6xl:gap-6">
          <QuestionPalette className={`hidden pr-1 pb-4 @5xl:block ${sticky}`} full={full} onAdd={addAfterSelected} />
          <Canvas
            definition={definition}
            selectedId={selectedId}
            folded={folded}
            numbers={numbers}
            issues={issues.byQuestion}
            formIssues={issues.form}
            full={full}
            dispatch={dispatch}
            onOpen={open}
            onEdit={edit}
            onAdd={(type) => add(type, "end")}
          />
          <div
            ref={panelScroller}
            id={wide ? `${panelId}-panel` : undefined}
            className={`hidden rounded-lg bg-card p-4 shadow-xs ring-1 ring-border @3xl:block ${sticky}`}
          >
            {wide ? panel(false) : null}
          </div>
        </div>
      </BuilderDnd>
      <p ref={announcer} className="sr-only" aria-live="polite" />

      {wide ? null : (
        <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
          <SheetContent
            side="right"
            data-builder-sheet
            className="gap-0 overflow-y-auto overscroll-contain data-[side=right]:w-full data-[side=right]:sm:max-w-md"
            onOpenAutoFocus={(event) => {
              const target = pendingField.current
              if (target === null) return
              pendingField.current = null
              event.preventDefault()
              focusPanelField(target)
            }}
            onCloseAutoFocus={(event) => {
              // Back to the card whose settings these were, even if it was added from a menu.
              event.preventDefault()
              focusCard(selectedId)
            }}
          >
            <SheetHeader className="sr-only">
              <SheetTitle>{panelTitle}</SheetTitle>
              <SheetDescription>Changes apply as you make them.</SheetDescription>
            </SheetHeader>
            <div id={`${panelId}-panel`} className="p-4 pt-5">
              {panel(true)}
            </div>
          </SheetContent>
        </Sheet>
      )}

      <ShortcutsDialog open={shortcutsOpen} onOpenChange={setShortcutsOpen} />
      {source.mode === "edit" && source.versionId ? (
        <ConflictDialog
          open={conflictOpen}
          onOpenChange={setConflictOpen}
          versionId={source.versionId}
          current={definition}
          onChoose={(latest, keepThisPage) => {
            if (!keepThisPage) dispatch({ type: "definition/replace", definition: latest.definition })
            autosave.resolveConflict(latest, keepThisPage)
            setConflictOpen(false)
            toast.success(keepThisPage ? "Saving this page's version" : "Showing the saved version", {
              description: keepThisPage ? undefined : "Undo starts again from here.",
            })
          }}
          onChosenFocus={() => focusCard(selectedId)}
        />
      ) : null}
    </div>
  )
}
