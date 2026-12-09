import { Download, Inbox } from "lucide-react"
import type { Metadata } from "next"
import { Suspense } from "react"

import { ModulePending } from "@/components/feedback/module-pending"
import { CardSkeleton } from "@/components/feedback/skeletons"
import { PageHeader } from "@/components/layout/page-header"
import { Button } from "@/components/ui/button"
import { requireAdmin } from "@/server/auth"
import { countRows } from "@/server/queries/counts"

export const metadata: Metadata = { title: "Responses" }

export default function ResponsesPage() {
  return (
    <>
      <PageHeader
        title="Responses"
        description="Every submitted report across all forms: search, filter, review, correct and export."
      />
      <Suspense fallback={<CardSkeleton />}>
        <ResponsesContent />
      </Suspense>
    </>
  )
}

async function ResponsesContent() {
  const admin = await requireAdmin()
  const existing = admin.status === "admin" ? await countRows(admin, "submissions") : null

  return (
    <ModulePending
      icon={Inbox}
      emptyTitle="No responses yet"
      noun={["response", "responses"]}
      existing={existing}
      description="Reports appear here as in-charges submit them, one per site per week, each with a reference number such as FF-7K2Q-X9MD."
      action={
        <Button variant="outline" disabled>
          <Download data-icon="inline-start" aria-hidden />
          Export to Excel
        </Button>
      }
      phase={7}
      phaseText="Respondents can submit from Phase 5; this table, review and exports arrive with responses and exports"
    />
  )
}
