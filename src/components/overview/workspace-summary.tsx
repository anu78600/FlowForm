import { cn } from "cn"
import { Settings } from "lucide-react"
import Link from "next/link"

import { Button } from "@/components/ui/button"
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { LOCALE_OPTIONS, TIMEZONE_OPTIONS, WEEKDAY_OPTIONS } from "@/lib/validators/settings"

export interface WorkspaceDetails {
  organization_name: string
  timezone: string
  locale: string
  default_phone_country: string
  week_starts_on: number
}

function labelFor(options: readonly { value: string | number; label: string }[], value: string | number) {
  return options.find((option) => option.value === value)?.label ?? String(value)
}

/**
 * The organisation's regional settings at a glance, with a way to change them,
 * plus the database connection and the version of FormFlow it runs.
 */
export function WorkspaceSummary({
  settings,
  connected,
  version,
}: {
  settings: WorkspaceDetails
  connected: boolean
  version: string
}) {
  const rows: [term: string, value: string][] = [
    ["Organisation", settings.organization_name],
    ["Time zone", labelFor(TIMEZONE_OPTIONS, settings.timezone)],
    // "English (India): 8 Dec 2026, 1,00,000" without the examples
    ["Dates and numbers", labelFor(LOCALE_OPTIONS, settings.locale).split(":")[0] ?? settings.locale],
    ["Week starts on", labelFor(WEEKDAY_OPTIONS, settings.week_starts_on)],
    ["Phone numbers", `${settings.default_phone_country} by default`],
  ]

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>Workspace</h2>
        </CardTitle>
        <CardDescription>Dates, times and numbers follow these settings.</CardDescription>
        <CardAction>
          <Button asChild variant="outline" size="sm">
            <Link href="/admin/settings">
              <Settings data-icon="inline-start" aria-hidden />
              Edit settings
            </Link>
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent>
        <dl className="-my-2.5 divide-y divide-border">
          {rows.map(([term, value]) => (
            <div key={term} className="flex items-baseline justify-between gap-4 py-2.5">
              <dt className="shrink-0 text-muted-foreground">{term}</dt>
              <dd className="min-w-0 text-right font-medium break-words">{value}</dd>
            </div>
          ))}
          <div className="flex items-baseline justify-between gap-4 py-2.5">
            <dt className="shrink-0 text-muted-foreground">Database</dt>
            <dd className="flex items-center gap-2 font-medium">
              <span
                aria-hidden
                className={cn("size-2 rounded-full", connected ? "bg-status-good" : "bg-status-warning")}
              />
              {connected ? "Connected" : "Not connected (preview)"}
            </dd>
          </div>
          <div className="flex items-baseline justify-between gap-4 py-2.5">
            <dt className="shrink-0 text-muted-foreground">FormFlow version</dt>
            <dd>
              <Link
                href="/admin/version-log"
                className="font-medium text-primary tabular-nums underline-offset-4 hover:underline"
              >
                {version}
                <span className="sr-only"> (open the version log)</span>
              </Link>
            </dd>
          </div>
        </dl>
      </CardContent>
    </Card>
  )
}
