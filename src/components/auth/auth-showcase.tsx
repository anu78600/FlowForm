import { Check, Star } from "lucide-react"

/**
 * The ink panel beside the sign-in forms: what FormFlow is for, and an
 * abstract picture of a form, a response arriving and its results. Shapes
 * only: no sample names, numbers or answers.
 */
export function AuthShowcase() {
  return (
    <aside
      aria-label="About FormFlow"
      className="relative isolate hidden overflow-hidden bg-sidebar lg:flex lg:flex-col lg:p-12 xl:p-16"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute -top-48 -right-48 -z-10 size-[44rem] rounded-full bg-[radial-gradient(closest-side,color-mix(in_oklab,var(--brand-from)_32%,transparent),transparent)]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -bottom-64 -left-48 -z-10 size-[40rem] rounded-full bg-[radial-gradient(closest-side,color-mix(in_oklab,var(--brand-to)_45%,transparent),transparent)]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 dot-grid [mask-image:radial-gradient(ellipse_75%_65%_at_50%_42%,#000_25%,transparent_100%)] opacity-[0.09]"
      />

      <FormIllustration />

      <div className="max-w-md">
        <h2 className="text-3xl leading-[2.375rem] font-semibold tracking-[-0.02em] text-balance text-white">
          Ask anything. Understand every answer.
        </h2>
        <p className="mt-3 text-[0.9375rem] leading-6 text-sidebar-foreground">
          Build forms and surveys, share them anywhere, and turn every response into results you can act on.
        </p>
      </div>
    </aside>
  )
}

function Bar({ className }: { className: string }) {
  return <span className={`block rounded-full ${className}`} />
}

function FormIllustration() {
  return (
    <div aria-hidden className="relative mx-auto my-auto w-full max-w-[25rem] pt-24 pb-12">
      {/* Results, behind the form: the bars sit at the top so they show above it */}
      <div className="absolute top-0 -right-14 w-60 rotate-3 rounded-2xl bg-white/[0.06] p-4 shadow-2xl ring-1 ring-white/10 backdrop-blur-md">
        <div className="flex h-16 items-end gap-1.5">
          {[38, 62, 48, 80, 66, 92, 74].map((height, index) => (
            <span
              key={index}
              className="flex-1 rounded-t-[3px] bg-linear-to-t from-brand-to to-brand-from"
              style={{ height: `${height}%` }}
            />
          ))}
        </div>
        <div className="mt-3 flex items-center justify-between">
          <Bar className="h-2 w-16 bg-white/30" />
          <Bar className="h-2 w-8 bg-status-good/80" />
        </div>
      </div>

      {/* The form */}
      <div className="relative -rotate-1 rounded-2xl bg-card p-6 shadow-[0_32px_80px_-24px_rgb(0_0_0/0.7)] ring-1 ring-white/10">
        <div className="h-1 rounded-full bg-muted">
          <div className="h-1 w-2/3 rounded-full bg-primary" />
        </div>
        <Bar className="mt-5 h-3 w-44 bg-foreground/85" />
        <Bar className="mt-2 h-2 w-60 bg-border-strong" />

        <Bar className="mt-6 h-2.5 w-36 bg-foreground/70" />
        <div className="mt-3 flex flex-col gap-2">
          {[false, true, false].map((selected, index) =>
            selected ? (
              <div
                key={index}
                className="flex items-center gap-3 rounded-lg bg-primary-soft px-3 py-2.5 ring-1 ring-primary/50"
              >
                <span className="size-3.5 rounded-full border-4 border-primary bg-white" />
                <Bar className="h-2 w-28 bg-primary/55" />
              </div>
            ) : (
              <div key={index} className="flex items-center gap-3 rounded-lg px-3 py-2.5 ring-1 ring-border">
                <span className="size-3.5 rounded-full ring-1 ring-border-strong" />
                <Bar className={`h-2 bg-border-strong ${index === 0 ? "w-24" : "w-20"}`} />
              </div>
            ),
          )}
        </div>

        <Bar className="mt-6 h-2.5 w-32 bg-foreground/70" />
        <div className="mt-3 flex gap-1.5">
          {[1, 2, 3, 4, 5].map((star) => (
            <Star
              key={star}
              className={star <= 4 ? "size-6 fill-status-warning text-status-warning" : "size-6 text-border-strong"}
            />
          ))}
        </div>

        <div className="mt-7 flex items-center justify-between">
          <Bar className="h-2 w-16 bg-border" />
          <span className="block h-9 w-28 rounded-md bg-primary shadow-[inset_0_1px_0_rgb(255_255_255/0.16)]" />
        </div>
      </div>

      {/* A response arrives */}
      <div className="absolute -bottom-1 -left-10 flex items-center gap-3 rounded-xl bg-card py-2.5 pr-5 pl-3 shadow-xl ring-1 ring-black/5">
        <span className="flex size-7 items-center justify-center rounded-full bg-success-bg text-success">
          <Check className="size-4 stroke-[2.5]" />
        </span>
        <span className="flex flex-col gap-1.5">
          <Bar className="h-2 w-24 bg-foreground/70" />
          <Bar className="h-1.5 w-16 bg-border-strong" />
        </span>
      </div>
    </div>
  )
}
