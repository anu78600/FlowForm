import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import {
  keyFromTitle,
  OPTION_VALUE_PATTERN,
  optionValueFromLabel,
  parseOptionLines,
  QUESTION_KEY_PATTERN,
  uniqueQuestionKey,
} from "@/lib/forms/keys"
import { isQuestionType, QUESTION_GROUPS, QUESTION_TYPE_INFO, QUESTION_TYPES } from "@/lib/forms/question-types"
import { availableSlug, copySlug, SLUG_PATTERN, slugFromTitle, slugSchema } from "@/lib/validators/slug"

describe("question types", () => {
  it("lists the database enum's types in the same order", () => {
    const sql = readFileSync(
      path.join(process.cwd(), "supabase/migrations/20261208000001_extensions_and_types.sql"),
      "utf8",
    )
    const body = /create type public\.question_type as enum \(([^)]*)\)/.exec(sql)?.[1] ?? ""
    const enumValues = [...body.matchAll(/'([a-z_]+)'/g)].map((match) => match[1])
    expect(enumValues).toHaveLength(16)
    expect([...QUESTION_TYPES]).toEqual(enumValues)
  })

  it("puts every type in exactly one palette group", () => {
    const grouped = QUESTION_GROUPS.flatMap((group) => group.types)
    expect([...grouped].sort()).toEqual([...QUESTION_TYPES].sort())
    for (const group of QUESTION_GROUPS) {
      for (const type of group.types) expect(QUESTION_TYPE_INFO[type].group).toBe(group.group)
    }
  })

  it("marks only the choice types as having options, and only layout blocks as unanswerable", () => {
    const withOptions = QUESTION_TYPES.filter((type) => QUESTION_TYPE_INFO[type].hasOptions)
    expect(withOptions).toEqual(["dropdown", "single_choice", "multiple_choice"])
    const unanswerable = QUESTION_TYPES.filter((type) => !QUESTION_TYPE_INFO[type].answerable)
    expect(unanswerable).toEqual(["section", "info"])
  })

  it("gives every answerable type a kind of answer, and layout blocks none", () => {
    for (const type of QUESTION_TYPES) {
      const info = QUESTION_TYPE_INFO[type]
      expect(info.answerKind === "none", type).toBe(!info.answerable)
    }
    expect(QUESTION_TYPE_INFO.rating.answerKind).toBe(QUESTION_TYPE_INFO.percentage.answerKind)
    expect(QUESTION_TYPE_INFO.dropdown.answerKind).not.toBe(QUESTION_TYPE_INFO.multiple_choice.answerKind)
  })

  it("recognises type names", () => {
    expect(isQuestionType("rating")).toBe(true)
    expect(isQuestionType("matrix")).toBe(false)
    expect(isQuestionType(3)).toBe(false)
  })
})

describe("question keys", () => {
  it("are made from titles, without accents or punctuation", () => {
    expect(keyFromTitle("How many workers were on site?")).toBe("how_many_workers_were_on_site")
    expect(keyFromTitle("Café opening hours")).toBe("cafe_opening_hours")
    expect(keyFromTitle("  Crème brûlée -- rating!  ")).toBe("creme_brulee_rating")
  })

  it("start with a letter", () => {
    expect(keyFromTitle("2026 budget")).toBe("q_2026_budget")
    expect(keyFromTitle("कितने मजदूर")).toBe("question")
    expect(keyFromTitle("")).toBe("question")
  })

  it("are cut at a word boundary when the title is long", () => {
    const key = keyFromTitle("Describe every safety incident that happened on the site during this reporting week")
    expect(key.length).toBeLessThanOrEqual(40)
    expect(key).toBe("describe_every_safety_incident_that")
    expect(key).toMatch(QUESTION_KEY_PATTERN)
  })

  it("avoid keys that are taken", () => {
    expect(keyFromTitle("Site name", ["site_name"])).toBe("site_name_2")
    expect(keyFromTitle("Site name", ["site_name", "site_name_2"])).toBe("site_name_3")
    expect(uniqueQuestionKey("site_name", [])).toBe("site_name")
    expect(uniqueQuestionKey("site_name", ["site_name"])).toBe("site_name_2")
  })

  it("stay within 63 characters when a number is added", () => {
    const long = "a".repeat(63)
    const key = uniqueQuestionKey(long, [long])
    expect(key).toHaveLength(63)
    expect(key.endsWith("_2")).toBe(true)
    expect(key).toMatch(QUESTION_KEY_PATTERN)
  })
})

