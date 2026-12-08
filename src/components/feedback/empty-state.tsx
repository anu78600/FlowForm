import type { LucideIcon } from "lucide-react"
import type { ReactNode } from "react"

import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"

/**
 * The design system's empty state: a 40 px icon in a 64 px muted circle, a
 * title, one sentence, and the action that fills the page.
 */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  footnote,
  className,
}: {
  icon: LucideIcon
  title: string
  description: ReactNode
  action?: ReactNode
  /** A short line under the action, such as when a disabled action becomes available. */
  footnote?: ReactNode
  className?: string
}) {
  return (
    <Empty className={className}>
      <EmptyHeader>
        <EmptyMedia className="mb-1 size-16 rounded-full bg-muted">
          <Icon className="size-10 text-muted-foreground" aria-hidden />
        </EmptyMedia>
        <EmptyTitle className="text-base font-semibold tracking-normal">{title}</EmptyTitle>
        <EmptyDescription className="text-text-secondary">{description}</EmptyDescription>
      </EmptyHeader>
      {action || footnote ? (
        <EmptyContent className="gap-2">
          {action}
          {footnote ? <p className="text-xs text-muted-foreground">{footnote}</p> : null}
        </EmptyContent>
      ) : null}
    </Empty>
  )
}
