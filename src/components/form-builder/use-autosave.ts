"use client"

import { useEffect, useEffectEvent, useRef, useState } from "react"

import type { FormDefinition } from "@/lib/forms/definition"
import type { FormError, FormErrorCode } from "@/lib/forms/errors"
import { saveFormDraft } from "@/server/actions/forms"

/** After one of these, saving again can't help until the page is reloaded. */
const STOPPING: ReadonlySet<FormErrorCode> = new Set([
  "not_a_draft",
  "form_archived",
  "not_found",
  "signed_out",
  "forbidden",
  "preview",
])

/** How long the draft must stay unchanged before it's saved. */
const QUIET_MS = 800
/** Waits before each retry after a failed save; the last one repeats. */
const RETRY_MS = [2_000, 5_000, 15_000, 30_000]

const UNREACHABLE: FormError = {
  code: "failed",
  message: "FormFlow couldn't reach the server. Check the connection; saving will try again.",
}

export type SaveStatus =
  /** Nothing is saved: preview mode, without a database. */
  | { state: "off" }
  /** The server has the draft as shown; `at` is when this page last saved it. */
  | { state: "saved"; at: number | null }
  /** Changes wait for a pause in typing. */
  | { state: "waiting" }
  /** The draft has problems that stop it from saving, such as a question with no title. */
  | { state: "blocked" }
  | { state: "saving" }
  /** The last save failed and will be tried again. */
  | { state: "retrying"; error: FormError }
  /** The server refused this draft; editing it tries again. */
  | { state: "rejected"; error: FormError }
  /** Someone saved the draft elsewhere since this page last did: saving waits until one version is chosen. */
  | { state: "conflict"; error: FormError }
  /** Saving has stopped until the page is reloaded, such as after the draft was published elsewhere. */
  | { state: "stopped"; error: FormError }

type Phase =
  | { name: "idle" }
  | { name: "saving" }
  | { name: "retrying"; error: FormError }
  | { name: "rejected"; error: FormError; definition: FormDefinition }
  | { name: "conflict"; error: FormError }
  | { name: "stopped"; error: FormError }

/** The draft as saved elsewhere, loaded after a conflict. */
export interface LatestDraft {
  revision: number
  definition: FormDefinition
}

export interface Autosave {
  status: SaveStatus
  /** The page has changes the server doesn't have yet. */
  unsaved: boolean
  /** After a failure, tries again now rather than after the wait. */
  retryNow: () => void
  /** Saves now rather than after a pause in typing, if there's anything to save. */
  saveNow: () => void
  /**
   * Ends a conflict. `latest` is the draft as saved elsewhere: the page has
   * either taken it on (so nothing needs saving) or, with `keepThisPage`,
   * saves its own draft over it straight away.
   */
  resolveConflict: (latest: LatestDraft, keepThisPage: boolean) => void
}

/**
 * Saves the draft a moment after each change, one save at a time. Each save
 * names the revision it started from, so a change made elsewhere (another tab,
 * another administrator) is never overwritten unseen: saving pauses until the
 * administrator chooses which version to keep.
 */
