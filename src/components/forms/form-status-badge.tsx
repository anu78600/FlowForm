import { Archive, CircleCheck, History, Lock, PencilLine, Radio, type LucideIcon } from "lucide-react"

import { StatusBadge, type StatusTone } from "@/components/feedback/status-badge"
import type { FormStatus, VersionStatus } from "@/lib/forms/stored"

export interface StatusDisplay {
  label: string
  tone: StatusTone
  icon: LucideIcon
}

/** The design system's status vocabulary (§7): an icon and a label, the colour only reinforcing them. */
export const FORM_STATUS_DISPLAY: Record<FormStatus, StatusDisplay> = {
  draft: { label: "Draft", tone: "neutral", icon: PencilLine },
  published: { label: "Published", tone: "success", icon: CircleCheck },
  closed: { label: "Closed", tone: "warning", icon: Lock },
  archived: { label: "Archived", tone: "neutral", icon: Archive },
}

export const VERSION_STATUS_DISPLAY: Record<VersionStatus, StatusDisplay> = {
  draft: { label: "Draft", tone: "neutral", icon: PencilLine },
  published: { label: "Live", tone: "success", icon: Radio },
  superseded: { label: "Superseded", tone: "neutral", icon: History },
}

const PUBLISHED_NOT_LIVE: StatusDisplay = { label: "Published", tone: "neutral", icon: CircleCheck }

/**
 * How a version's status reads on its form. A published version is live only
 * while the form is published; while the form is unpublished, closed or
 * archived, it waits unchanged.
 */
export function versionStatusDisplay(status: VersionStatus, formStatus: FormStatus): StatusDisplay {
  return status === "published" && formStatus !== "published" ? PUBLISHED_NOT_LIVE : VERSION_STATUS_DISPLAY[status]
}

export function FormStatusBadge({ status, className }: { status: FormStatus; className?: string }) {
  const { label, tone, icon } = FORM_STATUS_DISPLAY[status]
  return (
    <StatusBadge tone={tone} icon={icon} className={className}>
      {label}
    </StatusBadge>
  )
}

export function VersionStatusBadge({
  status,
  formStatus,
  className,
}: {
  status: VersionStatus
  formStatus: FormStatus
  className?: string
}) {
  const { label, tone, icon } = versionStatusDisplay(status, formStatus)
  return (
    <StatusBadge tone={tone} icon={icon} className={className}>
      {label}
    </StatusBadge>
  )
}
