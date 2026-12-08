import {
  CalendarRange,
  ChartColumn,
  FilePlus2,
  FileText,
  Inbox,
  LayoutDashboard,
  MapPin,
  ScrollText,
  Settings,
  Users,
  type LucideIcon,
} from "lucide-react"
import type { Route } from "next"

/**
 * The admin navigation: one entry per module. The sidebar, the breadcrumbs and
 * the tests all read this list, so a module is added in one place.
 */

export interface NavItem {
  title: string
  href: Route
  icon: LucideIcon
  /** "exact" for the overview; everything else also matches its sub-pages. */
  match?: "exact" | "prefix"
}

export interface NavGroup {
  label: string | null
  items: NavItem[]
}

export const navGroups: NavGroup[] = [
  {
    label: null,
    items: [{ title: "Overview", href: "/admin", icon: LayoutDashboard, match: "exact" }],
  },
  {
    label: "Forms",
    items: [
      { title: "Forms", href: "/admin/forms", icon: FileText },
      { title: "Create form", href: "/admin/forms/create", icon: FilePlus2 },
    ],
  },
  {
    label: "Collection",
    items: [
      { title: "Responses", href: "/admin/responses", icon: Inbox },
      { title: "Reporting periods", href: "/admin/periods", icon: CalendarRange },
      { title: "Analytics", href: "/admin/analytics", icon: ChartColumn },
    ],
  },
  {
    label: "Directory",
    items: [
      { title: "Sites & locations", href: "/admin/sites", icon: MapPin },
      { title: "Users & access", href: "/admin/users", icon: Users },
    ],
  },
  {
    label: "System",
    items: [
      { title: "Audit logs", href: "/admin/audit-logs", icon: ScrollText },
      { title: "Settings", href: "/admin/settings", icon: Settings },
    ],
  },
]

export const navItems: NavItem[] = navGroups.flatMap((group) => group.items)

function matches(href: string, pathname: string, match: NavItem["match"]) {
  if (match === "exact") return pathname === href
  return pathname === href || pathname.startsWith(`${href}/`)
}

/**
 * The single item to highlight for a path: the longest matching href wins, so
 * /admin/forms/create highlights "Create form", not "Forms".
 */
export function activeNavItem(pathname: string): NavItem | null {
  let best: NavItem | null = null
  for (const item of navItems) {
    if (matches(item.href, pathname, item.match) && (!best || item.href.length > best.href.length)) {
      best = item
    }
  }
  return best
}

export interface Crumb {
  title: string
  href: Route | null
}

/**
 * Breadcrumbs for an admin path: the module, then any known sub-page. Unknown
 * trailing segments (record IDs) are shown as "Details" until their page
 * supplies a name.
 */
export function breadcrumbsFor(pathname: string): Crumb[] {
  const path = pathname.replace(/\/+$/, "") || "/"
  const item = activeNavItem(path)
  if (!item) return []
  if (item.href === "/admin") return [{ title: "Overview", href: null }]

  const parent = item.href === "/admin/forms/create" ? navItems.find((i) => i.href === "/admin/forms") : null
  const crumbs: Crumb[] = parent ? [{ title: parent.title, href: parent.href }] : []

  if (path === item.href) {
    crumbs.push({ title: item.title, href: null })
  } else {
    crumbs.push({ title: item.title, href: item.href })
    crumbs.push({ title: "Details", href: null })
  }
  return crumbs
}
