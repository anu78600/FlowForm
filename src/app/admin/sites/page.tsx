import { MapPin, Plus, Upload } from "lucide-react"
import type { Metadata } from "next"
import { Suspense } from "react"

import { ModulePending } from "@/components/feedback/module-pending"
import { CardSkeleton } from "@/components/feedback/skeletons"
import { PageHeader } from "@/components/layout/page-header"
import { Button } from "@/components/ui/button"
import { requireAdmin } from "@/server/auth"
import { countRows } from "@/server/queries/counts"

export const metadata: Metadata = { title: "Sites & locations" }

export default function SitesPage() {
  return (
    <>
      <PageHeader
        title="Sites & locations"
        description="The places your recurring reports come from, such as sites, branches or stores, each with its own ID and the person who reports for it."
      />
      <Suspense fallback={<CardSkeleton />}>
        <SitesContent />
      </Suspense>
    </>
  )
}

async function SitesContent() {
  const admin = await requireAdmin()
  const existing = admin.status === "admin" ? await countRows(admin, "sites") : null

  return (
    <ModulePending
      icon={MapPin}
      emptyTitle="No sites or locations yet"
      noun={["site", "sites"]}
      existing={existing}
      description="Import them from an Excel or CSV file, check every row before saving, then assign each one to the person who reports for it."
      action={
        <div className="flex flex-wrap justify-center gap-2">
          <Button disabled>
            <Upload data-icon="inline-start" aria-hidden />
            Import sites
          </Button>
          <Button variant="outline" disabled>
            <Plus data-icon="inline-start" aria-hidden />
            Add site
          </Button>
        </div>
      }
      phase={6}
      phaseText="Site management and import arrive with recurring reports"
    />
  )
}
