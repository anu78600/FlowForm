import { cn } from "cn"
import { Clock3 } from "lucide-react"

/**
 * "Arrives in Phase 3": marks a screen or step that a later phase of the plan
 * builds. It disappears from a page once that page's phase lands.
 */
export function PhasePill({ phase, className }: { phase: number; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-5.5 shrink-0 items-center gap-1 rounded-full bg-primary-soft px-2 text-[0.6875rem] font-medium text-primary-soft-foreground ring-1 ring-primary/15 ring-inset",
        className,
      )}
    >
      <Clock3 className="size-3" aria-hidden />
      Arrives in Phase {phase}
    </span>
  )
}
