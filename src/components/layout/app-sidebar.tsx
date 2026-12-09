import Link from "next/link"

import { BrandMark } from "@/components/brand/brand-mark"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar"

import { NavMain } from "./nav-main"
import { WorkspaceCard, type Workspace } from "./workspace-card"

/** The ink navigation panel: brand, primary action, modules, and the workspace at the foot. */
export function AppSidebar({ workspace }: { workspace: Workspace }) {
  return (
    <Sidebar collapsible="icon" className="border-sidebar-border">
      <SidebarHeader className="h-14 justify-center border-b border-sidebar-border py-0">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              asChild
              size="lg"
              tooltip="FormFlow"
              className="h-10 gap-2.5 px-1 hover:bg-transparent active:bg-transparent"
            >
              <Link href="/admin" aria-label="FormFlow, go to the overview">
                <BrandMark />
                <span className="grid min-w-0 leading-tight">
                  <span className="text-[0.9375rem] font-bold tracking-[-0.01em] text-white">FormFlow</span>
                  <span className="text-[0.6875rem] font-medium text-sidebar-muted-foreground">
                    Forms &amp; surveys
                  </span>
                </span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent className="gap-0">
        <NavMain />
      </SidebarContent>
      <SidebarFooter className="p-2 pb-3">
        <WorkspaceCard workspace={workspace} />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}
