"use client"

import { PencilLine } from "lucide-react"
import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"

import { Notice } from "@/components/feedback/notice"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { openFormDraft } from "@/server/actions/forms"

/** Makes a new draft from the live version, then shows it in the builder. */
export function StartDraftButton({ formId }: { formId: string }) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  return (
    <div className="flex flex-col items-center gap-3">
      <Button
        type="button"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            setError(null)
            const result = await openFormDraft(formId)
            if (!result.ok) {
              setError(result.error.message)
              return
            }
            router.refresh()
          })
        }
      >
        {pending ? <Spinner data-icon="inline-start" /> : <PencilLine data-icon="inline-start" aria-hidden />}
        Start a new draft
      </Button>
      {error ? (
        <Notice tone="danger" className="max-w-md text-left">
          {error}
        </Notice>
      ) : null}
    </div>
  )
}
