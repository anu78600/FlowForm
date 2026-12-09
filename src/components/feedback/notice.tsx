import { CircleAlert, CircleCheck, Info, TriangleAlert, type LucideIcon } from "lucide-react"
import type { ReactNode } from "react"

import { cn } from "@/lib/utils"

type Tone = "info" | "success" | "warning" | "danger"

const tones: Record<Tone, { icon: LucideIcon; className: string }> = {
  info: { icon: Info, className: "border-primary/20 bg-primary-soft text-primary-soft-foreground" },
  success: { icon: CircleCheck, className: "border-success/20 bg-success-bg text-success" },
  warning: { icon: TriangleAlert, className: "border-warning/25 bg-warning-bg text-warning" },
  danger: { icon: CircleAlert, className: "border-danger/20 bg-danger-bg text-danger" },
}

/**
 * An inline message with an icon and text (never colour alone). Errors are
 * announced immediately (role="alert"); everything else politely.
 */
export function Notice({
  tone,
  title,
  children,
  className,
}: {
  tone: Tone
  title?: string
  children?: ReactNode
  className?: string
}) {
  const { icon: Icon, className: toneClass } = tones[tone]
  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      className={cn(
        "flex gap-2.5 rounded-md border px-3 py-2.5 text-[0.8125rem] leading-[1.125rem]",
        toneClass,
        className,
      )}
    >
      <Icon className="mt-px size-4 shrink-0" aria-hidden />
      <div className="min-w-0">
        {title ? <p className="font-semibold">{title}</p> : null}
        {children ? <div className={cn(title && "mt-0.5")}>{children}</div> : null}
      </div>
    </div>
  )
}
