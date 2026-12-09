import { History, Inbox, ListChecks, PencilLine, Radio, type LucideIcon } from "lucide-react"
import Link from "next/link"

import { Notice } from "@/components/feedback/notice"
import { FormActionsMenu } from "@/components/forms/form-actions-menu"
import { FormStatusBadge, VersionStatusBadge } from "@/components/forms/form-status-badge"
import { PageHeader } from "@/components/layout/page-header"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { formatDate, formatDateTime, isoString, type RegionalSettings } from "@/lib/dates"
import { liveVersion, type FormOverview, type FormVersionSummary } from "@/lib/forms/overview"

/**
 * A form's page: its header and actions, a notice when its state needs
 * explaining, its key figures and every version, newest first.
 */
export function FormOverviewView({ form, region }: { form: FormOverview; region: RegionalSettings }) {
  const live = liveVersion(form)
  const draft = form.versions.find((version) => version.status === "draft") ?? null

  return (
    <>
      <PageHeader
        title={form.title}
        description={
          <>
            {form.description ? <span className="mb-2 line-clamp-2">{form.description}</span> : null}
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
              <FormStatusBadge status={form.status} />
              <span className="code-id text-xs">/forms/{form.slug}</span>
              {form.category ? (
                <>
                  <span aria-hidden>·</span>
                  <span>{form.category.name}</span>
                </>
              ) : null}
              <span aria-hidden>·</span>
              <span>Created {formatDate(form.createdAt, region)}</span>
            </span>
          </>
        }
        actions={
          <>
            <FormActionsMenu
              trigger="button"
              form={{ id: form.id, title: form.title, status: form.status, hasLiveVersion: live !== null }}
            />
            {form.status === "archived" ? (
              <Button disabled title="Restore the form to edit it">
                <PencilLine data-icon="inline-start" aria-hidden />
                Edit form
              </Button>
            ) : (
              <Button asChild>
                <Link href={`/admin/forms/${form.id}/edit`}>
                  <PencilLine data-icon="inline-start" aria-hidden />
                  Edit form
                </Link>
              </Button>
            )}
          </>
        }
      />

      <div className="flex flex-col gap-6">
        <StatusNotice form={form} live={live} draft={draft} region={region} />
        <KeyFigures form={form} live={live} draft={draft} region={region} />
        <Versions form={form} region={region} />
      </div>
    </>
  )
}

interface FormState {
  form: FormOverview
  live: FormVersionSummary | null
  draft: FormVersionSummary | null
  region: RegionalSettings
}

function StatusNotice({ form, live, draft, region }: FormState) {
  switch (form.status) {
    case "archived":
      return (
        <Notice
          tone="warning"
          title={form.archivedAt ? `Archived on ${formatDate(form.archivedAt, region)}` : "Archived"}
        >
          Its link doesn&apos;t work, and it can&apos;t be edited until it&apos;s restored. Its responses are kept.
        </Notice>
      )
    case "closed":
      return (
        <Notice tone="warning" title={form.closedAt ? `Closed on ${formatDate(form.closedAt, region)}` : "Closed"}>
          People who open its link see that it has closed. Reopen it to accept responses again.
        </Notice>
      )
    case "draft":
      return live ? (
        <Notice tone="info" title="Unpublished">
          Its link doesn&apos;t work until it&apos;s published again. Version {live.versionNumber} is kept as it was.
        </Notice>
      ) : (
        <Notice tone="info" title="Not published yet">
          Add its questions in the builder, then publish it to get a link people can use.
        </Notice>
      )
    case "published":
      return draft && live ? (
        <Notice tone="info" title={`Version ${draft.versionNumber} is a draft`}>
          Its changes aren&apos;t live yet. People keep answering version {live.versionNumber} until the draft is
          published.
        </Notice>
      ) : null
  }
}

/** A dash for "nothing here", read out as "None". */
function NoValue() {
  return (
    <>
      <span aria-hidden>–</span>
      <span className="sr-only">None</span>
    </>
  )
}

