import { FileText, Plus } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"

import { EmptyState } from "@/components/feedback/empty-state"
import { TableSkeleton } from "@/components/feedback/skeletons"
import { FormsList } from "@/components/forms/forms-list"
import { PageHeader } from "@/components/layout/page-header"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { parseFormListParams } from "@/lib/forms/list"
import { requireAdmin } from "@/server/auth"
import { listCategories, listForms } from "@/server/queries/forms"
import { getSettings } from "@/server/queries/settings"

export const metadata: Metadata = { title: "Forms" }

export default function FormsPage({ searchParams }: PageProps<"/admin/forms">) {
  return (
    <>
      <PageHeader
        title="Forms"
        description="Build forms and surveys, publish them, and keep improving them in new versions without disturbing the live one."
        actions={
          <Button asChild>
            <Link href="/admin/forms/create">
              <Plus data-icon="inline-start" aria-hidden />
              Create form
            </Link>
          </Button>
        }
      />
      <Suspense fallback={<FormsListSkeleton />}>
        <FormsContent searchParams={searchParams} />
      </Suspense>
    </>
  )
}

async function FormsContent({ searchParams }: { searchParams: PageProps<"/admin/forms">["searchParams"] }) {
  const admin = await requireAdmin()
  const card = "rounded-lg bg-card shadow-xs ring-1 ring-border"

  if (admin.status === "preview") {
    return (
      <EmptyState
        className={card}
        icon={FileText}
        title="No forms in preview mode"
        description="Forms are kept in the database, which isn't connected yet. Once it is, your forms are listed here with their status, questions and responses. Meanwhile you can try the builder: everything works except saving."
        action={
          <Button asChild variant="outline">
            <Link href="/admin/forms/try">Try the builder</Link>
          </Button>
        }
      />
    )
  }

  const params = parseFormListParams(await searchParams)
  const [list, categories, settings] = await Promise.all([
    listForms(admin, params),
    listCategories(admin),
    getSettings(admin),
  ])

  if (list.counts.all + list.counts.archived === 0) {
    return (
      <EmptyState
        className={card}
        icon={FileText}
        title="No forms yet"
        description="Build a form or survey from any of the question types, publish it, and share it by link or QR code."
        action={
          <Button asChild>
            <Link href="/admin/forms/create">
              <Plus data-icon="inline-start" aria-hidden />
              Create form
            </Link>
          </Button>
        }
      />
    )
  }

  return (
    <FormsList
      params={params}
      list={list}
      categories={categories}
      region={{ timezone: settings.timezone, locale: settings.locale }}
    />
  )
}

function FormsListSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Loading">
      <div className="flex h-10 items-end gap-6 border-b border-border pb-2.5">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-4 w-20" />
        ))}
      </div>
      <div className="flex flex-col gap-3 sm:flex-row">
        <Skeleton className="h-9 w-full sm:max-w-sm" />
        <Skeleton className="h-9 w-full sm:ml-auto sm:w-44" />
      </div>
      <TableSkeleton rows={6} columns={5} />
    </div>
  )
}
