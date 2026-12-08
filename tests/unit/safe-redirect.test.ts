import { describe, expect, it } from "vitest"

import { safeAdminPath } from "@/lib/safe-redirect"

describe("safeAdminPath", () => {
  it.each([
    ["/admin", "/admin"],
    ["/admin/forms", "/admin/forms"],
    ["/admin/responses?form=abc&page=2", "/admin/responses?form=abc&page=2"],
    ["/admin?tab=links", "/admin?tab=links"],
    ["/admin/forms#versions", "/admin/forms"],
  ])("keeps the admin path %s", (input, expected) => {
    expect(safeAdminPath(input)).toBe(expected)
  })

  it.each([
    ["an external URL", "https://evil.example.com/admin"],
    ["a protocol-relative URL", "//evil.example.com/admin"],
    ["a backslash trick", "/\\evil.example.com"],
    ["a backslash inside the path", "/admin\\..\\..\\login"],
    ["a path outside the admin area", "/login"],
    ["a look-alike prefix", "/administrator"],
    ["dot segments leaving the admin area", "/admin/../login"],
    ["encoded dot segments", "/admin/%2e%2e/login"],
    ["a javascript: URL", "javascript:alert(1)"],
    ["control characters", "/admin\n/forms"],
    ["an empty string", ""],
    ["a non-string", 42],
    ["undefined", undefined],
  ])("rejects %s", (_label, input) => {
    expect(safeAdminPath(input)).toBe("/admin")
  })

  it("uses the given fallback", () => {
    expect(safeAdminPath("/login", "/admin/settings")).toBe("/admin/settings")
  })
})