function KeyFigures({ form, live, draft, region }: FormState) {
  const number = new Intl.NumberFormat(region.locale)
  const facts: { label: string; value: string | null; caption: string; icon: LucideIcon }[] = [
    {
      label: "Questions",
      value: number.format(form.questionCount),
      caption: draft ? `In the draft, version ${draft.versionNumber}` : "Not counting sections and text",
      icon: ListChecks,
    },
    {
      label: "Responses",
      value: number.format(form.responseCount),
      caption: form.lastResponseAt ? `Last on ${formatDateTime(form.lastResponseAt, region)}` : "None yet",
      icon: Inbox,
    },
    {
      label: "Published version",
      value: live ? `v${live.versionNumber}` : null,
      caption: live?.publishedAt ? `Published ${formatDate(live.publishedAt, region)}` : "Not published yet",
      icon: Radio,
    },
    {
      label: "Versions",
      value: number.format(form.versions.length),
      caption: `Last edited ${formatDateTime(form.updatedAt, region)}`,
      icon: History,
    },
  ]
  return (
    <section aria-labelledby="form-figures">
      <h2 id="form-figures" className="sr-only">
        Key figures
      </h2>
      <ul className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {facts.map((fact) => (
          <li
            key={fact.label}
            className="flex flex-col justify-between gap-4 rounded-lg bg-card p-4 shadow-xs ring-1 ring-border sm:gap-5 sm:p-5"
          >
            <span className="flex items-center justify-between gap-3">
              <span className="text-sm font-medium text-text-secondary">{fact.label}</span>
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary-soft-foreground">
                <fact.icon className="size-4" aria-hidden />
              </span>
            </span>
            <span>
              <span className="block text-[1.75rem] leading-8 font-semibold tracking-[-0.02em] tabular-nums">
                {fact.value ?? <NoValue />}
              </span>
              <span className="mt-1 block text-xs text-muted-foreground">{fact.caption}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Versions({ form, region }: { form: FormOverview; region: RegionalSettings }) {
  const number = new Intl.NumberFormat(region.locale)
  return (
    <Card className="gap-0 py-0">
      <CardHeader className="border-b py-4">
        <CardTitle>
          <h2>Versions</h2>
        </CardTitle>
        <CardDescription>
          Each published version is kept exactly as it was, with the responses given on it.
        </CardDescription>
      </CardHeader>
      <CardContent className="px-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-16 pl-(--card-spacing) sm:w-28">Version</TableHead>
              <TableHead className="hidden w-36 sm:table-cell">Status</TableHead>
              <TableHead>Title</TableHead>
              <TableHead className="hidden w-28 text-right md:table-cell">Questions</TableHead>
              <TableHead className="hidden w-28 text-right md:table-cell">Responses</TableHead>
              <TableHead className="hidden w-56 pr-(--card-spacing) lg:table-cell">Date</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {form.versions.map((version) => (
              <TableRow key={version.id}>
                <TableCell className="pl-(--card-spacing) font-medium tabular-nums">v{version.versionNumber}</TableCell>
                <TableCell className="hidden sm:table-cell">
                  <VersionStatusBadge status={version.status} formStatus={form.status} />
                </TableCell>
                <TableCell className="max-w-0 whitespace-normal">
                  <div className="truncate">{version.title}</div>
                  {version.changeNote ? (
                    <div className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{version.changeNote}</div>
                  ) : null}
                  {/* Where the status and date columns are hidden, they sit under the title. */}
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-text-secondary lg:hidden">
                    <VersionStatusBadge status={version.status} formStatus={form.status} className="sm:hidden" />
                    <span>
                      <VersionDate version={version} region={region} />
                    </span>
                  </div>
                </TableCell>
                <TableCell className="hidden text-right tabular-nums md:table-cell">
                  {number.format(version.questionCount)}
                </TableCell>
                <TableCell className="hidden text-right tabular-nums md:table-cell">
                  {version.status === "draft" ? <NoValue /> : number.format(version.responseCount)}
                </TableCell>
                <TableCell className="hidden pr-(--card-spacing) text-text-secondary tabular-nums lg:table-cell">
                  <VersionDate version={version} region={region} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  )
}

/** When a version was published, or for a draft when it was last saved. */
function VersionDate({ version, region }: { version: FormVersionSummary; region: RegionalSettings }) {
  return version.publishedAt ? (
    <>
      Published <time dateTime={isoString(version.publishedAt)}>{formatDateTime(version.publishedAt, region)}</time>
    </>
  ) : (
    <>
      Saved <time dateTime={isoString(version.updatedAt)}>{formatDateTime(version.updatedAt, region)}</time>
    </>
  )
}
