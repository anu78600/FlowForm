import { Suspense } from "react"

import { AdminShellSkeleton } from "@/components/feedback/skeletons"
import { AdminShell } from "@/components/layout/admin-shell"

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <Suspense fallback={<AdminShellSkeleton />}>
      <AdminShell>{children}</AdminShell>
    </Suspense>
  )
}
