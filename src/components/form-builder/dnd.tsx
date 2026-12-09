"use client"

import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  MeasuringStrategy,
  PointerSensor,
  pointerWithin,
  useSensor,
  useSensors,
  type Active,
  type Announcements,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
  type Modifier,
  type UniqueIdentifier,
} from "@dnd-kit/core"
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable"
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react"

import { visibleQuestions, type BuilderAction } from "@/lib/forms/builder"
import type { Question } from "@/lib/forms/definition"
import { QUESTION_TYPE_INFO, type QuestionType } from "@/lib/forms/question-types"

/**
 * Dragging in the builder: cards move within the form (with a mouse, a finger
 * on the move handle, or the keyboard), and question types are dragged from
 * the list on the left onto the form with a mouse. Everything here only says
 * where things go; the reducer makes the change (`question/drop`, or
 * `question/add` with `before`).
 */

/** Drop targets other than the cards, which use their question's ID. */
export const DROP_END = "drop:end"
export const DROP_CANVAS = "drop:canvas"

export type DragItem = { kind: "card"; id: string; section: boolean } | { kind: "type"; questionType: QuestionType }

/** What a draggable carries, as `data` in dnd-kit. */
export interface DragData {
  item: DragItem
}

export interface DragState {
  item: DragItem | null
  /**
   * Where a dragged type would be added: before this question, or at the end
   * with null. Undefined while it isn't over the form.
   */
  insertBefore: string | null | undefined
}

const IDLE: DragState = { item: null, insertBefore: undefined }
const DragStateContext = createContext<DragState>(IDLE)

export function useDragState(): DragState {
  return useContext(DragStateContext)
}

function itemOf(active: Active | null): DragItem | null {
  return (active?.data.current as DragData | undefined)?.item ?? null
}

const isCard = (id: UniqueIdentifier) => !String(id).startsWith("drop:")

/**
 * A type goes where the pointer is: over a card, or below the last one. A
 * card is sorted by its centre among the other cards, as the list shows it.
 */
const collisionDetection: CollisionDetection = (args) => {
  if (itemOf(args.active)?.kind === "type") {
    const hits = pointerWithin(args)
    const hit = hits.find((each) => isCard(each.id)) ?? hits.find((each) => each.id === DROP_END) ?? hits[0]
    return hit ? [hit] : []
  }
  return closestCenter({ ...args, droppableContainers: args.droppableContainers.filter((each) => isCard(each.id)) })
}

/** Cards only move up and down; a dragged type follows the pointer anywhere. */
const verticalForCards: Modifier = ({ active, transform }) =>
  itemOf(active)?.kind === "card" ? { ...transform, x: 0 } : transform

// Made once: dnd-kit compares these by identity, and a new one on each render
// would redraw every card in the form on every keystroke.
/** A few pixels of movement first, so a click still selects a card. */
const POINTER_OPTIONS = { activationConstraint: { distance: 6 } }
const KEYBOARD_OPTIONS = { coordinateGetter: sortableKeyboardCoordinates }
const MODIFIERS = [verticalForCards]
/** Sections fold while one is dragged, and the page may scroll: measure the cards as they are. */
const MEASURING = { droppable: { strategy: MeasuringStrategy.Always } }

const SCREEN_READER_INSTRUCTIONS = {
  draggable:
    "To move it with the keyboard, press Space or Enter, then the up and down arrow keys. Press Space or Enter again to drop it, or Escape to put it back.",
}

function quoted(title: string): string {
  const text = title.trim()
  if (!text) return ""
  return ` “${text.length > 60 ? `${text.slice(0, 59).trimEnd()}…` : text}”`
}

/** "question 3 “Your name”", "section “Site details”": a card as announcements name it. */
function spokenName(question: Question, number: number | null): string {
  if (question.type === "section") return `section${quoted(question.title)}`
  if (question.type === "info") return `information text${quoted(question.title)}`
  return `question${number === null ? "" : ` ${number}`}${quoted(question.title)}`
}

