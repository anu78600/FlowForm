import { ArrowRight, Check } from "lucide-react"
import type { Route } from "next"
import Link from "next/link"
import type { ReactNode } from "react"

import { PhasePill } from "@/components/feedback/phase-pill"
import { Card, CardAction, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"

export interface ChecklistStep {
  title: string
  detail: string
  href: Route
  /** Null in preview mode, where there is nothing to count. */
  status: { done: boolean; summary: string } | null
  /** The phase that builds this step's screens, while they are still to come. */
  phase: number | null
}

/** A numbered list of setup steps, each ticked from real counts and linked to where it is done. */
export function ChecklistCard({
  id,
  title,
  description,
  badge,
  steps,
}: {
  id: string
  title: string
  description: ReactNode
  badge?: ReactNode
  steps: ChecklistStep[]
}) {
  return (
    <Card className="gap-0 pb-0">
      <CardHeader className="pb-5">
        <CardTitle>
          <h2 id={id}>{title}</h2>
        </CardTitle>
        <CardDescription>{description}</CardDescription>
        {badge ? <CardAction>{badge}</CardAction> : null}
      </CardHeader>
      <ol aria-labelledby={id} className="divide-y divide-border border-t border-border">
        {steps.map((step, index) => (
          <li key={step.title}>
            <StepRow step={step} number={index + 1} />
          </li>
        ))}
      </ol>
    </Card>
  )
}

function StepRow({ step, number }: { step: ChecklistStep; number: number }) {
  const done = step.status?.done ?? false

  return (
    <Link
      href={step.href}
      className="group flex items-start gap-4 px-(--card-spacing) py-4 transition-colors hover:bg-muted/50"
    >
      <span
        aria-hidden
        className={
          done
            ? "flex size-7 shrink-0 items-center justify-center rounded-full bg-success text-white"
            : "flex size-7 shrink-0 items-center justify-center rounded-full bg-card text-xs font-semibold text-text-secondary tabular-nums ring-1 ring-border-strong ring-inset"
        }
      >
        {done ? <Check className="size-4" strokeWidth={2.5} /> : number}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block leading-7 font-medium text-foreground">
          <span className="sr-only">{done ? "Done: " : "To do: "}</span>
          {step.title}
        </span>
        <span className="block text-[0.8125rem] leading-5 text-text-secondary">{step.detail}</span>
        <span className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs text-muted-foreground">
          <span>{step.status ? step.status.summary : "Not counted in preview mode"}</span>
          {step.phase ? <PhasePill phase={step.phase} /> : null}
        </span>
      </span>
      <ArrowRight
        className="mt-1.5 size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground"
        aria-hidden
      />
    </Link>
  )
}
