import { existsSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import { activeNavItem, breadcrumbsFor, navGroups, navItems } from "@/components/layout/nav-config"

describe("admin navigation", () => {
  it("lists every module in the design-system order", () => {
    expect(navGroups.map((group) => group.label)).toEqual([null, "Forms", "Collection", "Directory", "System"])
    expect(navItems.map((item) => item.title)).toEqual([
      "Overview",
      "Forms",
      "Create form",
      "Responses",
      "Reporting periods",
      "Analytics",
      "Sites & locations",
      "Users & access",
      "Audit logs",
      "Settings",
    ])
  })

  it.each(navItems.map((item) => [item.title, item.href] as const))("%s has a page at %s", (_title, href) => {
    const file = path.join(process.cwd(), "src", "app", ...href.split("/").filter(Boolean), "page.tsx")
    expect(existsSync(file), `missing ${path.relative(process.cwd(), file)}`).toBe(true)
  })

  it("highlights the most specific item", () => {
    expect(activeNavItem("/admin")?.title).toBe("Overview")
    expect(activeNavItem("/admin/forms")?.title).toBe("Forms")
    expect(activeNavItem("/admin/forms/create")?.title).toBe("Create form")
    expect(activeNavItem("/admin/forms/1234/edit")?.title).toBe("Forms")
    expect(activeNavItem("/admin/settings")?.title).toBe("Settings")
    expect(activeNavItem("/admin/sitesx")).toBeNull()
    expect(activeNavItem("/login")).toBeNull()
  })

  it("builds breadcrumbs", () => {
    expect(breadcrumbsFor("/admin")).toEqual([{ title: "Overview", href: null }])
    expect(breadcrumbsFor("/admin/sites")).toEqual([{ title: "Sites & locations", href: null }])
    expect(breadcrumbsFor("/admin/forms/create")).toEqual([
      { title: "Forms", href: "/admin/forms" },
      { title: "Create form", href: null },
    ])
    expect(breadcrumbsFor("/admin/responses/abc")).toEqual([
      { title: "Responses", href: "/admin/responses" },
      { title: "Details", href: null },
    ])
    expect(breadcrumbsFor("/admin/forms/")).toEqual([{ title: "Forms", href: null }])
  })
})
