import {
  CalendarRange,
  ChartColumn,
  FilePlus2,
  FileText,
  History,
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
 * The admin navigation: one entry per module, plus the actions that live under
 * a module. The sidebar, the command menu, the breadcrumbs and the tests all
 * read these lists, so a module is added in one place.
 */

export interface NavLink {
  title: string
  href: Route
  icon: LucideIcon
  /** Extra words the command menu matches, besides the title. */
  keywords?: string[]
}

export interface NavItem extends NavLink {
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
    items: [
      {
        title: "Overview",
        href: "/admin",
        icon: LayoutDashboard,
        match: "exact",
        keywords: ["home", "dashboard", "getting started"],
      },
      { title: "Forms", href: "/admin/forms", icon: FileText, keywords: ["surveys", "questionnaires", "builder"] },
    ],
  },
  {
    label: "Results",
    items: [
      {
        title: "Responses",
        href: "/admin/responses",
        icon: Inbox,
        keywords: ["submissions", "answers", "reports", "export"],
      },
      {
        title: "Analytics",
        href: "/admin/analytics",
        icon: ChartColumn,
        keywords: ["charts", "insights", "dashboard"],
      },
    ],
  },
  {
    label: "Organisation",
    items: [
      {
        title: "People & access",
        href: "/admin/users",
        icon: Users,
        keywords: ["users", "respondents", "administrators", "personal links"],
      },
      { title: "Sites & locations", href: "/admin/sites", icon: MapPin, keywords: ["places", "projects", "import"] },
      {
        title: "Reporting periods",
        href: "/admin/periods",
        icon: CalendarRange,
        keywords: ["weeks", "cycles", "deadlines", "schedule"],
      },
    ],
  },
  {
    label: "System",
    items: [
      {
        title: "Audit logs",
        href: "/admin/audit-logs",
        icon: ScrollText,
        keywords: ["history", "activity", "security"],
      },
      {
        title: "Version log",
        href: "/admin/version-log",
        icon: History,
        keywords: ["what's new", "changelog", "release notes", "updates", "changes", "versions"],
      },
      {
        title: "Settings",
        href: "/admin/settings",
        icon: Settings,
        keywords: ["organisation", "time zone", "security", "preferences"],
      },
    ],
  },
]

export const navItems: NavItem[] = navGroups.flatMap((group) => group.items)

/** The sidebar's primary button. */
export const createFormAction: NavLink = {
  title: "Create form",
  href: "/admin/forms/create",
  icon: FilePlus2,
  keywords: ["new", "add", "survey", "questionnaire"],
}

/** Things to do rather than places to go: the command menu's first group. */
export const navActions: NavLink[] = [createFormAction]

function matches(href: string, pathname: string, match: NavItem["match"]) {
  if (match === "exact") return pathname === href
  return pathname === href || pathname.startsWith(`${href}/`)
}

/**
 * The single item to highlight for a path: the longest matching href wins, so
 * /admin/forms/create highlights "Forms", the module it belongs to.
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

/** Sub-pages with a name of their own: the actions, which live under a module, and a few more. */
const subPageTitles = new Map<string, string>([
  ...navActions.map((action): [string, string] => [action.href, action.title]),
  ["/admin/forms/try", "Try the builder"],
])

/** Pages of a record, by their last segment: /admin/forms/<id>/edit. */
const recordPageTitles = new Map<string, string>([["edit", "Edit"]])

/**
 * Breadcrumbs for an admin path: the module, then the sub-page. Unknown
 * trailing segments (record IDs) are shown as "Details" until their page
 * supplies a name; a record's own pages (its editor) come after it.
 */
export function breadcrumbsFor(pathname: string): Crumb[] {
  const path = pathname.replace(/\/+$/, "") || "/"
  const item = activeNavItem(path)
  if (!item) return []
  if (path === item.href) return [{ title: item.title, href: null }]
  const parent: Crumb = { title: item.title, href: item.href }
  const named = subPageTitles.get(path)
  if (named) return [parent, { title: named, href: null }]
  const [record, page, ...rest] = path.slice(item.href.length + 1).split("/")
  const pageTitle = page === undefined ? undefined : recordPageTitles.get(page)
  if (record && pageTitle && rest.length === 0) {
    return [parent, { title: "Details", href: `${item.href}/${record}` as Route }, { title: pageTitle, href: null }]
  }
  return [parent, { title: "Details", href: null }]
}
