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
        description="Every construction site, its Site ID, region, contract value weight and the in-charge who reports for it."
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
      emptyTitle="No sites yet"
      noun={["site", "sites"]}
      existing={existing}
      description="Import all your sites from an Excel or CSV file, check every row before saving, then assign each site to its in-charge."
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
      phase={3}
      phaseText="Site management and import arrive with sites and in-charges"
    />
  )
}
