/**
 * Stable machine names derived from what people type. A question's key and an
 * option's value are what answers, analytics and exports refer to, so they stay
 * the same when a title or label is reworded. The patterns match the database's
 * CHECK constraints (migration 04).
 */

/** questions.key: a letter, then letters, digits and underscores; 63 characters at most. */
export const QUESTION_KEY_PATTERN = /^[a-z][a-z0-9_]{0,62}$/

/** question_options.value: a letter or digit, then letters, digits, underscores and hyphens. */
export const OPTION_VALUE_PATTERN = /^[a-z0-9][a-z0-9_-]{0,62}$/

/** Keys made from titles are kept short enough to read in an export's column header. */
const GENERATED_KEY_LENGTH = 40

/** "Café opening hours?" becomes "cafe_opening_hours": accents dropped, everything else an underscore. */
function asciiWords(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
}

/** Cuts at the last underscore before `max`, so a key never ends mid-word if it can help it. */
function shorten(text: string, max: number): string {
  if (text.length <= max) return text
  const cut = text.slice(0, max)
  const boundary = cut.lastIndexOf("_")
  return (boundary >= Math.floor(max / 2) ? cut.slice(0, boundary) : cut).replace(/_+$/, "")
}

/** Adds _2, _3 … until the name is free, keeping within the 63-character limit. */
function makeUnique(base: string, taken: ReadonlySet<string>, separator: "_" | "-"): string {
  if (!taken.has(base)) return base
  for (let n = 2; ; n++) {
    const suffix = `${separator}${n}`
    const candidate = `${base.slice(0, 63 - suffix.length).replace(/[_-]+$/, "")}${suffix}`
    if (!taken.has(candidate)) return candidate
  }
}

/** `key` itself if it's free, otherwise `key_2`, `key_3` … (for a duplicated question). */
export function uniqueQuestionKey(key: string, taken: Iterable<string>): string {
  return makeUnique(key, new Set(taken), "_")
}

/** A question key from its title, unique among `taken`. Titles with no Latin letters get "question". */
export function keyFromTitle(title: string, taken: Iterable<string> = []): string {
  let base = shorten(asciiWords(title), GENERATED_KEY_LENGTH)
  if (base === "") base = "question"
  else if (!/^[a-z]/.test(base)) base = shorten(`q_${base}`, GENERATED_KEY_LENGTH)
  return makeUnique(base, new Set(taken), "_")
}

/** An option value from its label, unique among `taken`. */
export function optionValueFromLabel(label: string, taken: Iterable<string> = []): string {
  const base = shorten(asciiWords(label), GENERATED_KEY_LENGTH) || "option"
  return makeUnique(base, new Set(taken), "_")
}

export interface ChoiceOption {
  value: string
  label: string
}

/**
 * Options from pasted text, one per line, added after `existing`. Blank lines,
 * list markers ("-", "•", "1.") and labels already in the list are skipped, so
 * pasting the same list twice adds nothing.
 */
export function parseOptionLines(text: string, existing: readonly ChoiceOption[] = []): ChoiceOption[] {
  const seenLabels = new Set(existing.map((option) => option.label.trim().toLowerCase()))
  const takenValues = new Set(existing.map((option) => option.value))
  const added: ChoiceOption[] = []
  for (const line of text.split(/\r?\n/)) {
    const label = line
      .replace(/^\s*(?:[-*•·]|\d{1,3}[.)])\s+/, "")
      .trim()
      .slice(0, 300)
    if (label === "" || seenLabels.has(label.toLowerCase())) continue
    const value = optionValueFromLabel(label, takenValues)
    seenLabels.add(label.toLowerCase())
    takenValues.add(value)
    added.push({ value, label })
  }
  return added
}
