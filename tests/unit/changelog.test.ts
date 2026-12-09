import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"
import { z } from "zod"

import {
  CHANGE_KINDS,
  codeChangesUrl,
  compareVersions,
  currentRelease,
  PHASES,
  releases,
  releasesByPhase,
  REPOSITORY_URL,
  upNext,
  type Release,
} from "@/lib/changelog"

// Lines are full sentences for the owner: a capital (or an opening quote or a
// figure) first, a full stop last.
const sentence = z
  .string()
  .min(8)
  .max(240)
  .regex(/^[“"A-Z0-9]/, "starts with a capital")
  .regex(/\.$/, "ends with a full stop")

const releaseSchema = z.strictObject({
  version: z.string().regex(/^\d+\.\d+\.\d+$/),
  date: z.iso.date(),
  phase: z.number().int().min(1).max(10),
  title: z
    .string()
    .min(3)
    .max(60)
    .regex(/^[“A-Z0-9]/)
    .refine((title) => !title.endsWith("."), "no full stop"),
  summary: sentence,
  changes: z
    .strictObject({
      new: z.array(sentence).min(1).optional(),
      improved: z.array(sentence).min(1).optional(),
      fixed: z.array(sentence).min(1).optional(),
      docs: z.array(sentence).min(1).optional(),
    })
    .refine((changes) => Object.keys(changes).length > 0, "at least one kind of change"),
})

function readJson(file: string): { version: string; packages?: Record<string, { version?: string }> } {
  return JSON.parse(readFileSync(path.join(process.cwd(), file), "utf8"))
}

describe("version log entries", () => {
  it.each(releases.map((release) => [release.version, release] as const))("%s is well formed", (_version, release) => {
    const result = releaseSchema.safeParse(release)
    expect(result.error?.issues ?? []).toEqual([])
  })

  it("is newest first, with no version listed twice", () => {
    for (let i = 1; i < releases.length; i++) {
      const newer = releases[i - 1] as Release
      const older = releases[i] as Release
      expect(compareVersions(newer.version, older.version), `${newer.version} before ${older.version}`).toBeGreaterThan(
        0,
      )
      expect(newer.date >= older.date, `${newer.version} is dated before ${older.version}`).toBe(true)
    }
  })

  it("numbers versions 0.<phase>.<step> until go-live", () => {
    for (const release of releases) {
      const [major, minor] = release.version.split(".").map(Number)
      if (major === 0) expect(minor, `v${release.version} belongs to Phase ${release.phase}`).toBe(release.phase)
    }
  })

  it("matches package.json and its lockfile, so the app reports the right version", () => {
    const current = currentRelease().version
    expect(readJson("package.json").version).toBe(current)
    const lock = readJson("package-lock.json")
    expect(lock.version).toBe(current)
    expect(lock.packages?.[""]?.version).toBe(current)
  })

  it("names every phase it mentions, and looks ahead to this phase or a later one", () => {
    for (const release of releases) expect(PHASES[release.phase], `Phase ${release.phase}`).toBeTruthy()
    if (upNext) {
      expect(PHASES[upNext.phase]).toBeTruthy()
      expect(upNext.phase).toBeGreaterThanOrEqual(currentRelease().phase)
      expect(sentence.safeParse(upNext.summary).success).toBe(true)
    }
  })
})

describe("version log helpers", () => {
  it("compares versions by number, not as text", () => {
    expect(compareVersions("0.2.10", "0.2.9")).toBeGreaterThan(0)
    expect(compareVersions("0.10.0", "0.9.9")).toBeGreaterThan(0)
    expect(compareVersions("1.0.0", "0.10.12")).toBeGreaterThan(0)
    expect(compareVersions("0.2.6", "0.2.6")).toBe(0)
  })

  it("groups the versions by phase, keeping the newest first", () => {
    const groups = releasesByPhase()
    expect(groups.map((group) => group.phase)).toEqual([...new Set(releases.map((release) => release.phase))])
    expect(groups.flatMap((group) => group.releases)).toEqual(releases)
    expect(groups.every((group) => group.title === PHASES[group.phase])).toBe(true)
  })

  it("links each version to its code changes on GitHub", () => {
    const sample: Release[] = [
      { version: "0.2.7", date: "2026-12-09", phase: 2, title: "B", summary: "B.", changes: {} },
      { version: "0.2.6", date: "2026-12-09", phase: 2, title: "A", summary: "A.", changes: {} },
    ]
    expect(codeChangesUrl(sample[0] as Release, sample)).toBe(`${REPOSITORY_URL}/compare/v0.2.6...v0.2.7`)
    expect(codeChangesUrl(sample[1] as Release, sample)).toBe(`${REPOSITORY_URL}/tree/v0.2.6`)
  })

  it("shows the kinds of change in a fixed order", () => {
    expect(CHANGE_KINDS).toEqual(["new", "improved", "fixed", "docs"])
  })
})
