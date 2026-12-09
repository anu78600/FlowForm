"use client"

import { useEffect, useEffectEvent, useMemo, useState } from "react"

import type { FormDefinition } from "@/lib/forms/definition"
import type { FormError, FormErrorCode } from "@/lib/forms/errors"
import { saveFormDraft } from "@/server/actions/forms"

/** After one of these, saving again can't help until the page is reloaded. */
const STOPPING: ReadonlySet<FormErrorCode> = new Set([
  "stale_revision",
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
  /** Saving has stopped until the page is reloaded, such as after a change made in another tab. */
  | { state: "stopped"; error: FormError }

type Phase =
  | { name: "idle" }
  | { name: "saving" }
  | { name: "retrying"; error: FormError }
  | { name: "rejected"; error: FormError; json: string }
  | { name: "stopped"; error: FormError }

/**
 * Saves the draft a moment after each change, one save at a time. Each save
 * names the revision it started from, so a change made elsewhere (another tab,
 * another administrator) is never overwritten: saving stops and says so.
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
}): { status: SaveStatus; unsaved: boolean; retryNow: () => void } {
  const json = useMemo(() => JSON.stringify(definition), [definition])
  const [savedJson, setSavedJson] = useState(json)
  const [revision, setRevision] = useState(initialRevision)
  const [phase, setPhase] = useState<Phase>({ name: "idle" })
  const [failures, setFailures] = useState(0)
  const [savedAt, setSavedAt] = useState<number | null>(null)

  const unsaved = json !== savedJson
  const ready = phase.name === "idle" || (phase.name === "rejected" && phase.json !== json)

  const save = useEffectEvent(async () => {
    if (!versionId) return
    const sentJson = json
    setPhase({ name: "saving" })
    let result: Awaited<ReturnType<typeof saveFormDraft>>
    try {
      result = await saveFormDraft({ versionId, revision, definition })
    } catch {
      result = { ok: false, error: UNREACHABLE }
    }
    if (result.ok) {
      setRevision(result.data.revision)
      setSavedJson(sentJson)
      setSavedAt(Date.now())
      setFailures(0)
      setPhase({ name: "idle" })
    } else if (STOPPING.has(result.error.code)) {
      setPhase({ name: "stopped", error: result.error })
    } else if (result.error.code === "invalid") {
      setPhase({ name: "rejected", error: result.error, json: sentJson })
    } else {
      setFailures((n) => n + 1)
      setPhase({ name: "retrying", error: result.error })
    }
  })

  // Save once the draft has been still for a moment. Each change restarts the wait.
  useEffect(() => {
    if (!enabled || !unsaved || !canSave || !ready) return
    const timer = setTimeout(() => void save(), QUIET_MS)
    return () => clearTimeout(timer)
  }, [enabled, unsaved, canSave, ready, json])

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
  else if (phase.name === "saving") status = { state: "saving" }
  else if (phase.name === "retrying") status = { state: "retrying", error: phase.error }
  else if (phase.name === "rejected" && !ready) status = { state: "rejected", error: phase.error }
  else if (!unsaved) status = { state: "saved", at: savedAt }
  else if (!canSave) status = { state: "blocked" }
  else status = { state: "waiting" }

  return { status, unsaved, retryNow: () => setPhase({ name: "idle" }) }
}
