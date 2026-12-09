import { DatabaseZap } from "lucide-react"
import type { Metadata } from "next"

import { BrandMark } from "@/components/brand/brand-mark"

export const metadata: Metadata = { title: "Setup required" }

/**
 * Reached only when the server has no database configuration. The proxy
 * answers admin routes with a 503 in production before this page is needed;
 * this page covers anything that slips past it.
 */
export default function NotConfiguredPage() {
  return (
    <main className="relative isolate flex min-h-svh flex-col items-center justify-center overflow-hidden p-6">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 dot-grid [mask-image:radial-gradient(ellipse_520px_360px_at_50%_45%,#000_15%,transparent_100%)]"
      />
      <div className="absolute top-6 left-6 flex items-center gap-2.5 sm:top-10 sm:left-12">
        <BrandMark />
        <span className="text-[1.0625rem] font-bold tracking-[-0.01em]">FormFlow</span>
      </div>
      <div className="flex max-w-md flex-col items-center text-center">
        <div className="mb-5 flex size-14 items-center justify-center rounded-2xl bg-card text-warning shadow-md ring-1 ring-border">
          <DatabaseZap className="size-6" aria-hidden />
        </div>
        <h1 className="text-2xl leading-8 font-semibold tracking-[-0.02em] text-balance">
          FormFlow is not connected to its database
        </h1>
        <p className="mt-3 text-sm leading-6 text-text-secondary">
          The server has no Supabase configuration, so sign-in and data are unavailable. The administrator needs to set{" "}
          <span className="code-id">SUPABASE_URL</span> and <span className="code-id">SUPABASE_PUBLISHABLE_KEY</span>{" "}
          and restart the app. The README explains each step.
        </p>
      </div>
    </main>
  )
}
