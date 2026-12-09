"use client"

import { ExternalLink, Loader2 } from "lucide-react"
import { useEffect, useMemo, useRef, useState } from "react"

import { Notice } from "@/components/feedback/notice"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import type { FormDefinition } from "@/lib/forms/definition"
import { describeChanges, summarizeChanges } from "@/lib/forms/diff"
import type { FormError, FormErrorCode } from "@/lib/forms/errors"
import { loadFormDraft, type LoadedDraft } from "@/server/actions/forms"

type Load = { state: "loading" } | { state: "loaded"; latest: LoadedDraft } | { state: "failed"; error: FormError }

const UNREACHABLE: FormError = {
  code: "failed",
  message: "FormFlow couldn't reach the server. Check the connection and try again.",
}

/** After one of these neither version can be saved here: the page has to be reloaded. */
const FINAL: ReadonlySet<FormErrorCode> = new Set(["not_a_draft", "form_archived", "not_found", "forbidden"])

/** The most differences listed; describeChanges already groups edits beyond a few. */
const LINES_SHOWN = 8

function Choice({
  versionId,
  current,
  onChoose,
}: {
  versionId: string
  current: FormDefinition
  onChoose: (latest: LoadedDraft, keepThisPage: boolean) => void
}) {
  const [load, setLoad] = useState<Load>({ state: "loading" })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let live = true
    loadFormDraft(versionId).then(
      (result) => {
        if (live)
          setLoad(result.ok ? { state: "loaded", latest: result.data } : { state: "failed", error: result.error })
      },
      () => {
        if (live) setLoad({ state: "failed", error: UNREACHABLE })
      },
    )
    return () => {
      live = false
    }
  }, [versionId, attempt])

  const latest = load.state === "loaded" ? load.latest : null
  const differences = useMemo(
    // Both are the same draft, so its questions are matched by ID: a key there can still follow its title.
    () => (latest ? describeChanges(summarizeChanges(latest.definition, current, { match: "id" })) : []),
    [latest, current],
  )

  if (load.state === "loading") {
    return (
      <p role="status" className="flex items-center gap-2 text-[0.8125rem] text-muted-foreground">
        <Loader2 className="size-4 animate-spin" aria-hidden />
        Loading the saved version…
      </p>
    )
  }

  if (load.state === "failed") {
    const { error } = load
    return (
      <>
        <Notice tone="danger" title="The saved version couldn't be loaded">
          <p>
            {error.message}
            {FINAL.has(error.code) ? " Reload the page to see the form as it is now." : ""}
          </p>
        </Notice>
        <DialogFooter>
          {error.code === "signed_out" ? (
            <Button asChild variant="outline">
              <a href="/login" target="_blank" rel="noreferrer">
                Sign in
                <ExternalLink data-icon="inline-end" aria-hidden />
                <span className="sr-only"> (opens a new tab)</span>
              </a>
            </Button>
          ) : null}
          {FINAL.has(error.code) ? (
            <Button type="button" onClick={() => window.location.reload()}>
              Reload
            </Button>
          ) : (
            <Button
              type="button"
              onClick={() => {
                setLoad({ state: "loading" })
                setAttempt((n) => n + 1)
              }}
            >
              Try again
            </Button>
          )}
        </DialogFooter>
      </>
    )
  }

  const same = differences.length === 1 && differences[0] === "No changes."
  return (
    <>
      <div className="rounded-md border border-border bg-muted/40 px-3.5 py-3">
        {same ? (
          <p className="text-[0.8125rem]">The saved version is the same as this page, so nothing is lost either way.</p>
        ) : (
          <>
            <p className="text-[0.8125rem] font-medium">What this page changes, compared with the saved version</p>
            <ul className="mt-1.5 ml-4 list-disc space-y-0.5 text-[0.8125rem] text-text-secondary">
              {differences.slice(0, LINES_SHOWN).map((line, index) => (
                <li key={index}>{line}</li>
              ))}
            </ul>
            {differences.length > LINES_SHOWN ? (
              <p className="mt-1 text-xs text-muted-foreground">And {differences.length - LINES_SHOWN} more.</p>
            ) : null}
          </>
        )}
      </div>
      <ul className="flex flex-col gap-1.5 text-[0.8125rem] text-text-secondary">
        <li>
          <span className="font-medium text-foreground">Keep this page&apos;s version</span> saves it over the other
          one.
        </li>
        <li>
          <span className="font-medium text-foreground">Use the saved version</span> replaces this page with it. The
          changes here that weren&apos;t saved are lost, and undo starts again.
        </li>
      </ul>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => latest && onChoose(latest, false)}>
          Use the saved version
        </Button>
        <Button type="button" onClick={() => latest && onChoose(latest, true)}>
          Keep this page&apos;s version
        </Button>
      </DialogFooter>
    </>
  )
}

/**
 * After a save conflict: someone saved the draft from another tab or device
 * since this page last did. Loads that version, says how this page differs,
 * and lets the administrator keep one or the other. Nothing is overwritten
 * until they choose.
 */
export function ConflictDialog({
  open,
  onOpenChange,
  versionId,
  current,
  onChoose,
  onChosenFocus,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  versionId: string
  /** The draft on this page. */
  current: FormDefinition
  onChoose: (latest: LoadedDraft, keepThisPage: boolean) => void
  /** Where focus goes after a choice, as the button that opened the dialog goes away. */
  onChosenFocus: () => void
}) {
  const chosen = useRef(false)
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg"
        onOpenAutoFocus={() => {
          chosen.current = false
        }}
        onCloseAutoFocus={(event) => {
          if (!chosen.current) return
          event.preventDefault()
          onChosenFocus()
        }}
      >
        <DialogHeader>
          <DialogTitle>Choose which version to keep</DialogTitle>
          <DialogDescription>
            This draft was saved from another tab or device since this page last opened or saved it, so the changes made
            here since then haven&apos;t been saved.
          </DialogDescription>
        </DialogHeader>
        <Choice
          versionId={versionId}
          current={current}
          onChoose={(latest, keepThisPage) => {
            chosen.current = true
            onChoose(latest, keepThisPage)
          }}
        />
      </DialogContent>
    </Dialog>
  )
}
