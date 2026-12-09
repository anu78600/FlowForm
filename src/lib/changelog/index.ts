import { releases } from "./releases"
import type { ChangeKind, Release } from "./types"

export { releases, upNext } from "./releases"
export type { ChangeKind, Release, UpNext } from "./types"

/** The phases of the development plan (docs/05-development-plan.md). */
export const PHASES: Readonly<Record<number, string>> = {
  1: "Foundation and secure admin access",
  2: "New look and general-purpose product",
  3: "Form builder",
  4: "Question types, logic and form design",
  5: "Sharing and collecting responses",
  6: "People, personal links and recurring reports",
  7: "Responses and exports",
  8: "Analytics and dashboards",
  9: "Automation, alerts and admin tools",
  10: "Security, performance and go-live",
}

/** Where the code lives. Every version is tagged there as v<version>. */
export const REPOSITORY_URL = "https://github.com/anu78600/FlowForm"

/** The order the log shows the kinds of change in. */
export const CHANGE_KINDS: readonly ChangeKind[] = ["new", "improved", "fixed", "docs"]

/** Orders x.y.z versions: negative when a is older than b. */
export function compareVersions(a: string, b: string): number {
  const left = a.split(".").map(Number)
  const right = b.split(".").map(Number)
  for (let i = 0; i < 3; i++) {
    const difference = (left[i] ?? 0) - (right[i] ?? 0)
    if (difference !== 0) return difference
  }
  return 0
}

/** The version the app is on: the newest entry in the log. */
export function currentRelease(list: readonly Release[] = releases): Release {
  const newest = list[0]
  if (!newest) throw new Error("The version log is empty")
  return newest
}

export interface PhaseGroup {
  phase: number
  title: string
  releases: Release[]
}

/** The log split by phase, newest first, keeping the newest-first order inside each phase. */
export function releasesByPhase(list: readonly Release[] = releases): PhaseGroup[] {
  const groups: PhaseGroup[] = []
  for (const release of list) {
    const last = groups.at(-1)
    if (last && last.phase === release.phase) last.releases.push(release)
    else groups.push({ phase: release.phase, title: PHASES[release.phase] ?? "", releases: [release] })
  }
  return groups
}

/**
 * The GitHub page with a version's code changes: the comparison with the
 * version before it, or the whole tree for the first version.
 */
export function codeChangesUrl(release: Release, list: readonly Release[] = releases): string {
  const index = list.findIndex((entry) => entry.version === release.version)
  const previous = index >= 0 ? list[index + 1] : undefined
  return previous
    ? `${REPOSITORY_URL}/compare/v${previous.version}...v${release.version}`
    : `${REPOSITORY_URL}/tree/v${release.version}`
}
