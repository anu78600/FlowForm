import { Skeleton } from "@/components/ui/skeleton"

/**
 * Placeholders shaped like the content they stand in for, so nothing jumps
 * when the real content streams in.
 */

/** The admin frame before the session has been checked (first page load only). */
export function AdminShellSkeleton() {
  return (
    <div className="flex min-h-svh" aria-busy="true" aria-label="Loading">
      <div className="hidden w-(--sidebar-width) shrink-0 flex-col border-r border-sidebar-border bg-sidebar [--sidebar-width:15.5rem] lg:flex">
        <div className="flex h-14 items-center gap-2 border-b border-sidebar-border px-4">
          <Skeleton className="size-6 rounded-md" />
          <Skeleton className="h-4 w-24" />
        </div>
        <div className="flex flex-col gap-2 p-4">
          {Array.from({ length: 9 }, (_, i) => (
            <Skeleton key={i} className="h-7 w-full" />
          ))}
        </div>
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-14 items-center gap-3 border-b border-border bg-card px-4 lg:px-6">
          <Skeleton className="size-7" />
          <Skeleton className="h-4 w-32" />
          <Skeleton className="ml-auto size-7 rounded-full" />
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

export function CardSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="rounded-lg border border-border bg-card p-5 shadow-xs" aria-busy="true" aria-label="Loading">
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
      className="overflow-hidden rounded-lg border border-border bg-card shadow-xs"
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