/** "a new short text question", "a new section": what a dragged type would add. */
function newOne(type: QuestionType): string {
  if (type === "section") return "a new section"
  if (type === "info") return "a new information text"
  return `a new ${QUESTION_TYPE_INFO[type].label.toLowerCase()} question`
}

const capitalized = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

export function BuilderDnd({
  questions,
  folded,
  numbers,
  dispatch,
  draggingRef,
  onAddAt,
  children,
}: {
  questions: readonly Question[]
  folded: ReadonlySet<string>
  /** Each question's number, in list order, as the cards show them. */
  numbers: readonly (number | null)[]
  dispatch: (action: BuilderAction) => void
  /** True while something is dragged, for shortcuts elsewhere to stand aside. */
  draggingRef: RefObject<boolean>
  /** Adds a question of `type` before the question `before`, or at the end with null. */
  onAddAt: (type: QuestionType, before: string | null) => void
  children: ReactNode
}) {
  const id = useId()
  const sensors = useSensors(useSensor(PointerSensor, POINTER_OPTIONS), useSensor(KeyboardSensor, KEYBOARD_OPTIONS))
  const [state, setState] = useState<DragState>(IDLE)
  const insertBefore = useRef<string | null | undefined>(undefined)
  const pointerY = useRef(0)
  // For announcements: whether the dragged card has been anywhere but its own place yet, and whether a dragged type was added.
  const leftStart = useRef(false)
  const added = useRef(false)

  const shown = useMemo(() => visibleQuestions(questions, folded), [questions, folded])
  // The lists a card is dragged along, as the canvas shows them: every card, or the sections alone while one is dragged.
  const shownIds = useMemo(() => shown.map((question) => question.id), [shown])
  const sectionIds = useMemo(
    () => questions.filter((question) => question.type === "section").map((question) => question.id),
    [questions],
  )
  const names = useMemo(() => {
    const map = new Map<string, string>()
    questions.forEach((question, index) => map.set(question.id, spokenName(question, numbers[index] ?? null)))
    return map
  }, [questions, numbers])

  // Where the pointer is while dragging, to tell the top half of a card from the bottom half.
  const dragging = state.item !== null
  useEffect(() => {
    if (!dragging) return
    const track = (event: PointerEvent) => {
      pointerY.current = event.clientY
    }
    window.addEventListener("pointermove", track, { passive: true })
    return () => window.removeEventListener("pointermove", track)
  }, [dragging])

  function setInsertion(next: string | null | undefined) {
    insertBefore.current = next
    setState((current) => (current.insertBefore === next ? current : { ...current, insertBefore: next }))
  }

  /** A type over a card goes before it if the pointer is in its top half, otherwise after it. */
  function trackInsertion(overId: UniqueIdentifier | null) {
    if (overId === null) return setInsertion(undefined)
    if (overId === DROP_END) return setInsertion(null)
    if (!isCard(overId)) return // Between two cards: keep the line where it was.
    const card = document.querySelector(`[data-card="${CSS.escape(String(overId))}"]`)
    if (!card) return
    const { top, height } = card.getBoundingClientRect()
    if (pointerY.current < top + height / 2) return setInsertion(String(overId))
    const index = shown.findIndex((question) => question.id === overId)
    setInsertion(shown[index + 1]?.id ?? null)
  }

  function onDragStart({ active, activatorEvent }: DragStartEvent) {
    if (activatorEvent instanceof PointerEvent || activatorEvent instanceof MouseEvent) {
      pointerY.current = activatorEvent.clientY
    }
    insertBefore.current = undefined
    leftStart.current = false
    added.current = false
    draggingRef.current = true
    setState({ item: itemOf(active), insertBefore: undefined })
  }

  function onDragEnd({ active, over }: DragEndEvent) {
    const item = itemOf(active)
    const before = insertBefore.current
    insertBefore.current = undefined
    draggingRef.current = false
    setState(IDLE)
    if (!item || !over) return
    if (item.kind === "type") {
      added.current = before !== undefined
      if (before !== undefined) onAddAt(item.questionType, before)
    } else if (over.id !== active.id && isCard(over.id)) {
      dispatch({ type: "question/drop", id: item.id, overId: String(over.id) })
    }
  }

  /**
   * Where a card dropped on `overId` would land, counting the cards as the list
   * shows them, or the sections alone while a section is dragged: "position 3
   * of 7, after section “Site”". It takes that card's place, which puts it
   * after the card when it moves down and before it when it moves up.
   */
  function place(item: Extract<DragItem, { kind: "card" }>, overId: string): string | null {
    const list = item.section ? sectionIds : shownIds
    const from = list.indexOf(item.id)
    const at = list.indexOf(overId)
    if (from === -1 || at === -1) return null
    const where = `position ${at + 1} of ${list.length}${item.section ? " among the sections" : ""}`
    if (at === from) return where
    return `${where}, ${at > from ? "after" : "before"} ${names.get(overId) ?? "another card"}`
  }

  // Said to screen readers as a drag goes on.
  const announcements: Announcements = {
    onDragStart({ active }) {
      const item = itemOf(active)
      if (item?.kind === "type") return `Picked up ${newOne(item.questionType)}.`
      const name = names.get(String(active.id)) ?? "the card"
      const where = item?.kind === "card" ? place(item, item.id) : null
      return `Picked up ${name}${item?.kind === "card" && item.section ? " and its questions" : ""}${where ? `, at ${where}` : ""}.`
    },
    onDragOver({ active, over }) {
      const item = itemOf(active)
      if (item?.kind !== "card") return undefined
      if (!over) return `${capitalized(names.get(item.id) ?? "the card")} is no longer over the list.`
      const overId = String(over.id)
      // Over its own place as the drag starts: "Picked up" has just said where it is.
      if (overId === item.id && !leftStart.current) return undefined
      leftStart.current = true
      const where = place(item, overId)
      if (!where) return undefined
      if (overId === item.id) return `Back at ${where}, where it started.`
      return `${capitalized(where)}.`
    },
    onDragEnd({ active, over }) {
      const item = itemOf(active)
      if (item?.kind === "type") return added.current ? `Added ${newOne(item.questionType)}.` : "Nothing was added."
      const name = names.get(String(active.id)) ?? "the card"
      if (item?.kind !== "card" || !over || over.id === active.id) return `Dropped ${name} where it was.`
      const where = place(item, String(over.id))
      return where
        ? `Moved ${name}${item.section ? " and its questions" : ""} to ${where}.`
        : `Dropped ${name} where it was.`
    },
    onDragCancel({ active }) {
      const item = itemOf(active)
      if (item?.kind === "type") return "Nothing was added."
      return `Put ${names.get(String(active.id)) ?? "the card"} back where it was.`
    },
  }

  return (
    <DndContext
      id={id}
      sensors={sensors}
      collisionDetection={collisionDetection}
      modifiers={MODIFIERS}
      measuring={MEASURING}
      accessibility={{ announcements, screenReaderInstructions: SCREEN_READER_INSTRUCTIONS }}
      onDragStart={onDragStart}
      onDragOver={({ active, over }) => {
        if (itemOf(active)?.kind === "type") trackInsertion(over?.id ?? null)
      }}
      onDragMove={({ active, over }) => {
        if (itemOf(active)?.kind === "type") trackInsertion(over?.id ?? null)
      }}
      onDragEnd={onDragEnd}
      onDragCancel={() => {
        insertBefore.current = undefined
        draggingRef.current = false
        setState(IDLE)
      }}
    >
      <DragStateContext.Provider value={state}>{children}</DragStateContext.Provider>
    </DndContext>
  )
}
