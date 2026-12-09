"use client"

import {
  Archive,
  ArchiveRestore,
  Copy,
  Ellipsis,
  EyeOff,
  FileText,
  Lock,
  LockOpen,
  Radio,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"
import { toast } from "sonner"

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Spinner } from "@/components/ui/spinner"
import { statusMoves, type StatusMove, type StatusMoveId } from "@/lib/forms/status"
import type { FormStatus } from "@/lib/forms/stored"
import { duplicateForm, setFormStatus } from "@/server/actions/forms"

const MOVE_ICONS: Record<StatusMoveId, LucideIcon> = {
  close: Lock,
  unpublish: EyeOff,
  reopen: LockOpen,
  republish: Radio,
  archive: Archive,
  restore: ArchiveRestore,
}

export interface FormActionsTarget {
  id: string
  title: string
  status: FormStatus
  /** Whether a version went live before, so an unpublished form can be published again. */
  hasLiveVersion: boolean
}

/**
 * A form's actions: open, duplicate, and the status changes its status
 * allows, each confirmed in a dialog that names the form and the consequence.
 * The server action checks access and the database checks the move again.
 */
export function FormActionsMenu({
  form,
  trigger = "icon",
}: {
  form: FormActionsTarget
  /** "icon" for a row in the list; "button" for the form's own page, where opening it isn't offered. */
  trigger?: "icon" | "button"
}) {
  const router = useRouter()
  const [move, setMove] = useState<StatusMove | null>(null)
  const [pending, startTransition] = useTransition()

  function duplicate() {
    startTransition(async () => {
      const result = await duplicateForm(form.id)
      if (!result.ok) {
        toast.error(result.error.message)
        return
      }
      const { formId, title } = result.data
      toast.success(`Copied as “${title}”.`, {
        action: { label: "Open", onClick: () => router.push(`/admin/forms/${formId}`) },
      })
    })
  }

  function confirm(chosen: StatusMove) {
    startTransition(async () => {
      const result = await setFormStatus(form.id, chosen.to)
      if (!result.ok) {
        toast.error(result.error.message)
        return
      }
      setMove(null)
      toast.success(chosen.done(form.title))
    })
  }

  const moves = statusMoves(form.status, form.hasLiveVersion)

  return (
    <>
      {/* Not modal, so the confirmation can take focus as the menu closes. */}
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          {trigger === "icon" ? (
            <Button variant="ghost" size="icon-sm" aria-label={`Actions for “${form.title}”`} disabled={pending}>
              {pending ? <Spinner /> : <Ellipsis aria-hidden />}
            </Button>
          ) : (
            <Button variant="outline" disabled={pending}>
              {pending ? <Spinner data-icon="inline-start" /> : <Ellipsis data-icon="inline-start" aria-hidden />}
              More actions
            </Button>
          )}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-48">
          {trigger === "icon" ? (
            <DropdownMenuItem asChild>
              <Link href={`/admin/forms/${form.id}`}>
                <FileText aria-hidden />
                Open
              </Link>
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuItem onSelect={duplicate}>
            <Copy aria-hidden />
            Duplicate
          </DropdownMenuItem>
          {moves.length > 0 ? <DropdownMenuSeparator /> : null}
          {moves.map((option) => {
            const Icon = MOVE_ICONS[option.id]
            return (
              <DropdownMenuItem key={option.id} onSelect={() => setMove(option)}>
                <Icon aria-hidden />
                {option.label}…
              </DropdownMenuItem>
            )
          })}
        </DropdownMenuContent>
      </DropdownMenu>

      <AlertDialog open={move !== null} onOpenChange={(open) => (!open && !pending ? setMove(null) : undefined)}>
        <AlertDialogContent>
          {move ? (
            <>
              <AlertDialogHeader>
                {move.tone === "warning" ? (
                  <AlertDialogMedia className="size-10 rounded-lg bg-warning-bg text-warning">
                    <TriangleAlert className="size-5" aria-hidden />
                  </AlertDialogMedia>
                ) : null}
                <AlertDialogTitle>{move.title(form.title)}</AlertDialogTitle>
                <AlertDialogDescription>{move.description}</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
                <Button onClick={() => confirm(move)} disabled={pending}>
                  {pending ? <Spinner data-icon="inline-start" /> : null}
                  {move.label}
                </Button>
              </AlertDialogFooter>
            </>
          ) : null}
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
