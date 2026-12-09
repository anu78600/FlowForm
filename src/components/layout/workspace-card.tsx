"use client"

import Link from "next/link"

import { SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar } from "@/components/ui/sidebar"

export interface Workspace {
  name: string
  /**
   * connected: the settings query answered; preview: development without a
   * database; unreachable: a database is configured but the query failed.
   */
  state: "connected" | "preview" | "unreachable"
}

const STATES = {
  connected: { label: "Connected", dot: "bg-status-good" },
  preview: { label: "Preview · no database", dot: "bg-status-warning" },
  unreachable: { label: "Database unreachable", dot: "bg-status-critical" },
} as const satisfies Record<Workspace["state"], { label: string; dot: string }>

/** The organisation this admin works in, at the foot of the sidebar. Opens the settings. */
export function WorkspaceCard({ workspace }: { workspace: Workspace }) {
  const { isMobile, setOpenMobile } = useSidebar()
  const state = STATES[workspace.state]
  const initial = workspace.name.trim().charAt(0).toUpperCase() || "?"

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <SidebarMenuButton
          asChild
          size="lg"
          tooltip={`${workspace.name} · ${state.label}`}
          className="gap-2.5 px-2 ring-1 ring-sidebar-border ring-inset group-data-[collapsible=icon]:ring-0"
        >
          <Link
            href="/admin/settings"
            onClick={() => {
              if (isMobile) setOpenMobile(false)
            }}
          >
            <span
              aria-hidden
              className="flex size-8 shrink-0 items-center justify-center rounded-md bg-white/10 text-sm font-semibold text-white ring-1 ring-white/10 ring-inset"
            >
              {initial}
            </span>
            <span className="grid min-w-0 flex-1 gap-0.5 leading-tight">
              <span className="truncate text-sm font-semibold text-white">{workspace.name}</span>
              <span className="flex min-w-0 items-center gap-1.5 text-xs text-sidebar-muted-foreground">
                <span aria-hidden className={`size-1.5 shrink-0 rounded-full ${state.dot}`} />
                <span className="truncate">{state.label}</span>
              </span>
            </span>
          </Link>
        </SidebarMenuButton>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}
