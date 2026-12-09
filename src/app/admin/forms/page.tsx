import { FileText, Plus } from "lucide-react"
import type { Metadata } from "next"
import { Suspense } from "react"

import { ModulePending } from "@/components/feedback/module-pending"
import { CardSkeleton } from "@/components/feedback/skeletons"
import { PageHeader } from "@/components/layout/page-header"
import { Button } from "@/components/ui/button"
import { requireAdmin } from "@/server/auth"
import { countRows } from "@/server/queries/counts"

export const metadata: Metadata = { title: "Forms" }

export default function FormsPage() {
  return (
    <>
      <PageHeader
        title="Forms"
        description="Build forms and surveys, publish them, and share them by link, QR code or embed code."
      />
      <Suspense fallback={<CardSkeleton />}>
        <FormsContent />
      </Suspense>
    </>
  )
}

async function FormsContent() {
  const admin = await requireAdmin()
  const existing = admin.status === "admin" ? await countRows(admin, "forms") : null

  return (
    <ModulePending
      icon={FileText}
      emptyTitle="No forms yet"
      noun={["form", "forms"]}
      existing={existing}
      description="Build a form or survey from any of the question types, publish it, and keep improving it in new versions without disturbing the live one."
      action={
        <Button disabled>
          <Plus data-icon="inline-start" aria-hidden />
          Create form
        </Button>
      }
      phase={3}
      phaseText="The form list and builder arrive with the form builder"
    />
  )
}
