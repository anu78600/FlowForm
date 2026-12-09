import { CalendarRange, Plus } from "lucide-react"
import type { Metadata } from "next"
import { Suspense } from "react"

import { ModulePending } from "@/components/feedback/module-pending"
import { CardSkeleton } from "@/components/feedback/skeletons"
import { PageHeader } from "@/components/layout/page-header"
import { Button } from "@/components/ui/button"
import { requireAdmin } from "@/server/auth"
import { countRows } from "@/server/queries/counts"

export const metadata: Metadata = { title: "Reporting periods" }

export default function PeriodsPage() {
  return (
    <>
      <PageHeader
        title="Reporting periods"
        description="The weeks (or months) that reports belong to: when each opens, its deadline and its late window."
      />
      <Suspense fallback={<CardSkeleton />}>
        <PeriodsContent />
      </Suspense>
    </>
  )
}

async function PeriodsContent() {
  const admin = await requireAdmin()
  const existing = admin.status === "admin" ? await countRows(admin, "reporting_periods") : null

  return (
    <ModulePending
      icon={CalendarRange}
      emptyTitle="No reporting periods yet"
      noun={["reporting period", "reporting periods"]}
      existing={existing}
      description="Create a cycle, such as weekly, and generate its periods in one step. By default each opens on Monday, is due on Sunday at 23:59, and accepts late reports until Tuesday at 12:00."
      action={
        <Button disabled>
          <Plus data-icon="inline-start" aria-hidden />
          Create reporting cycle
        </Button>
      }
      phase={6}
      phaseText="Reporting cycles arrive with recurring reports"
    />
  )
}
