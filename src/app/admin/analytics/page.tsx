import { ChartColumn } from "lucide-react"
import type { Metadata } from "next"
import { Suspense } from "react"

import { ModulePending } from "@/components/feedback/module-pending"
import { CardSkeleton } from "@/components/feedback/skeletons"
import { PageHeader } from "@/components/layout/page-header"
import { requireAdmin } from "@/server/auth"

export const metadata: Metadata = { title: "Analytics" }

export default function AnalyticsPage() {
  return (
    <>
      <PageHeader
        title="Analytics"
        description="A chart for every question, response trends over time, and dashboards for recurring reports."
      />
      <Suspense fallback={<CardSkeleton />}>
        <AnalyticsContent />
      </Suspense>
    </>
  )
}

async function AnalyticsContent() {
  await requireAdmin()
  return (
    <ModulePending
      icon={ChartColumn}
      emptyTitle="Nothing to analyse yet"
      noun={["response", "responses"]}
      existing={null}
      description="Once responses come in, every question gets the chart that suits it, with filters, drill-down to the responses behind it, and a table view of every chart."
      phase={8}
      phaseText="Charts arrive with analytics and dashboards"
    />
  )
}
