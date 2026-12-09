import { Skeleton } from "@/components/ui/skeleton"

/**
 * Placeholders shaped like the content they stand in for, so nothing jumps
 * when the real content streams in.
 */

/** The admin frame before the session has been checked (first page load only). */
export function AdminShellSkeleton() {
  return (
    <div className="flex min-h-svh" aria-busy="true" aria-label="Loading">
      {/* The ink sidebar, from the same breakpoint as the real one (lg, 1024 px) */}
      <div className="hidden w-(--sidebar-width) shrink-0 flex-col bg-sidebar [--sidebar-width:15.5rem] lg:flex">
        <div className="flex h-14 items-center gap-2.5 border-b border-sidebar-border px-3">
          <Skeleton className="size-8 rounded-[0.5625rem] bg-sidebar-accent" />
          <Skeleton className="h-4 w-24 bg-sidebar-accent" />
        </div>
        <div className="flex flex-col gap-1.5 p-2 pt-3">
          <Skeleton className="mb-2 h-9 w-full bg-sidebar-accent" />
          {Array.from({ length: 9 }, (_, i) => (
            <Skeleton key={i} className="h-8 w-full bg-sidebar-accent/60" />
          ))}
        </div>
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-14 items-center gap-3 border-b border-border/70 bg-background px-4 lg:px-6">
          <Skeleton className="size-7" />
          <Skeleton className="h-4 w-32" />
          <Skeleton className="ml-auto size-9 sm:w-56 lg:w-64" />
          <Skeleton className="size-7 rounded-full" />
        </div>
        <div className="mx-auto w-full max-w-[1440px] p-4 lg:p-6">
          <PageSkeleton />
        </div>
      </div>
    </div>
  )
}

export function PageSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <Skeleton className="h-6 w-48" />
      <Skeleton className="mt-2 h-4 w-80 max-w-full" />
      <div className="mt-6">
        <CardSkeleton rows={5} />
      </div>
    </div>
  )
}

/** The overview: hero, four figures, the checklists and the workspace card. */
export function OverviewSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-64 rounded-xl lg:h-56" />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-28 rounded-lg sm:h-32" />
        ))}
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <CardSkeleton rows={3} />
        </div>
        <CardSkeleton rows={6} />
      </div>
    </div>
  )
}

/** The version log: the up-next card, a phase heading and two versions beside their numbers. */
export function VersionLogSkeleton() {
  return (
    <div className="flex flex-col gap-12" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-36 rounded-lg" />
      <div className="flex flex-col gap-4">
        <Skeleton className="mb-1 h-7 w-96 max-w-full" />
        {Array.from({ length: 2 }, (_, i) => (
          <div key={i} className="grid gap-2 lg:grid-cols-[8rem_minmax(0,1fr)] lg:gap-x-10">
            <Skeleton className="h-5 w-32 lg:mt-6 lg:ml-auto lg:w-16" />
            <Skeleton className="h-64 rounded-lg" />
          </div>
        ))}
      </div>
    </div>
  )
}

export function CardSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="rounded-lg bg-card p-5 shadow-xs ring-1 ring-border" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-4 w-40" />
      <div className="mt-5 flex flex-col gap-3">
        {Array.from({ length: rows }, (_, i) => (
          <Skeleton key={i} className="h-5 w-full" />
        ))}
      </div>
    </div>
  )
}

export function TableSkeleton({ rows = 6, columns = 4 }: { rows?: number; columns?: number }) {
  return (
    <div
      className="overflow-hidden rounded-lg bg-card shadow-xs ring-1 ring-border"
      aria-busy="true"
      aria-label="Loading"
    >
      <div className="flex gap-6 border-b border-border px-4 py-3">
        {Array.from({ length: columns }, (_, i) => (
          <Skeleton key={i} className="h-3.5 flex-1" />
        ))}
      </div>
      {Array.from({ length: rows }, (_, r) => (
        <div key={r} className="flex h-10 items-center gap-6 border-b border-border px-4 last:border-b-0">
          {Array.from({ length: columns }, (_, c) => (
            <Skeleton key={c} className="h-3.5 flex-1" />
          ))}
        </div>
      ))}
    </div>
  )
}
