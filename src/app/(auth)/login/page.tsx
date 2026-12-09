import type { Metadata, Route } from "next"
import { redirect, unstable_rethrow } from "next/navigation"
import { Suspense } from "react"

import { AuthPanel } from "@/components/auth/auth-panel"
import { Skeleton } from "@/components/ui/skeleton"
import { safeAdminPath } from "@/lib/safe-redirect"
import { getAdminContext } from "@/server/auth"

import { LoginForm, type LoginMessage } from "./login-form"

export const metadata: Metadata = { title: "Sign in" }

const MESSAGES: Record<string, LoginMessage> = {
  "signed-out": { tone: "success", text: "You have signed out." },
  "password-changed": { tone: "success", text: "Your password has been changed. Sign in with your new password." },
  "no-access": {
    tone: "danger",
    text: "This account doesn't have access to FormFlow. Ask the administrator to give you access.",
  },
  "mfa-required": {
    tone: "warning",
    text: "This account must sign in with an authenticator app, which isn't available in this version yet.",
  },
  "link-invalid": { tone: "danger", text: "That link has expired or was already used. Request a new one." },
}

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <AuthPanel
      title="Sign in to FormFlow"
      description="For administrators. People who answer your forms don't need an account: they use the link they were sent."
    >
      <Suspense fallback={<LoginFormSkeleton />}>
        <LoginContent searchParams={searchParams} />
      </Suspense>
    </AuthPanel>
  )
}

async function LoginContent({ searchParams }: Pick<PageProps<"/login">, "searchParams">) {
  const params = await searchParams
  const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value)
  const next = safeAdminPath(first(params.next))

  // Already signed in as an administrator: skip the form. If the check itself
  // fails (database unreachable), show the form; signing in reports the problem.
  const context = await getAdminContext().catch((error: unknown) => {
    // Let Next.js's own control flow (prerender interruption, redirects) through.
    unstable_rethrow(error)
    console.error("[login] could not check the current session:", error)
    return null
  })
  if (context?.status === "admin") redirect(next as Route)

  const key = first(params.error) ?? first(params.notice)
  const message = key ? (MESSAGES[key] ?? null) : null

  return <LoginForm next={next} message={message} preview={context?.status === "preview"} />
}

function LoginFormSkeleton() {
  return (
    <div className="flex flex-col gap-5" aria-busy="true" aria-label="Loading">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-9 w-full" />
      </div>
      <div className="flex flex-col gap-2">
        <Skeleton className="h-4 w-20" />
        <Skeleton className="h-9 w-full" />
      </div>
      <Skeleton className="h-9 w-full" />
    </div>
  )
}
