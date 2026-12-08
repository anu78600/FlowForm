import { ArrowRight, CircleCheck, CircleDashed, type LucideIcon } from "lucide-react"
import type { Metadata, Route } from "next"
import Link from "next/link"
import { Suspense } from "react"

import { CardSkeleton } from "@/components/feedback/skeletons"
import { PageHeader } from "@/components/layout/page-header"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { requireAdmin } from "@/server/auth"
import { getSetupProgress, type SetupProgress } from "@/server/queries/overview"

export const metadata: Metadata = { title: "Overview" }

export default function OverviewPage() {
  return (
    <>
      <PageHeader
        title="Overview"
        description="Get FormFlow ready for weekly site reporting. The live dashboard replaces this checklist in Phase 6."
      />
      <Suspense fallback={<CardSkeleton rows={6} />}>
        <SetupChecklist />
      </Suspense>
    </>
  )
}

interface Step {
  title: string
  detail: string
  href: Route
  /** Null in preview mode, where there is nothing to count. */
  status: { done: boolean; summary: string } | null
  phase: number | null
}

function plural(count: number, one: string, many: string) {
  return `${count.toLocaleString("en-IN")} ${count === 1 ? one : many}`
}

function buildSteps(progress: SetupProgress | null): Step[] {
  const p = progress
  return [
    {
      title: "Add your sites",
      detail: "Import every site from Excel with its Site ID, region and contract value.",
      href: "/admin/sites",
      status: p && { done: p.sites > 0, summary: plural(p.sites, "active site", "active sites") },
      phase: 3,
    },
    {
      title: "Add in-charges and assign their sites",
      detail: "For example Rahul Sharma for A1 to A4, Amit Verma for A5 and A6.",
      href: "/admin/users",
      status: p && {
        done: p.respondents > 0 && p.assignments > 0,
        summary: `${plural(p.respondents, "in-charge", "in-charges")}, ${plural(p.assignments, "assignment", "assignments")}`,
      },
      phase: 3,
    },
    {
      title: "Create the weekly reporting periods",
      detail: "Monday to Sunday, due Sunday 23:59, late reports accepted until Tuesday 12:00.",
      href: "/admin/periods",
      status: p && { done: p.periods > 0, summary: plural(p.periods, "period", "periods") },
      phase: 3,
    },
    {
      title: "Build and publish the weekly site report form",
      detail: "Choose the questions, preview it on a phone, then publish version 1.",
      href: "/admin/forms",
      status: p && {
        done: p.publishedForms > 0,
        summary: `${plural(p.forms, "form", "forms")}, ${p.publishedForms.toLocaleString("en-IN")} published`,
      },
      phase: 2,
    },
    {
      title: "Send each in-charge their personal link",
      detail: "Copy the links or export them for WhatsApp.",
      href: "/admin/users",
      status: p && { done: p.activeLinks > 0, summary: plural(p.activeLinks, "active link", "active links") },
      phase: 4,
    },
    {
      title: "Collect the first reports",
      detail: "One report per site per week; a second one for the same site and week is refused.",
      href: "/admin/responses",
      status: p && { done: p.submissions > 0, summary: plural(p.submissions, "report", "reports") },
      phase: 4,
    },
  ]
}

async function SetupChecklist() {
  const admin = await requireAdmin()
  const progress = admin.status === "admin" ? await getSetupProgress(admin) : null
  const steps = buildSteps(progress)
  const done = steps.filter((step) => step.status?.done).length

  return (
    <Card className="max-w-4xl">
      <CardHeader>
        <CardTitle>
          <h2>Getting started</h2>
        </CardTitle>
        <CardDescription>
          {progress
            ? `${done} of ${steps.length} steps done. The numbers are read from your database.`
            : "Preview mode: connect the database to track your progress."}
        </CardDescription>
      </CardHeader>
      <CardContent className="gap-0 px-0">
        <ol className="divide-y divide-border border-t border-border">
          {steps.map((step, index) => (
            <li key={step.title}>
              <StepRow step={step} number={index + 1} />
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  )
}

function StepRow({ step, number }: { step: Step; number: number }) {
  const done = step.status?.done ?? false
  const Icon: LucideIcon = done ? CircleCheck : CircleDashed

  return (
    <Link
      href={step.href}
      className="group flex items-start gap-3 px-(--card-spacing) py-3.5 transition-colors hover:bg-muted/60 focus-visible:bg-muted/60"
    >
      <Icon
        className={done ? "mt-0.5 size-5 shrink-0 text-success" : "mt-0.5 size-5 shrink-0 text-muted-foreground"}
        aria-hidden
      />
      <div className="min-w-0 flex-1">
        <p className="font-medium">
          <span className="sr-only">{done ? "Done: " : "To do: "}</span>
          {number}. {step.title}
        </p>
        <p className="mt-0.5 text-[0.8125rem] text-text-secondary">{step.detail}</p>
        <p className="mt-1 text-xs text-muted-foreground">
          {step.status ? step.status.summary : "Not counted in preview mode"}
          {step.phase ? ` · Screens arrive in Phase ${step.phase}` : null}
        </p>
      </div>
      <ArrowRight
        className="mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
        aria-hidden
      />
    </Link>
  )
}
