import { ArrowUpRight } from "lucide-react"
import type { Metadata } from "next"
import { unstable_rethrow } from "next/navigation"
import { Suspense } from "react"

import { VersionLogSkeleton } from "@/components/feedback/skeletons"
import { PageHeader } from "@/components/layout/page-header"
import { Button } from "@/components/ui/button"
import { VersionLog } from "@/components/version-log/version-log"
import { releases, REPOSITORY_URL, upNext } from "@/lib/changelog"
import { DEFAULT_REGION } from "@/lib/dates"
import { requireAdmin, type AdminUser, type PreviewUser } from "@/server/auth"
import { getSettings } from "@/server/queries/settings"

export const metadata: Metadata = { title: "Version log" }

// One reading column, so the header's button lines up with the cards.
export default function VersionLogPage() {
  return (
    <div className="max-w-4xl">
      <PageHeader
        title="Version log"
        description="What changed in each version of FormFlow, newest first. Each version links to its exact code changes."
        actions={
          <Button asChild variant="outline">
            <a href={`${REPOSITORY_URL}/commits/main`} target="_blank" rel="noreferrer">
              All changes on GitHub
              <ArrowUpRight data-icon="inline-end" aria-hidden />
              <span className="sr-only">(opens in a new tab)</span>
            </a>
          </Button>
        }
      />
      <Suspense fallback={<VersionLogSkeleton />}>
        <VersionLogContent />
      </Suspense>
    </div>
  )
}

async function VersionLogContent() {
  const admin = await requireAdmin()
  return <VersionLog releases={releases} upNext={upNext} locale={await dateLocale(admin)} />
}

/**
 * Dates follow the organisation's format. The log itself needs no database,
 * so if the settings can't be read it still shows, in the default format (the
 * shell has already logged the failure).
 */
async function dateLocale(admin: AdminUser | PreviewUser): Promise<string> {
  if (admin.status === "preview") return DEFAULT_REGION.locale
  try {
    return (await getSettings(admin)).locale
  } catch (error) {
    unstable_rethrow(error)
    return DEFAULT_REGION.locale
  }
}
