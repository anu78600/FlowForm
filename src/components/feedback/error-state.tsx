"use client"

import { RotateCw, TriangleAlert } from "lucide-react"
import { useEffect } from "react"

import { Button } from "@/components/ui/button"

/**
 * Shown by error boundaries. Production errors from the server arrive with a
 * generic message and a digest; the digest matches the server log entry, so it
 * is shown as a reference the user can pass on.
 */
export function ErrorState({
  error,
  retry,
  title = "Something went wrong",
  description = "This page could not be loaded. Try again. If it keeps happening, send the reference below to your administrator.",
}: {
  error: unknown
  retry?: () => void
  title?: string
  description?: string
}) {
  const digest = error instanceof Error && "digest" in error && typeof error.digest === "string" ? error.digest : null

  useEffect(() => {
    console.error(error)
  }, [error])

  return (
    <div role="alert" className="mx-auto flex max-w-md flex-col items-center px-6 py-16 text-center">
      <div className="mb-4 flex size-14 items-center justify-center rounded-full bg-danger-bg">
        <TriangleAlert className="size-7 text-danger" strokeWidth={1.75} aria-hidden />
      </div>
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="mt-2 text-sm text-text-secondary">{description}</p>
      {digest ? (
        <p className="mt-3 text-xs text-muted-foreground">
          Reference: <span className="code-id select-all">{digest}</span>
        </p>
      ) : null}
      {retry ? (
        <Button className="mt-6" variant="outline" onClick={() => retry()}>
          <RotateCw data-icon="inline-start" aria-hidden />
          Try again
        </Button>
      ) : null}
    </div>
  )
}
