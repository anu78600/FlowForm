import type { LucideIcon } from "lucide-react"
import type { Route } from "next"
import Link from "next/link"

export interface StatTile {
  label: string
  /** A real count, or null in preview mode. */
  value: number | null
  caption: string
  href: Route
  icon: LucideIcon
}

/** Headline counts, read from the database. Each tile opens its module. */
export function StatTiles({ tiles, locale }: { tiles: StatTile[]; locale: string }) {
  return (
    <section aria-labelledby="key-figures">
      <h2 id="key-figures" className="sr-only">
        Key figures
      </h2>
      <ul className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {tiles.map((tile) => (
          <li key={tile.href}>
            <Link
              href={tile.href}
              className="group flex h-full flex-col justify-between gap-4 rounded-lg bg-card p-4 shadow-xs ring-1 ring-border transition-shadow duration-150 hover:shadow-md hover:ring-border-strong sm:gap-5 sm:p-5"
            >
              <span className="flex items-center justify-between gap-3">
                <span className="text-sm font-medium text-text-secondary">{tile.label}</span>
                <span className="flex size-8 items-center justify-center rounded-lg bg-primary-soft text-primary-soft-foreground">
                  <tile.icon className="size-4" aria-hidden />
                </span>
              </span>
              <span>
                <span className="block text-[1.75rem] leading-8 font-semibold tracking-[-0.02em] tabular-nums">
                  {tile.value === null ? (
                    <>
                      <span aria-hidden>–</span>
                      <span className="sr-only">Not available</span>
                    </>
                  ) : (
                    tile.value.toLocaleString(locale)
                  )}
                </span>
                <span className="mt-1 block text-xs text-muted-foreground">{tile.caption}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
