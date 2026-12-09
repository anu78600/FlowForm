import { ChevronLeft, ChevronRight, SearchX } from "lucide-react"
import Link from "next/link"

import { EmptyState } from "@/components/feedback/empty-state"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { formatDateTime, isoString, type RegionalSettings } from "@/lib/dates"
import {
  FORM_LIST_PAGE_SIZE,
  FORM_LIST_TABS,
  formListHref,
  type FormCategory,
  type FormList,
  type FormListItem,
  type FormListParams,
  type FormListTab,
} from "@/lib/forms/list"

import { FormActionsMenu } from "./form-actions-menu"
import { FormStatusBadge } from "./form-status-badge"
import { FormsListNavigation, FormsListResults, FormsToolbar } from "./forms-toolbar"

const TAB_LABELS: Record<FormListTab, string> = {
  all: "All",
  published: "Published",
  draft: "Drafts",
  closed: "Closed",
  archived: "Archived",
}

/** What an empty tab says when nothing else narrows the list. */
const EMPTY_TABS: Record<Exclude<FormListTab, "all">, { title: string; description: string }> = {
  published: { title: "No published forms", description: "Forms appear here once they're published." },
  draft: { title: "No drafts", description: "New forms, and forms taken offline with Unpublish, appear here." },
  closed: { title: "No closed forms", description: "Forms you close appear here, with their responses kept." },
  archived: {
    title: "No archived forms",
    description: "Forms you archive appear here, out of the way, until you restore them.",
  },
}

/** The forms list: status tabs with counts, search, filters and sorting, the table, and pages. */
export function FormsList({
  params,
  list,
  categories,
  region,
}: {
  params: FormListParams
  list: FormList
  categories: FormCategory[]
  region: RegionalSettings
}) {
  return (
    <FormsListNavigation>
      <div className="flex flex-col gap-4">
        <StatusTabs params={params} counts={list.counts} />
        <FormsToolbar params={params} categories={categories} />
        <FormsListResults>
          {list.forms.length > 0 ? (
            <FormsTable forms={list.forms} region={region} />
          ) : (
            <NoResults params={params} total={list.total} />
          )}
          <Pages params={params} total={list.total} shown={list.forms.length} />
        </FormsListResults>
      </div>
    </FormsListNavigation>
  )
}

