import { cookies } from "next/headers"
import type { ReactNode } from "react"

import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
import { requireAdmin } from "@/server/auth"
import { getEnvironmentLabel } from "@/server/env"

import { AppSidebar } from "./app-sidebar"
import { PreviewBanner } from "./preview-banner"
import { TopBar } from "./top-bar"
import type { MenuUser } from "./user-menu"

/**
 * The administrator frame. It reads the session, so it renders per request
 * behind the layout's Suspense boundary. Pages check access again themselves:
 * a layout does not re-render on client navigation.
 */
export async function AdminShell({ children }: { children: ReactNode }) {
  const user = await requireAdmin()
  const sidebarOpen = (await cookies()).get("sidebar_state")?.value !== "false"

  const menuUser: MenuUser =
    user.status === "preview"
      ? { name: "Preview mode", email: "", preview: true }
      : { name: user.fullName, email: user.email, preview: false }

  return (
    <SidebarProvider defaultOpen={sidebarOpen}>
      <AppSidebar />
      <SidebarInset className="min-w-0 bg-background">
        <TopBar user={menuUser} environment={getEnvironmentLabel()} />
        {user.status === "preview" ? <PreviewBanner /> : null}
        <div className="mx-auto w-full max-w-[1440px] flex-1 p-4 lg:p-6">{children}</div>
      </SidebarInset>
    </SidebarProvider>
  )
}
