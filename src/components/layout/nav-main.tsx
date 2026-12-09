"use client"

import { Plus } from "lucide-react"
import Link from "next/link"
import { usePathname } from "next/navigation"

import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar"

import { activeNavItem, createFormAction, navGroups } from "./nav-config"

export function NavMain() {
  const pathname = usePathname()
  const active = activeNavItem(pathname)
  const { isMobile, setOpenMobile } = useSidebar()

  function closeMobileSheet() {
    if (isMobile) setOpenMobile(false)
  }

  return (
    <>
      <SidebarGroup className="pt-3 pb-2">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              asChild
              tooltip={createFormAction.title}
              className="h-9 justify-center gap-2 bg-primary font-semibold text-primary-foreground shadow-[inset_0_1px_0_rgb(255_255_255/0.16),0_1px_2px_rgb(0_0_0/0.4)] group-data-[collapsible=icon]:justify-start hover:bg-primary-hover hover:text-primary-foreground active:bg-primary-hover active:text-primary-foreground"
            >
              <Link href={createFormAction.href} onClick={closeMobileSheet}>
                <Plus aria-hidden />
                <span>{createFormAction.title}</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarGroup>

      {navGroups.map((group, index) => (
        <SidebarGroup key={group.label ?? index} className="py-1.5">
          {group.label ? (
            <SidebarGroupLabel className="h-7 px-2.5 text-[0.6875rem] font-semibold tracking-[0.08em] text-sidebar-muted-foreground uppercase">
              {group.label}
            </SidebarGroupLabel>
          ) : null}
          <SidebarGroupContent>
            <SidebarMenu className="gap-0.5">
              {group.items.map((item) => {
                const isActive = active?.href === item.href
                return (
                  <SidebarMenuItem key={item.href}>
                    <SidebarMenuButton
                      asChild
                      isActive={isActive}
                      tooltip={item.title}
                      className="relative h-9 gap-3 px-2.5 font-medium text-sidebar-foreground transition-[width,height,padding,color,background-color] duration-150 before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-r-full before:bg-sidebar-primary before:opacity-0 group-data-[collapsible=icon]:before:hidden data-active:bg-sidebar-active data-active:text-sidebar-active-foreground data-active:before:opacity-100 data-active:hover:bg-sidebar-active data-active:hover:text-sidebar-active-foreground [&>svg]:text-sidebar-muted-foreground hover:[&>svg]:text-sidebar-accent-foreground data-active:[&>svg]:text-sidebar-primary data-active:hover:[&>svg]:text-sidebar-primary"
                    >
                      <Link
                        href={item.href}
                        // "page" on the page itself; "true" on the module a sub-page belongs to
                        aria-current={isActive ? (pathname === item.href ? "page" : "true") : undefined}
                        onClick={closeMobileSheet}
                      >
                        <item.icon aria-hidden />
                        <span>{item.title}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                )
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      ))}
    </>
  )
}