function StatusTabs({ params, counts }: { params: FormListParams; counts: FormList["counts"] }) {
  return (
    <nav aria-label="Forms by status" className="border-b border-border">
      <ul className="-mb-px flex gap-6 overflow-x-auto">
        {FORM_LIST_TABS.map((tab) => (
          <li key={tab} className="shrink-0">
            <Link
              href={formListHref(params, { tab })}
              aria-current={params.tab === tab ? "page" : undefined}
              className="relative inline-flex h-10 items-center gap-2 px-0.5 text-sm font-medium text-muted-foreground transition-colors after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:rounded-full after:bg-primary after:opacity-0 after:transition-opacity hover:text-foreground aria-[current=page]:text-foreground aria-[current=page]:after:opacity-100"
            >
              {TAB_LABELS[tab]}
              <span className="min-w-5 rounded-full bg-muted px-1.5 text-center text-xs leading-5 text-text-secondary tabular-nums">
                {counts[tab]}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}

function FormsTable({ forms, region }: { forms: FormListItem[]; region: RegionalSettings }) {
  const number = new Intl.NumberFormat(region.locale)
  return (
    <div className="overflow-hidden rounded-lg bg-card shadow-xs ring-1 ring-border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Form</TableHead>
            <TableHead className="hidden w-40 sm:table-cell">Status</TableHead>
            <TableHead className="hidden w-28 text-right md:table-cell">Questions</TableHead>
            <TableHead className="hidden w-28 text-right md:table-cell">Responses</TableHead>
            <TableHead className="hidden w-44 lg:table-cell">Last edited</TableHead>
            <TableHead className="w-14">
              <span className="sr-only">Actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {forms.map((form) => (
            <TableRow key={form.id}>
              <TableCell className="max-w-0 whitespace-normal">
                <Link
                  href={`/admin/forms/${form.id}`}
                  className="block truncate font-medium text-foreground underline-offset-4 hover:underline"
                >
                  {form.title}
                </Link>
                <div className="mt-0.5 flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
                  <span className="truncate">/forms/{form.slug}</span>
                  {form.category ? (
                    <>
                      <span aria-hidden>·</span>
                      <span className="shrink-0">{form.category.name}</span>
                    </>
                  ) : null}
                </div>
                {/* On a phone the status sits under the title, so the title keeps the width. */}
                <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground sm:hidden">
                  <FormStatusBadge status={form.status} />
                  {form.hasUnpublishedChanges ? <span>Unpublished changes</span> : null}
                  <span>
                    {number.format(form.responseCount)} {form.responseCount === 1 ? "response" : "responses"}
                  </span>
                </div>
              </TableCell>
              <TableCell className="hidden whitespace-normal sm:table-cell">
                <FormStatusBadge status={form.status} />
                {form.hasUnpublishedChanges ? (
                  <div className="mt-1 text-xs text-muted-foreground">Unpublished changes</div>
                ) : null}
              </TableCell>
              <TableCell className="hidden text-right tabular-nums md:table-cell">
                {number.format(form.questionCount)}
              </TableCell>
              <TableCell className="hidden text-right tabular-nums md:table-cell">
                {number.format(form.responseCount)}
              </TableCell>
              <TableCell className="hidden text-text-secondary tabular-nums lg:table-cell">
                <time dateTime={isoString(form.updatedAt)}>{formatDateTime(form.updatedAt, region)}</time>
              </TableCell>
              <TableCell className="text-right">
                <FormActionsMenu
                  form={{
                    id: form.id,
                    title: form.title,
                    status: form.status,
                    hasLiveVersion: form.liveVersionNumber !== null,
                  }}
                />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

function NoResults({ params, total }: { params: FormListParams; total: number }) {
  const card = "rounded-lg bg-card shadow-xs ring-1 ring-border"
  if (total > 0) {
    // An address past the last page.
    return (
      <EmptyState
        className={card}
        icon={SearchX}
        title="This page is empty"
        description="There are fewer forms than this page needs."
        action={
          <Button asChild variant="outline">
            <Link href={formListHref(params, { page: 1 })}>Go to the first page</Link>
          </Button>
        }
      />
    )
  }
  if (!params.q && !params.category && params.tab !== "all") {
    const { title, description } = EMPTY_TABS[params.tab]
    return <EmptyState className={card} icon={SearchX} title={title} description={description} />
  }
  return (
    <EmptyState
      className={card}
      icon={SearchX}
      title="No forms match"
      description={
        params.q ? (
          <>Nothing matches “{params.q}” here. Try other words, or clear the search and filters.</>
        ) : (
          "No forms are in this category here."
        )
      }
      action={
        <Button asChild variant="outline">
          <Link href={formListHref(params, { q: "", tab: "all", category: null })}>Clear search and filters</Link>
        </Button>
      }
    />
  )
}

function Pages({ params, total, shown }: { params: FormListParams; total: number; shown: number }) {
  if (shown === 0) return null
  const pages = Math.ceil(total / FORM_LIST_PAGE_SIZE)
  const from = (params.page - 1) * FORM_LIST_PAGE_SIZE + 1
  const to = from + shown - 1
  return (
    <nav
      aria-label="Pages of forms"
      className="mt-3 flex flex-wrap items-center justify-between gap-3 text-sm text-text-secondary"
    >
      <p className="tabular-nums">
        {pages > 1 ? `${from}–${to} of ${total} forms` : `${total} ${total === 1 ? "form" : "forms"}`}
      </p>
      {pages > 1 ? (
        <div className="flex items-center gap-2">
          {params.page > 1 ? (
            <Button asChild variant="outline" size="sm">
              <Link href={formListHref(params, { page: params.page - 1 })} rel="prev">
                <ChevronLeft data-icon="inline-start" aria-hidden />
                Previous
              </Link>
            </Button>
          ) : (
            <Button variant="outline" size="sm" disabled>
              <ChevronLeft data-icon="inline-start" aria-hidden />
              Previous
            </Button>
          )}
          {params.page < pages ? (
            <Button asChild variant="outline" size="sm">
              <Link href={formListHref(params, { page: params.page + 1 })} rel="next">
                Next
                <ChevronRight data-icon="inline-end" aria-hidden />
              </Link>
            </Button>
          ) : (
            <Button variant="outline" size="sm" disabled>
              Next
              <ChevronRight data-icon="inline-end" aria-hidden />
            </Button>
          )}
        </div>
      ) : null}
    </nav>
  )
}
