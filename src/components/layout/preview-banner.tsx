import { Eye } from "lucide-react"

/** Shown on every admin page while `next dev` runs without a database. */
export function PreviewBanner() {
  return (
    <div
      role="status"
      className="flex items-start gap-2.5 border-b border-warning/20 bg-warning-bg px-4 py-2.5 lg:px-6"
    >
      <Eye className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
      <p className="text-[0.8125rem] leading-[1.125rem] text-warning">
        <strong className="font-semibold">Preview mode.</strong> No database is connected, so every list is empty and
        nothing can be saved. Connect Supabase to sign in and work with real data; the README explains how.
      </p>
    </div>
  )
}
