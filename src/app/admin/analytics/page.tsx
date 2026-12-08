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
        description="Completion, progress and issues by site, in-charge and week, as simple or contract-value-weighted averages."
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
      noun={["report", "reports"]}
      existing={null}
      description="Once weekly reports come in, this page shows completion trends, the spread of progress across sites, the lowest ten sites and the most common issues, each with a table view."
      phase={6}
      phaseText="Charts arrive with the dashboard and analytics"
    />
  )
}
