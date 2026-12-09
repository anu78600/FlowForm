/** What a line in the version log describes; the page groups lines by kind. */
export type ChangeKind = "new" | "improved" | "fixed" | "docs"

export interface Release {
  /** `0.<phase>.<step>` while FormFlow is being built; 1.0.0 is the go-live. */
  version: string
  /** The day the version was committed, as YYYY-MM-DD. */
  date: string
  /** The phase of the development plan it belongs to (docs/05-development-plan.md). */
  phase: number
  /** A few words in sentence case, with no full stop. */
  title: string
  /** One or two sentences on what the version means for the people using FormFlow. */
  summary: string
  /** Plain-language lines, each a full sentence, grouped by kind. */
  changes: Partial<Record<ChangeKind, readonly string[]>>
}

/** The phase after the newest version, shown at the top of the log. */
export interface UpNext {
  phase: number
  summary: string
  /** What has to be in place before it can start, if anything. */
  needs: string | null
}
