import type { LucideIcon } from "lucide-react"
import type { ReactNode } from "react"

import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"

export type StatusTone = "neutral" | "primary" | "success" | "warning" | "danger"

const toneClass: Record<StatusTone, string> = {
  neutral: "bg-neutral-bg text-neutral",
  primary: "bg-primary-soft text-primary-soft-foreground",
  success: "bg-success-bg text-success",
  warning: "bg-warning-bg text-warning",
  danger: "bg-danger-bg text-danger",
}

/** A status is always an icon plus a label; the colour only reinforces it (design system §7). */
export function StatusBadge({
  tone,
  icon: Icon,
  children,
  className,
}: {
  tone: StatusTone
  icon: LucideIcon
  children: ReactNode
  className?: string
}) {
  return (
    <Badge className={cn("gap-1 border-transparent font-medium", toneClass[tone], className)}>
      <Icon aria-hidden />
      {children}
    </Badge>
  )
}
