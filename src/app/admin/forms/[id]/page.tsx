import { FileText } from "lucide-react"
import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { Suspense } from "react"

import { EmptyState } from "@/components/feedback/empty-state"
import { CardSkeleton } from "@/components/feedback/skeletons"
import { FormOverviewView } from "@/components/forms/form-overview"
import { PageHeader } from "@/components/layout/page-header"
import { Skeleton } from "@/components/ui/skeleton"
import { requireAdmin } from "@/server/auth"
import { getFormOverview } from "@/server/queries/forms"
import { getSettings } from "@/server/queries/settings"

export const metadata: Metadata = { title: "Form" }

export default function FormOverviewPage({ params }: PageProps<"/admin/forms/[id]">) {
  return (
    <Suspense fallback={<FormOverviewSkeleton />}>
      <FormOverviewContent params={params} />
    </Suspense>
  )
}

async function FormOverviewContent({ params }: { params: PageProps<"/admin/forms/[id]">["params"] }) {
  const admin = await requireAdmin()
  if (admin.status === "preview") {
    return (
      <>
        <PageHeader title="Form" />
        <EmptyState
          className="rounded-lg bg-card shadow-xs ring-1 ring-border"
          icon={FileText}
          title="No forms in preview mode"
          description="Forms are kept in the database, which isn't connected yet."
        />
      </>
    )
  }

  const { id } = await params
  const [form, settings] = await Promise.all([getFormOverview(admin, id), getSettings(admin)])
  if (!form) notFound()
  return <FormOverviewView form={form} region={{ timezone: settings.timezone, locale: settings.locale }} />
}

function FormOverviewSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <div className="mb-8 flex flex-col gap-3">
        <Skeleton className="h-7 w-72 max-w-full" />
        <Skeleton className="h-5 w-96 max-w-full" />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-28 rounded-lg sm:h-32" />
        ))}
      </div>
      <div className="mt-6">
        <CardSkeleton rows={3} />
      </div>
    </div>
  )
}