describe("option values", () => {
  it("are made from labels, and may start with a digit", () => {
    expect(optionValueFromLabel("Very satisfied")).toBe("very_satisfied")
    expect(optionValueFromLabel("10-20 workers")).toBe("10_20_workers")
    expect(optionValueFromLabel("???")).toBe("option")
    expect(optionValueFromLabel("Yes", ["yes"])).toBe("yes_2")
    expect(optionValueFromLabel("10-20 workers")).toMatch(OPTION_VALUE_PATTERN)
  })

  it("come from pasted lists, one option per line", () => {
    const pasted = ["- Excellent", "• Good", "1. Fair", "2) Poor", "", "   ", "good", "Very poor  "].join("\r\n")
    expect(parseOptionLines(pasted)).toEqual([
      { value: "excellent", label: "Excellent" },
      { value: "good", label: "Good" },
      { value: "fair", label: "Fair" },
      { value: "poor", label: "Poor" },
      { value: "very_poor", label: "Very poor" },
    ])
  })

  it("skip labels already in the list and keep values unique", () => {
    const existing = [
      { value: "north", label: "North" },
      { value: "south_2", label: "South" },
    ]
    expect(parseOptionLines("North\nnorth\nSouth\nEast", existing)).toEqual([{ value: "east", label: "East" }])
    expect(parseOptionLines("South west", [{ value: "south_west", label: "SW" }])).toEqual([
      { value: "south_west_2", label: "South west" },
    ])
  })

  it("cut labels at 300 characters", () => {
    const [option] = parseOptionLines("x".repeat(400))
    expect(option.label).toHaveLength(300)
    expect(option.value).toMatch(OPTION_VALUE_PATTERN)
  })
})

describe("link names (slugs)", () => {
  it("are made from titles", () => {
    expect(slugFromTitle("Event feedback 2026!")).toBe("event-feedback-2026")
    expect(slugFromTitle("Weekly site report — Phase 2")).toBe("weekly-site-report-phase-2")
    expect(slugFromTitle("Équipe")).toBe("equipe")
    expect(slugFromTitle("साइट रिपोर्ट")).toBe("form")
    expect(slugFromTitle("Q4")).toBe("q4-form")
  })

  it("are cut at a word boundary", () => {
    const slug = slugFromTitle(`${"inspection ".repeat(8)}checklist`)
    expect(slug.length).toBeLessThanOrEqual(60)
    expect(slug).toMatch(SLUG_PATTERN)
    expect(slug.endsWith("-")).toBe(false)
  })

  it("are checked like the database checks them", () => {
    expect(slugSchema.parse("  Site-Report  ")).toBe("site-report")
    expect(slugSchema.safeParse("ab").success).toBe(false)
    expect(slugSchema.safeParse("site--report").success).toBe(false)
    expect(slugSchema.safeParse("-site").success).toBe(false)
    expect(slugSchema.safeParse("site_report").success).toBe(false)
    expect(slugSchema.safeParse("a".repeat(81)).success).toBe(false)
    expect(slugSchema.safeParse("a".repeat(80)).success).toBe(true)
  })

  it("take the next free number when the name is in use", () => {
    expect(availableSlug("site-report", new Set())).toBe("site-report")
    expect(availableSlug("site-report", new Set(["site-report"]))).toBe("site-report-2")
    expect(availableSlug("site-report", new Set(["site-report", "site-report-2", "site-report-3"]))).toBe(
      "site-report-4",
    )
  })

  it("stay within 80 characters when a number or “copy” is added", () => {
    const long = `${"a".repeat(78)}-b`
    const numbered = availableSlug(long, new Set([long]))
    expect(numbered).toBe(`${"a".repeat(78)}-2`)
    expect(slugSchema.safeParse(numbered).success).toBe(true)

    expect(copySlug("site-report")).toBe("site-report-copy")
    const copy = copySlug(`${"a".repeat(74)}-bcdef`)
    expect(copy).toBe(`${"a".repeat(74)}-copy`)
    expect(slugSchema.safeParse(copy).success).toBe(true)
  })
})
