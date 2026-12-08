import type { LucideIcon } from "lucide-react"
import type { ReactNode } from "react"

import { EmptyState } from "@/components/feedback/empty-state"

/**
 * The empty state of a module whose screens are built in a later phase. It
 * stays truthful once a database is connected: if records already exist
 * (added through SQL or an import), it says how many instead of "none yet".
 */
export function ModulePending({
  icon,
  emptyTitle,
  noun,
  existing,
  description,
  action,
  phase,
  phaseText,
}: {
  icon: LucideIcon
  emptyTitle: string
  /** Singular and plural, for "1 site" and "260 sites". */
  noun: [singular: string, plural: string]
  /** Rows in the database, or null when there is no database (preview mode). */
  existing: number | null
  description: ReactNode
  action?: ReactNode
  phase: number
  phaseText: string
}) {
  const title =
    existing && existing > 0
      ? `${existing.toLocaleString("en-IN")} ${existing === 1 ? noun[0] : noun[1]} in the database`
      : emptyTitle

  return (
    <div className="rounded-lg border border-border bg-card shadow-xs">
      <EmptyState
        icon={icon}
        title={title}
        description={description}
        action={action}
        footnote={`${phaseText} (Phase ${phase}).`}
      />
    </div>
  )
}
