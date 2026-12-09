import { FileText, Inbox, MapPin, Users } from "lucide-react"
import type { Metadata } from "next"
import { Suspense } from "react"

import { OverviewSkeleton } from "@/components/feedback/skeletons"
import { ChecklistCard, type ChecklistStep } from "@/components/overview/checklist-card"
import { StatTiles, type StatTile } from "@/components/overview/stat-tiles"
import { WelcomeHero } from "@/components/overview/welcome-hero"
import { WorkspaceSummary } from "@/components/overview/workspace-summary"
import { Badge } from "@/components/ui/badge"
import { currentRelease } from "@/lib/changelog"
import { formatLongDay, greetingFor, hourOfDay } from "@/lib/dates"
import { requireAdmin } from "@/server/auth"
import { getSetupProgress, type SetupProgress } from "@/server/queries/overview"
import { getSettings, SETTINGS_DEFAULTS } from "@/server/queries/settings"

export const metadata: Metadata = { title: "Overview" }

/**
 * The overview until the live dashboard replaces it (Phase 8): a greeting,
 * headline counts and two setup checklists, all read from the database.
 */
export default function OverviewPage() {
  return (
    <Suspense fallback={<OverviewSkeleton />}>
      <Overview />
    </Suspense>
  )
}

type Count = (value: number, one: string, many: string) => string

function firstFormSteps(p: SetupProgress | null, count: Count): ChecklistStep[] {
  return [
    {
      title: "Create a form",
      detail: "Give it a title and a link name. Forms start blank for now; templates arrive in Phase 4.",
      href: "/admin/forms/create",
      status: p && { done: p.forms > 0, summary: count(p.forms, "form", "forms") },
      phase: null,
    },
    {
      title: "Publish it",
      detail:
        "Preview it on a phone, then publish. Later edits become new versions, so answers already given stay intact.",
      href: "/admin/forms",
      status: p && { done: p.publishedForms > 0, summary: `${count(p.publishedForms, "form", "forms")} published` },
      phase: 3,
    },
    {
      title: "Share it and collect responses",
      detail: "Share a link, a QR code or an embed code. Every response gets its own reference number.",
      href: "/admin/responses",
      status: p && { done: p.submissions > 0, summary: count(p.submissions, "response", "responses") },
      phase: 5,
    },
  ]
}

function recurringReportSteps(p: SetupProgress | null, count: Count): ChecklistStep[] {
  return [
    {
      title: "Add your sites and locations",
      detail: "Import them from an Excel or CSV file, each with its own ID.",
      href: "/admin/sites",
      status: p && { done: p.sites > 0, summary: count(p.sites, "active site", "active sites") },
      phase: 6,
    },
    {
      title: "Add the people who report",
      detail: "Assign each person the sites they report for.",
      href: "/admin/users",
      status: p && {
        done: p.respondents > 0 && p.assignments > 0,
        summary: `${count(p.respondents, "person", "people")}, ${count(p.assignments, "assignment", "assignments")}`,
      },
      phase: 6,
    },
    {
      title: "Set the reporting periods",
      detail: "For example weekly from Monday, due on Sunday at 23:59, with a late window after it.",
      href: "/admin/periods",
      status: p && { done: p.periods > 0, summary: count(p.periods, "period", "periods") },
      phase: 6,
    },
    {
      title: "Send everyone their personal link",
      detail: "Copy each link, or export the list with a ready-made WhatsApp message.",
      href: "/admin/users",
      status: p && { done: p.activeLinks > 0, summary: count(p.activeLinks, "active link", "active links") },
      phase: 6,
    },
  ]
}

async function Overview() {
  const admin = await requireAdmin()

  let progress: SetupProgress | null = null
  let settings: typeof SETTINGS_DEFAULTS = SETTINGS_DEFAULTS
  if (admin.status === "admin") {
    ;[progress, settings] = await Promise.all([getSetupProgress(admin), getSettings(admin)])
  }

  const region = { timezone: settings.timezone, locale: settings.locale }
  const count: Count = (value, one, many) => `${value.toLocaleString(region.locale)} ${value === 1 ? one : many}`
  const notConnected = "No database connected"

  // After requireAdmin(), so the page is already rendering per request
  const now = new Date()
  const firstName = admin.status === "admin" ? admin.fullName?.trim().split(/\s+/)[0] : undefined
  const heading = `${greetingFor(hourOfDay(now, region))}${firstName ? `, ${firstName}` : ""}`

  const steps = firstFormSteps(progress, count)
  const next = steps.find((step) => !step.status?.done)

  const tiles: StatTile[] = [
    {
      label: "Forms",
      value: progress?.forms ?? null,
      caption: progress ? `${count(progress.publishedForms, "form", "forms")} published` : notConnected,
      href: "/admin/forms",
      icon: FileText,
    },
    {
      label: "Responses",
      value: progress?.submissions ?? null,
      caption: progress ? "Across all forms" : notConnected,
      href: "/admin/responses",
      icon: Inbox,
    },
    {
      label: "Respondents",
      value: progress?.respondents ?? null,
      caption: progress ? count(progress.activeLinks, "active personal link", "active personal links") : notConnected,
      href: "/admin/users",
      icon: Users,
    },
    {
      label: "Sites & locations",
      value: progress?.sites ?? null,
      caption: progress ? "Active" : notConnected,
      href: "/admin/sites",
      icon: MapPin,
    },
  ]

  return (
    <div className="flex flex-col gap-6">
      <WelcomeHero
        dateLabel={formatLongDay(now, region)}
        heading={heading}
        progress={
          progress && {
            done: steps.filter((step) => step.status?.done).length,
            total: steps.length,
            next: next ? { title: next.title, href: next.href } : null,
          }
        }
      />
      <StatTiles tiles={tiles} locale={region.locale} />
      <div className="grid items-start gap-6 lg:grid-cols-3">
        <div className="flex min-w-0 flex-col gap-6 lg:col-span-2">
          <ChecklistCard
            id="getting-started"
            title="Getting started"
            description="Three steps from a blank page to your first responses."
            steps={steps}
          />
          <ChecklistCard
            id="recurring-reports"
            title="Recurring reports"
            description="For reports that repeat, such as a weekly progress report from every site. Each site reports once per period."
            badge={<Badge variant="secondary">Optional</Badge>}
            steps={recurringReportSteps(progress, count)}
          />
        </div>
        <WorkspaceSummary settings={settings} connected={progress !== null} version={currentRelease().version} />
      </div>
    </div>
  )
}
