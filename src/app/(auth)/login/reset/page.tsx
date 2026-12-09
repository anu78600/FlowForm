import type { Metadata } from "next"
import Link from "next/link"
import { connection } from "next/server"
import { Suspense } from "react"

import { AuthPanel } from "@/components/auth/auth-panel"
import { Notice } from "@/components/feedback/notice"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { getSupabaseConfig, isPreviewMode } from "@/server/env"
import { createSessionClient } from "@/server/supabase/session-client"

import { ResetForm } from "./reset-form"

export const metadata: Metadata = { title: "Choose a new password" }

/** Reached from the emailed reset link, after /auth/confirm has verified it. */
export default function ResetPasswordPage() {
  return (
    <AuthPanel
      title="Choose a new password"
      description="Use at least 12 characters, with upper- and lower-case letters and a number."
    >
      <Suspense fallback={<Skeleton className="h-44 w-full" />}>
        <ResetContent />
      </Suspense>
    </AuthPanel>
  )
}

async function ResetContent() {
  await connection()
  if (isPreviewMode() || !getSupabaseConfig()) {
    return <Notice tone="warning">Password reset needs the database, which isn’t connected yet.</Notice>
  }

  const supabase = await createSessionClient()
  const { data } = await supabase.auth.getClaims()
  if (!data?.claims?.sub) {
    return (
      <div className="flex flex-col gap-4">
        <Notice tone="danger">This reset link has expired or was already used.</Notice>
        <Button asChild variant="outline">
          <Link href="/login/forgot">Request a new link</Link>
        </Button>
      </div>
    )
  }
  return <ResetForm />
}
