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
        description="Questionnaires and weekly site reports: build them, publish them and share them with your in-charges."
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
      description="Create a questionnaire from 16 question types, publish it as version 1, and edit later versions without disturbing the live one."
      action={
        <Button disabled>
          <Plus data-icon="inline-start" aria-hidden />
          Create form
        </Button>
      }
      phase={2}
      phaseText="The form list and builder arrive with the form builder"
    />
  )
}
