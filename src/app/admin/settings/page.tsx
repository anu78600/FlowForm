import type { Metadata } from "next"
import { Suspense } from "react"

import { CardSkeleton } from "@/components/feedback/skeletons"
import { PageHeader } from "@/components/layout/page-header"
import { requireAdmin } from "@/server/auth"
import { getSettings, SETTINGS_DEFAULTS } from "@/server/queries/settings"

import { SettingsForm } from "./settings-form"

export const metadata: Metadata = { title: "Settings" }

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Settings" description="Your organisation's name, time zone, regional formats and security." />
      <Suspense
        fallback={
          <div className="flex max-w-3xl flex-col gap-6">
            <CardSkeleton rows={2} />
            <CardSkeleton rows={4} />
          </div>
        }
      >
        <SettingsContent />
      </Suspense>
    </>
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
