import { DatabaseZap } from "lucide-react"
import type { Metadata } from "next"

export const metadata: Metadata = { title: "Setup required" }

/**
 * Reached only when the server has no database configuration. The proxy
 * answers admin routes with a 503 in production before this page is needed;
 * this page covers anything that slips past it.
 */
export default function NotConfiguredPage() {
  return (
    <main className="flex min-h-svh items-center justify-center p-6">
      <div className="flex max-w-md flex-col items-center text-center">
        <div className="mb-4 flex size-16 items-center justify-center rounded-full bg-warning-bg">
          <DatabaseZap className="size-8 text-warning" strokeWidth={1.75} aria-hidden />
        </div>
        <h1 className="text-xl font-semibold">FormFlow is not connected to its database</h1>
        <p className="mt-2 text-sm text-text-secondary">
          The server has no Supabase configuration, so sign-in and data are unavailable. The administrator needs to set{" "}
          <span className="code-id">SUPABASE_URL</span> and <span className="code-id">SUPABASE_PUBLISHABLE_KEY</span>{" "}
          and restart the app. The README explains each step.
        </p>
      </div>
    </main>
  )
}
