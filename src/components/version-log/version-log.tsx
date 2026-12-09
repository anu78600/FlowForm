import { cn } from "cn"
import { ArrowUp, ArrowUpRight, BookOpen, CalendarClock, Plus, Wrench, type LucideIcon } from "lucide-react"

import { StatusBadge, type StatusTone } from "@/components/feedback/status-badge"
import { Badge } from "@/components/ui/badge"
import {
  CHANGE_KINDS,
  codeChangesUrl,
  PHASES,
  releasesByPhase,
  type ChangeKind,
  type PhaseGroup,
  type Release,
  type UpNext,
} from "@/lib/changelog"
import { formatCalendarDate, formatCalendarRange } from "@/lib/dates"

const KINDS: Record<ChangeKind, { label: string; tone: StatusTone; icon: LucideIcon }> = {
  new: { label: "New", tone: "primary", icon: Plus },
  improved: { label: "Improved", tone: "success", icon: ArrowUp },
  fixed: { label: "Fixed", tone: "neutral", icon: Wrench },
  docs: { label: "Documentation", tone: "neutral", icon: BookOpen },
}

/**
 * Every version, newest first and grouped by phase, with what changed in plain
 * language and a link to the exact code changes. From 1024 px a timeline runs
 * between the version numbers and the cards.
 */
export function VersionLog({
  releases,
  upNext,
  locale,
}: {
  releases: readonly Release[]
  upNext: UpNext | null
  locale: string
}) {
  const latest = releases[0]?.version
  return (
    <div className="flex flex-col gap-12">
      {upNext ? (
        <UpNextCard upNext={upNext} underway={releases.some((release) => release.phase === upNext.phase)} />
      ) : null}
      {releasesByPhase(releases).map((group) => (
        <PhaseSection key={group.phase} group={group} latest={latest} all={releases} locale={locale} />
      ))}
      <p className="text-sm leading-6 text-muted-foreground">
        Versions are numbered 0.phase.step while FormFlow is being built, so 0.2.6 is Phase 2, step 6. Version 1.0.0 is
        the go-live at the end of Phase 10.
      </p>
    </div>
  )
}

/**
 * What comes next. While a phase is under way its own section follows straight
 * after, so the card names what's left of it instead of repeating its title.
 */
function UpNextCard({ upNext, underway }: { upNext: UpNext; underway: boolean }) {
  return (
    <section
      aria-labelledby="up-next-heading"
      className="rounded-lg border border-dashed border-border-strong bg-card/60 p-5 sm:p-6"
    >
      <StatusBadge tone="neutral" icon={CalendarClock}>
        Up next
      </StatusBadge>
      <h2 id="up-next-heading" className="mt-3 text-lg leading-7 font-semibold tracking-[-0.01em]">
        {underway ? `Still to come in Phase ${upNext.phase}` : `Phase ${upNext.phase}: ${PHASES[upNext.phase]}`}
      </h2>
      <p className="mt-1 text-sm leading-6 text-text-secondary">{upNext.summary}</p>
      {upNext.needs ? (
        <p className="mt-3 text-sm leading-6">
          <span className="font-semibold">Needed first: </span>
          <span className="text-text-secondary">{upNext.needs}</span>
        </p>
      ) : null}
    </section>
  )
}

function PhaseSection({
  group,
  latest,
  all,
  locale,
}: {
  group: PhaseGroup
  latest: string | undefined
  all: readonly Release[]
  locale: string
}) {
  const newest = group.releases[0]?.date ?? ""
  const oldest = group.releases.at(-1)?.date ?? newest
  const count = group.releases.length
  return (
    <section aria-labelledby={`phase-${group.phase}`}>
      <div className="mb-5 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-border pb-3">
        <h2 id={`phase-${group.phase}`} className="text-lg leading-7 font-semibold tracking-[-0.01em]">
          Phase {group.phase}: {group.title}
        </h2>
        <p className="text-sm text-muted-foreground tabular-nums">
          {count} {count === 1 ? "version" : "versions"} · {formatCalendarRange(oldest, newest, locale)}
        </p>
      </div>
      <ol className="flex flex-col gap-4">
        {group.releases.map((release, index) => (
          <ReleaseItem
            key={release.version}
            release={release}
            latest={release.version === latest}
            last={index === count - 1}
            url={codeChangesUrl(release, all)}
            locale={locale}
          />
        ))}
      </ol>
    </section>
  )
}

function ReleaseItem({
  release,
  latest,
  last,
  url,
  locale,
}: {
  release: Release
  latest: boolean
  last: boolean
  url: string
  locale: string
}) {
  const headingId = `v${release.version.replaceAll(".", "-")}`
  return (
    <li className="relative grid gap-2 lg:grid-cols-[8rem_minmax(0,1fr)] lg:gap-x-10">
      {/* The timeline: a dot level with the title, and a line down to the next version's dot. */}
      <span
        aria-hidden
        className={cn(
          "absolute top-[1.9375rem] left-[9.25rem] hidden size-2.5 -translate-x-1/2 rounded-full ring-4 ring-background lg:block",
          latest ? "bg-primary" : "bg-border-strong",
        )}
      />
      {last ? null : (
        <span
          aria-hidden
          className="absolute top-9 -bottom-13 left-[9.25rem] hidden w-px -translate-x-1/2 bg-border lg:block"
        />
      )}
      <div className="flex items-center gap-2 text-sm leading-6 lg:sticky lg:top-20 lg:flex-col lg:items-end lg:gap-0 lg:self-start lg:pt-6">
        <span className="font-mono font-semibold text-foreground">v{release.version}</span>
        <span aria-hidden className="text-muted-foreground lg:hidden">
          ·
        </span>
        <time dateTime={release.date} className="text-muted-foreground">
          {formatCalendarDate(release.date, locale)}
        </time>
      </div>
      <article aria-labelledby={headingId} className="rounded-lg bg-card p-5 shadow-xs ring-1 ring-border sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <h3 id={headingId} className="text-base leading-6 font-semibold tracking-[-0.01em]">
            <span className="sr-only">Version {release.version}: </span>
            {release.title}
          </h3>
          {latest ? <Badge variant="solid">Latest</Badge> : null}
        </div>
        <p className="mt-1 text-sm leading-6 text-text-secondary">{release.summary}</p>
        <div className="mt-5 flex flex-col gap-5">
          {CHANGE_KINDS.map((kind) => {
            const lines = release.changes[kind]
            if (!lines?.length) return null
            const { label, tone, icon } = KINDS[kind]
            return (
              <div key={kind}>
                <h4>
                  <StatusBadge tone={tone} icon={icon}>
                    {label}
                  </StatusBadge>
                </h4>
                <ul className="mt-2.5 flex flex-col gap-2 text-sm leading-6">
                  {lines.map((line) => (
                    <li
                      key={line}
                      className="relative pl-5 before:absolute before:top-[0.5625rem] before:left-1.5 before:size-1.5 before:rounded-full before:bg-border-strong"
                    >
                      {line}
                    </li>
                  ))}
                </ul>
              </div>
            )
          })}
        </div>
        <div className="mt-6 border-t border-border pt-4">
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline"
          >
            See the code changes on GitHub
            <ArrowUpRight className="size-4" aria-hidden />
            <span className="sr-only">(opens in a new tab)</span>
          </a>
        </div>
      </article>
    </li>
  )
}
