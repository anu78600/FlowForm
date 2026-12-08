import { ClipboardList } from "lucide-react"
import Link from "next/link"

import {
  Sidebar,
  SidebarContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar"

import { NavMain } from "./nav-main"

export function AppSidebar() {
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="h-14 justify-center border-b border-sidebar-border py-0">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild tooltip="FormFlow" className="hover:bg-transparent active:bg-transparent">
              <Link href="/admin" aria-label="FormFlow, go to the overview">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
                  <ClipboardList className="size-3.5!" aria-hidden />
                </span>
                <span className="text-[0.9375rem] font-semibold tracking-tight text-foreground">FormFlow</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent className="py-2">
        <NavMain />
      </SidebarContent>
      <SidebarRail />
    </Sidebar>
  )
}
