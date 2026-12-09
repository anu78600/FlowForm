import type { ReactNode } from "react"

/** Title, one-line description and the primary action on the right (design system §6.1). */
export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string
  description?: ReactNode
  actions?: ReactNode
}) {
  return (
    // The title keeps at least 28rem; actions that don't fit beside it move underneath.
    <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
      <div className="min-w-0 sm:flex-[1_1_28rem]">
        <h1 className="text-2xl leading-8 font-semibold tracking-[-0.02em]">{title}</h1>
        {description ? <p className="mt-1.5 max-w-3xl text-sm leading-6 text-text-secondary">{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  )
}
