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
        description="Every response to every form: search, filter, review and export to Excel or CSV."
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
      description={
        <>
          Responses appear here as people submit them, each with its own reference number, such as{" "}
          <span className="code-id">FF-7K2Q-X9MD</span>.
        </>
      }
      action={
        <Button variant="outline" disabled>
          <Download data-icon="inline-start" aria-hidden />
          Export to Excel
        </Button>
      }
      phase={7}
      phaseText="Forms take responses from Phase 5; this table, review and exports follow with responses and exports"
    />
  )
}
