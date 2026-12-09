import type { Metadata } from "next"
import { Suspense } from "react"

import { CardSkeleton } from "@/components/feedback/skeletons"
import { PageHeader } from "@/components/layout/page-header"
import { Skeleton } from "@/components/ui/skeleton"
import { requireAdmin } from "@/server/auth"
import { getSettings, SETTINGS_DEFAULTS } from "@/server/queries/settings"

import { SettingsForm } from "./settings-form"

export const metadata: Metadata = { title: "Settings" }

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Settings" description="Your organisation's name, time zone, regional formats and security." />
      <Suspense fallback={<SettingsSkeleton />}>
        <SettingsContent />
      </Suspense>
    </>
  )
}

/** Shaped like the sections: a label column and a card of fields. */
function SettingsSkeleton() {
  return (
    <div className="flex max-w-5xl flex-col" aria-busy="true" aria-label="Loading">
      {[2, 4, 2].map((rows, index) => (
        <div
          key={index}
          className="grid gap-x-10 gap-y-4 border-t border-border py-8 first:border-t-0 first:pt-0 md:grid-cols-[minmax(0,16rem)_minmax(0,1fr)]"
        >
          <div>
            <Skeleton className="h-4 w-28" />
            <Skeleton className="mt-2 h-4 w-56 max-w-full" />
          </div>
          <CardSkeleton rows={rows} />
        </div>
      ))}
    </div>
  )
}

async function SettingsContent() {
  const admin = await requireAdmin()
  const settings = admin.status === "admin" ? await getSettings(admin) : SETTINGS_DEFAULTS

  return (
    <SettingsForm
      readOnly={admin.status === "preview"}
      saved={{
        organization_name: settings.organization_name,
        timezone: settings.timezone,
        locale: settings.locale,
        default_phone_country: settings.default_phone_country,
        week_starts_on: settings.week_starts_on,
        default_confirmation_message: settings.default_confirmation_message,
        audit_retention_days: settings.audit_retention_days,
        require_admin_mfa: settings.require_admin_mfa,
      }}
    />
  )
}
