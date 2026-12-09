import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import { SidebarTrigger } from "@/components/ui/sidebar"

import { Breadcrumbs } from "./breadcrumbs"
import { CommandMenu } from "./command-menu"
import { UserMenu, type MenuUser } from "./user-menu"

/** Translucent over the canvas, so content scrolls under it rather than being cut off by a hard edge. */
export function TopBar({ user, environment }: { user: MenuUser; environment: string | null }) {
  return (
    <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center gap-2 border-b border-border/70 bg-background/85 px-4 backdrop-blur-xl supports-backdrop-filter:bg-background/70 lg:px-6">
      <SidebarTrigger className="-ml-1.5" />
      <Separator orientation="vertical" className="mr-1 data-vertical:h-5 data-vertical:self-center" />
      <Breadcrumbs />
      <div className="ml-auto flex shrink-0 items-center gap-2">
        <CommandMenu />
        {environment ? (
          <Badge variant="outline" className="hidden border-warning/25 bg-warning-bg text-warning md:inline-flex">
            {environment}
          </Badge>
        ) : null}
        <UserMenu user={user} />
      </div>
    </header>
  )
}