export function useAutosave({
  enabled,
  versionId,
  initialRevision,
  definition,
  canSave,
}: {
  /** False in preview mode, where nothing is saved. */
  enabled: boolean
  versionId: string | null
  initialRevision: number
  definition: FormDefinition
  /** False while the draft has problems that would stop the save. */
  canSave: boolean
}): Autosave {
  // The draft as the server has it. Each edit makes a new draft object, so
  // comparing objects says whether there's anything to save without turning a
  // large form into JSON on every keystroke; undoing back to it counts as saved.
  const [saved, setSaved] = useState(definition)
  const savedJson = useRef<{ of: FormDefinition; json: string } | null>(null)
  const [revision, setRevision] = useState(initialRevision)
  const [phase, setPhase] = useState<Phase>({ name: "idle" })
  const [failures, setFailures] = useState(0)
  const [savedAt, setSavedAt] = useState<number | null>(null)
  const [rushed, setRushed] = useState(false)

  const unsaved = definition !== saved
  const ready = phase.name === "idle" || (phase.name === "rejected" && phase.definition !== definition)

  const save = useEffectEvent(async () => {
    setRushed(false)
    if (!versionId) return
    const sent = definition
    const json = JSON.stringify(sent)
    const before = savedJson.current?.of === saved ? savedJson.current.json : JSON.stringify(saved)
    if (json === before) {
      // Changed and changed back: the server has this already.
      savedJson.current = { of: sent, json }
      setSaved(sent)
      return
    }

    setPhase({ name: "saving" })
    let result: Awaited<ReturnType<typeof saveFormDraft>>
    try {
      result = await saveFormDraft({ versionId, revision, definition: sent })
    } catch {
      result = { ok: false, error: UNREACHABLE }
    }
    if (result.ok) {
      savedJson.current = { of: sent, json }
      setSaved(sent)
      setRevision(result.data.revision)
      setSavedAt(Date.now())
      setFailures(0)
      setPhase({ name: "idle" })
    } else if (result.error.code === "stale_revision") {
      setPhase({ name: "conflict", error: result.error })
    } else if (STOPPING.has(result.error.code)) {
      setPhase({ name: "stopped", error: result.error })
    } else if (result.error.code === "invalid") {
      setPhase({ name: "rejected", error: result.error, definition: sent })
    } else {
      setFailures((n) => n + 1)
      setPhase({ name: "retrying", error: result.error })
    }
  })

  // Save once the draft has been still for a moment, or at once when asked. Each change restarts the wait.
  useEffect(() => {
    if (!enabled || !unsaved || !canSave || !ready) return
    const timer = setTimeout(() => void save(), rushed ? 0 : QUIET_MS)
    return () => clearTimeout(timer)
  }, [enabled, unsaved, canSave, ready, definition, rushed])

  // After a failure, wait longer each time, then try again.
  useEffect(() => {
    if (phase.name !== "retrying") return
    const timer = setTimeout(
      () => setPhase({ name: "idle" }),
      RETRY_MS[Math.min(failures - 1, RETRY_MS.length - 1)] ?? RETRY_MS[0],
    )
    return () => clearTimeout(timer)
  }, [phase, failures])

  // The browser asks before closing the page while changes aren't saved.
  const atRisk = unsaved || phase.name === "saving"
  useEffect(() => {
    if (!atRisk) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [atRisk])

  // Leaving for another page of the app sends the last changes on their way.
  const saveOnLeave = useEffectEvent(() => {
    if (enabled && versionId && unsaved && canSave && ready) {
      void saveFormDraft({ versionId, revision, definition }).catch(() => undefined)
    }
  })
  useEffect(() => () => saveOnLeave(), [])

  let status: SaveStatus
  if (!enabled) status = { state: "off" }
  else if (phase.name === "stopped") status = { state: "stopped", error: phase.error }
  else if (phase.name === "conflict") status = { state: "conflict", error: phase.error }
  else if (phase.name === "saving") status = { state: "saving" }
  else if (phase.name === "retrying") status = { state: "retrying", error: phase.error }
  else if (phase.name === "rejected" && !ready) status = { state: "rejected", error: phase.error }
  else if (!unsaved) status = { state: "saved", at: savedAt }
  else if (!canSave) status = { state: "blocked" }
  else status = { state: "waiting" }

  return {
    status,
    unsaved,
    retryNow: () => setPhase({ name: "idle" }),
    saveNow: () => {
      if (!enabled || !unsaved) return
      setRushed(true)
      if (phase.name === "retrying") setPhase({ name: "idle" })
    },
    resolveConflict: (latest, keepThisPage) => {
      savedJson.current = null
      setSaved(latest.definition)
      setRevision(latest.revision)
      setFailures(0)
      setRushed(keepThisPage)
      setPhase({ name: "idle" })
    },
  }
}
