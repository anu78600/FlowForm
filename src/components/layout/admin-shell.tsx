import { cookies } from "next/headers"
import { unstable_rethrow } from "next/navigation"
import type { ReactNode } from "react"

import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
import { requireAdmin, type AdminUser, type PreviewUser } from "@/server/auth"
import { getEnvironmentLabel } from "@/server/env"
import { getSettings, SETTINGS_DEFAULTS } from "@/server/queries/settings"

import { AppSidebar } from "./app-sidebar"
import { PreviewBanner } from "./preview-banner"
import { MAIN_CONTENT_ID, SkipLink } from "./skip-link"
import { TopBar } from "./top-bar"
import type { MenuUser } from "./user-menu"
import type { Workspace } from "./workspace-card"

/**
 * The organisation name for the sidebar. The settings query is shared with the
 * page (React cache), and a failure here only dims the card: the page reports
 * its own errors.
 */
async function loadWorkspace(user: AdminUser | PreviewUser): Promise<Workspace> {
  if (user.status === "preview") return { name: SETTINGS_DEFAULTS.organization_name, state: "preview" }
  try {
    const settings = await getSettings(user)
    return { name: settings.organization_name, state: "connected" }
  } catch (error) {
    unstable_rethrow(error)
    console.error("[shell] could not load the workspace settings:", error)
    return { name: SETTINGS_DEFAULTS.organization_name, state: "unreachable" }
  }
}

/**
 * The administrator frame. It reads the session, so it renders per request
 * behind the layout's Suspense boundary. Pages check access again themselves:
 * a layout does not re-render on client navigation.
 */
export async function AdminShell({ children }: { children: ReactNode }) {
  const user = await requireAdmin()
  const [cookieStore, workspace] = await Promise.all([cookies(), loadWorkspace(user)])
  const sidebarOpen = cookieStore.get("sidebar_state")?.value !== "false"

  const menuUser: MenuUser =
    user.status === "preview"
      ? { name: "Preview mode", email: "", preview: true }
      : { name: user.fullName, email: user.email, preview: false }

  return (
    <SidebarProvider defaultOpen={sidebarOpen}>
      <SkipLink />
      <AppSidebar workspace={workspace} />
      <SidebarInset className="min-w-0 bg-background">
        <TopBar user={menuUser} environment={getEnvironmentLabel()} />
        {user.status === "preview" ? <PreviewBanner /> : null}
        {/* scroll-mt clears the sticky top bar when the skip link jumps here */}
        <div
          id={MAIN_CONTENT_ID}
          tabIndex={-1}
          className="mx-auto w-full max-w-[1440px] flex-1 scroll-mt-14 p-4 outline-none lg:p-6"
        >
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  )
}
