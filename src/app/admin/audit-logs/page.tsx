import { ScrollText } from "lucide-react"
import type { Metadata } from "next"
import { Suspense } from "react"

import { EmptyState } from "@/components/feedback/empty-state"
import { TableSkeleton } from "@/components/feedback/skeletons"
import { PageHeader } from "@/components/layout/page-header"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { formatDateTime, isoString } from "@/lib/dates"
import { requireAdmin } from "@/server/auth"
import { listRecentAuditEntries, type AuditEntry } from "@/server/queries/audit"
import { getSettings } from "@/server/queries/settings"

export const metadata: Metadata = { title: "Audit logs" }

const LIMIT = 50

export default function AuditLogsPage() {
  return (
    <>
      <PageHeader
        title="Audit logs"
        description="Every change and sign-in, with who did it, when and from where. Entries can't be edited or deleted."
      />
      <Suspense fallback={<TableSkeleton rows={8} columns={5} />}>
        <AuditContent />
      </Suspense>
    </>
  )
}

const ACTOR_TYPES: Record<AuditEntry["actor_type"], string> = {
  admin: "Administrator",
  respondent: "Respondent",
  public: "Visitor",
  system: "System",
}

async function AuditContent() {
  const admin = await requireAdmin()
  const empty = (
    <div className="rounded-lg bg-card shadow-xs ring-1 ring-border">
      <EmptyState
        icon={ScrollText}
        title="No activity recorded yet"
        description={
          admin.status === "preview"
            ? "Nothing is recorded in preview mode. Once the database is connected, sign-ins and every change appear here."
            : "Sign-ins and every change to settings, forms, people and responses appear here as they happen."
        }
      />
    </div>
  )
  if (admin.status === "preview") return empty

  const [entries, settings] = await Promise.all([listRecentAuditEntries(admin, LIMIT), getSettings(admin)])
  if (entries.length === 0) return empty
  const region = { timezone: settings.timezone, locale: settings.locale }

  return (
    <div className="flex flex-col gap-2">
      <div className="overflow-hidden rounded-lg bg-card shadow-xs ring-1 ring-border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-44">Time</TableHead>
              <TableHead>Who</TableHead>
              <TableHead>What happened</TableHead>
              <TableHead className="hidden lg:table-cell">Event</TableHead>
              <TableHead className="hidden md:table-cell">IP address</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {entries.map((entry) => (
              <TableRow key={entry.id}>
                <TableCell className="text-text-secondary tabular-nums">
                  <time dateTime={isoString(entry.occurred_at)}>{formatDateTime(entry.occurred_at, region)}</time>
                </TableCell>
                <TableCell>
                  <div className="max-w-56 truncate">{entry.actor_label ?? ACTOR_TYPES[entry.actor_type]}</div>
                  {entry.actor_label ? (
                    <div className="text-xs text-muted-foreground">{ACTOR_TYPES[entry.actor_type]}</div>
                  ) : null}
                </TableCell>
                <TableCell className="max-w-md whitespace-normal">{entry.summary ?? entry.action}</TableCell>
                <TableCell className="hidden lg:table-cell">
                  <span className="code-id text-xs">{entry.action}</span>
                </TableCell>
                <TableCell className="hidden text-text-secondary tabular-nums md:table-cell">
                  {entry.ip ?? "–"}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <p className="text-xs text-muted-foreground">
        Showing the latest {Math.min(entries.length, LIMIT)} entries, in {settings.timezone} time. Search, filters and
        export arrive in Phase 9.
      </p>
    </div>
  )
}
