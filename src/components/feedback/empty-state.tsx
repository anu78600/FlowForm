import { cn } from "cn"
import type { LucideIcon } from "lucide-react"
import type { ReactNode } from "react"

import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"

/**
 * The design system's empty state: an iris icon on a raised tile over a dot
 * grid that fades out, a title, one sentence, and the action that fills the
 * page.
 */
export function EmptyState({
  icon: Icon,
  title,
  description,
  eyebrow,
  action,
  footnote,
  className,
}: {
  icon: LucideIcon
  title: string
  description: ReactNode
  /** A small label above the title, such as the phase that builds this screen. */
  eyebrow?: ReactNode
  action?: ReactNode
  /** A short line under the action, such as when a disabled action becomes available. */
  footnote?: ReactNode
  className?: string
}) {
  return (
    <Empty className={cn("relative isolate overflow-hidden px-6 py-14", className)}>
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 dot-grid [mask-image:radial-gradient(ellipse_340px_220px_at_50%_30%,#000_20%,transparent_100%)]"
      />
      <EmptyHeader className="max-w-md">
        <EmptyMedia className="mb-3 size-14 rounded-2xl bg-card text-primary shadow-md ring-1 ring-border">
          <Icon className="size-6" aria-hidden />
        </EmptyMedia>
        {eyebrow}
        <EmptyTitle className="text-lg font-semibold tracking-[-0.01em]">{title}</EmptyTitle>
        <EmptyDescription className="text-text-secondary">{description}</EmptyDescription>
      </EmptyHeader>
      {action || footnote ? (
        <EmptyContent className="mt-1 gap-3">
          {action}
          {footnote ? <p className="text-xs text-muted-foreground">{footnote}</p> : null}
        </EmptyContent>
      ) : null}
    </Empty>
  )
}
