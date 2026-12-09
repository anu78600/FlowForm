import { describe, expect, it } from "vitest"

import { initialsFor } from "@/lib/initials"

describe("avatar initials", () => {
  it.each([
    ["Asha Rao", "", "AR"],
    ["  Asha   Kumari Rao ", "", "AR"],
    ["Asha", "", "AS"],
    [null, "asha.rao@example.com", "AR"],
    [null, "asha@example.com", "AS"],
    ["", "a_b@example.com", "AB"],
    [null, "", "?"],
  ])("%s / %s → %s", (name, email, expected) => {
    expect(initialsFor(name, email)).toBe(expected)
  })
})
