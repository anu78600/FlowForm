import { cn } from "cn"
import { ArrowRight, CircleCheck, Inbox, Plus } from "lucide-react"
import type { Route } from "next"
import Link from "next/link"

import { Button } from "@/components/ui/button"

export interface HeroProgress {
  done: number
  total: number
  /** The first step still to do, or null when every step is done. */
  next: { title: string; href: Route } | null
}

/**
 * The top of the overview: the date and a greeting in the organisation's time
 * zone, the two main actions, and how far setup has come.
 */
export function WelcomeHero({
  dateLabel,
  heading,
  progress,
}: {
  dateLabel: string
  heading: string
  /** Null in preview mode, where there is nothing to count. */
  progress: HeroProgress | null
}) {
  return (
    <section
      aria-labelledby="overview-heading"
      className="relative isolate overflow-hidden rounded-2xl bg-card shadow-xs ring-1 ring-border"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 dot-grid [mask-image:radial-gradient(ellipse_70%_130%_at_100%_0%,#000_5%,transparent_70%)]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -top-48 -right-32 -z-10 size-[34rem] rounded-full bg-[radial-gradient(closest-side,color-mix(in_oklab,var(--primary)_18%,transparent),transparent)]"
      />
      <div className="flex flex-col gap-8 p-6 sm:p-8 lg:flex-row lg:items-center lg:justify-between lg:gap-12">
        <div className="max-w-xl">
          <p className="text-sm font-medium text-primary-soft-foreground">{dateLabel}</p>
          <h1
            id="overview-heading"
            className="mt-1.5 text-2xl font-semibold tracking-[-0.02em] text-balance sm:text-[1.875rem] sm:leading-[2.375rem]"
          >
            {heading}
          </h1>
          <p className="mt-2 max-w-lg text-[0.9375rem] leading-6 text-text-secondary">
            Build forms and surveys, share them anywhere, and turn every answer into results you can act on.
          </p>
          <div className="mt-6 flex flex-wrap gap-2.5">
            <Button asChild size="lg">
              <Link href="/admin/forms/create">
                <Plus data-icon="inline-start" aria-hidden />
                Create form
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/admin/responses">
                <Inbox data-icon="inline-start" aria-hidden />
                View responses
              </Link>
            </Button>
          </div>
        </div>
        <SetupMeter progress={progress} />
      </div>
    </section>
  )
}

function SetupMeter({ progress }: { progress: HeroProgress | null }) {
  const total = progress?.total ?? 3
  const done = progress?.done ?? 0

  return (
    <div className="w-full shrink-0 rounded-xl bg-card/90 p-5 shadow-sm ring-1 ring-border backdrop-blur-sm lg:w-80">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sm font-semibold">Setup</p>
        <p className="text-sm text-muted-foreground tabular-nums">
          {progress ? `${done} of ${total} done` : "Not tracked"}
        </p>
      </div>
      <div
        role="progressbar"
        aria-label="Setup"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done}
        aria-valuetext={progress ? `${done} of ${total} steps done` : "Not tracked in preview mode"}
        className="mt-3 flex gap-1"
      >
        {Array.from({ length: total }, (_, index) => (
          <span key={index} className={cn("h-1.5 flex-1 rounded-full", index < done ? "bg-primary" : "bg-border")} />
        ))}
      </div>
      {!progress ? (
        <p className="mt-4 text-sm text-text-secondary">Connect a database to track your progress.</p>
      ) : progress.next ? (
        <Link
          href={progress.next.href}
          className="group mt-4 flex items-center justify-between gap-3 rounded-sm text-sm font-medium text-primary hover:text-primary-hover"
        >
          <span>Next: {progress.next.title}</span>
          <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
        </Link>
      ) : (
        <p className="mt-4 flex items-center gap-2 text-sm font-medium text-success">
          <CircleCheck className="size-4" aria-hidden />
          All done: responses are coming in.
        </p>
      )}
    </div>
  )
}
