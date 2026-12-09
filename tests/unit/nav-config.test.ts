import { existsSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import { activeNavItem, breadcrumbsFor, navActions, navGroups, navItems } from "@/components/layout/nav-config"

describe("admin navigation", () => {
  it("lists every module in the design-system order", () => {
    expect(navGroups.map((group) => group.label)).toEqual([null, "Results", "Organisation", "System"])
    expect(navItems.map((item) => item.title)).toEqual([
      "Overview",
      "Forms",
      "Responses",
      "Analytics",
      "People & access",
      "Sites & locations",
      "Reporting periods",
      "Audit logs",
      "Version log",
      "Settings",
    ])
    expect(navActions.map((action) => action.title)).toEqual(["Create form"])
  })

  it("never repeats a title or a destination (the command menu keys on both)", () => {
    const links = [...navItems, ...navActions]
    expect(new Set(links.map((link) => link.title)).size).toBe(links.length)
    expect(new Set(links.map((link) => link.href)).size).toBe(links.length)
  })

  it.each([...navItems, ...navActions].map((link) => [link.title, link.href] as const))(
    "%s has a page at %s",
    (_title, href) => {
      const file = path.join(process.cwd(), "src", "app", ...href.split("/").filter(Boolean), "page.tsx")
      expect(existsSync(file), `missing ${path.relative(process.cwd(), file)}`).toBe(true)
    },
  )

  it("highlights the module a page belongs to", () => {
    expect(activeNavItem("/admin")?.title).toBe("Overview")
    expect(activeNavItem("/admin/forms")?.title).toBe("Forms")
    expect(activeNavItem("/admin/forms/create")?.title).toBe("Forms")
    expect(activeNavItem("/admin/forms/1234/edit")?.title).toBe("Forms")
    expect(activeNavItem("/admin/users")?.title).toBe("People & access")
    expect(activeNavItem("/admin/settings")?.title).toBe("Settings")
    expect(activeNavItem("/admin/sitesx")).toBeNull()
    expect(activeNavItem("/login")).toBeNull()
  })

  it("builds breadcrumbs", () => {
    expect(breadcrumbsFor("/admin")).toEqual([{ title: "Overview", href: null }])
    expect(breadcrumbsFor("/admin/")).toEqual([{ title: "Overview", href: null }])
    expect(breadcrumbsFor("/admin/sites")).toEqual([{ title: "Sites & locations", href: null }])
    expect(breadcrumbsFor("/admin/users")).toEqual([{ title: "People & access", href: null }])
    expect(breadcrumbsFor("/admin/version-log")).toEqual([{ title: "Version log", href: null }])
    expect(breadcrumbsFor("/admin/forms/create")).toEqual([
      { title: "Forms", href: "/admin/forms" },
      { title: "Create form", href: null },
    ])
    expect(breadcrumbsFor("/admin/responses/abc")).toEqual([
      { title: "Responses", href: "/admin/responses" },
      { title: "Details", href: null },
    ])
    expect(breadcrumbsFor("/admin/forms/")).toEqual([{ title: "Forms", href: null }])
    expect(breadcrumbsFor("/admin/forms/try")).toEqual([
      { title: "Forms", href: "/admin/forms" },
      { title: "Try the builder", href: null },
    ])
    expect(breadcrumbsFor("/admin/forms/abc/edit")).toEqual([
      { title: "Forms", href: "/admin/forms" },
      { title: "Details", href: "/admin/forms/abc" },
      { title: "Edit", href: null },
    ])
    expect(breadcrumbsFor("/admin/forms/abc/somewhere")).toEqual([
      { title: "Forms", href: "/admin/forms" },
      { title: "Details", href: null },
    ])
    expect(breadcrumbsFor("/login")).toEqual([])
  })
})
