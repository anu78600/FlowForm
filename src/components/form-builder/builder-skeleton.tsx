import { Skeleton } from "@/components/ui/skeleton"

/** The builder's shape while it loads: the bar, the types, the form and the settings. */
export function BuilderSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading the builder" className="@container">
      <div className="-mx-4 -mt-4 mb-4 flex h-14 items-center gap-3 border-b border-border px-4 lg:-mx-6 lg:-mt-6 lg:mb-6 lg:px-6 @3xl:h-16">
        <Skeleton className="size-8 shrink-0 rounded-md" />
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <Skeleton className="h-4 w-48 max-w-full" />
          <Skeleton className="h-3 w-72 max-w-full" />
        </div>
        <Skeleton className="h-8 w-20 shrink-0" />
      </div>
      <div className="grid items-start gap-4 @3xl:grid-cols-[minmax(0,1fr)_20rem] @5xl:grid-cols-[13rem_minmax(0,1fr)_20rem] @6xl:gap-6">
        <div className="hidden flex-col gap-2 @5xl:flex">
          {Array.from({ length: 9 }, (_, i) => (
            <Skeleton key={i} className="h-8" />
          ))}
        </div>
        <div className="flex flex-col gap-3">
          <Skeleton className="h-32 rounded-lg" />
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-40 rounded-lg" />
          ))}
        </div>
        <Skeleton className="hidden h-[28rem] rounded-lg @3xl:block" />
      </div>
    </div>
  )
}
