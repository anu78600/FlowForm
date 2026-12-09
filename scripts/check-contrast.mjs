#!/usr/bin/env node
/**
 * Checks the colour tokens in src/app/globals.css against the WCAG 2.2
 * contrast minimums: 4.5:1 for text (1.4.3) and 3:1 for icons, focus rings
 * and control borders (1.4.11).
 *
 * The tokens are read from the file itself, so this check always matches what
 * ships. Every pair the interface uses is listed below; add a pair when a new
 * token combination appears in a component.
 *
 * Usage: npm run check:contrast   (also part of npm run check)
 */
import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

const TEXT = 4.5
const NON_TEXT = 3

/** [foreground token, background token, minimum ratio, where the pair is used] */
const PAIRS = [
  // Text on the main surfaces
  ["foreground", "background", TEXT, "body text on the page canvas"],
  ["foreground", "card", TEXT, "body text on cards"],
  ["foreground", "muted", TEXT, "text on muted fills (table headers, chips)"],
  ["card-foreground", "card", TEXT, "card text"],
  ["popover-foreground", "popover", TEXT, "menus and popovers"],
  ["text-secondary", "background", TEXT, "secondary text on the canvas"],
  ["text-secondary", "card", TEXT, "secondary text on cards"],
  ["text-secondary", "muted", TEXT, "secondary text on muted fills"],
  ["muted-foreground", "background", TEXT, "hints and captions on the canvas"],
  ["muted-foreground", "card", TEXT, "hints, captions and placeholders on cards"],
  ["muted-foreground", "muted", TEXT, "captions on muted fills"],
  ["muted-foreground", "accent", TEXT, "captions inside a hovered menu item"],
  ["accent-foreground", "accent", TEXT, "hovered menu items"],
  ["secondary-foreground", "secondary", TEXT, "secondary buttons"],
  ["background", "foreground", TEXT, "tooltips (inverted)"],
  ["foreground", "selection", TEXT, "selected text"],

  // Brand
  ["primary-foreground", "primary", TEXT, "primary buttons"],
  ["primary-foreground", "primary-hover", TEXT, "primary buttons, hovered"],
  ["primary", "card", TEXT, "links and brand text on cards"],
  ["primary", "background", TEXT, "links and brand text on the canvas"],
  ["primary-soft-foreground", "primary-soft", TEXT, "selected items, info badges"],
  ["primary-soft-foreground", "card", TEXT, "brand text on cards"],

  // Status: always paired with an icon and a label
  ["success", "success-bg", TEXT, "success badges and notices"],
  ["success", "card", TEXT, "success text on cards"],
  ["warning", "warning-bg", TEXT, "warning badges and notices"],
  ["warning", "card", TEXT, "warning text on cards"],
  ["danger", "danger-bg", TEXT, "error badges and notices"],
  ["danger", "card", TEXT, "error text on cards"],
  ["neutral", "neutral-bg", TEXT, "neutral badges"],
  ["destructive-foreground", "destructive", TEXT, "destructive buttons"],
  ["destructive", "card", TEXT, "field errors on cards"],

  // Sidebar
  ["sidebar-foreground", "sidebar", TEXT, "navigation items"],
  ["sidebar-foreground", "sidebar-accent", TEXT, "navigation items, hovered"],
  ["sidebar-accent-foreground", "sidebar-accent", TEXT, "hovered navigation items"],
  ["sidebar-muted-foreground", "sidebar", TEXT, "navigation group labels"],
  ["sidebar-muted-foreground", "sidebar-accent", TEXT, "group labels and the workspace status line, hovered"],
  ["sidebar-active-foreground", "sidebar-active", TEXT, "the current navigation item"],
  ["sidebar-primary-foreground", "sidebar-primary", TEXT, "text on brand fills in the sidebar"],
  ["primary-foreground", "sidebar", TEXT, "white text in the sidebar (logo, workspace name)"],

  // Non-text: control borders, focus rings, indicators
  ["input", "card", NON_TEXT, "input and select borders on cards"],
  ["input", "background", NON_TEXT, "input and select borders on the canvas"],
  ["ring", "card", NON_TEXT, "focus ring on cards"],
  ["ring", "background", NON_TEXT, "focus ring on the canvas"],
  ["primary", "card", NON_TEXT, "switches, checkboxes, progress"],
  ["sidebar-primary", "sidebar", NON_TEXT, "current-item indicator in the sidebar"],
  ["sidebar-primary", "sidebar-active", NON_TEXT, "current-item icon on its fill"],
  ["sidebar-muted-foreground", "sidebar-accent", NON_TEXT, "icons on a hovered item"],
  ["sidebar-ring", "sidebar", NON_TEXT, "focus ring in the sidebar"],
  ["primary", "sidebar", NON_TEXT, "the Create form button's edge on the sidebar"],
  ["primary-foreground", "brand-from", NON_TEXT, "white logo glyph on the gradient's light end"],
  ["primary-foreground", "brand-to", NON_TEXT, "white logo glyph on the gradient's dark end"],
]

function readTokens(css) {
  const root = css.match(/:root\s*\{([\s\S]*?)\n\}/)
  if (!root) throw new Error("No :root block found in globals.css")
  const tokens = new Map()
  for (const match of root[1].matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})\b/g)) {
    tokens.set(match[1], match[2].toLowerCase())
  }
  return tokens
}

function luminance(hex) {
  const channel = (offset) => {
    const value = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5)
}

function contrast(a, b) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (light + 0.05) / (dark + 0.05)
}

const cssPath = fileURLToPath(new URL("../src/app/globals.css", import.meta.url))
const tokens = readTokens(readFileSync(cssPath, "utf8"))

let failures = 0
const rows = PAIRS.map(([fg, bg, min, use]) => {
  const fgHex = tokens.get(fg)
  const bgHex = tokens.get(bg)
  if (!fgHex || !bgHex) {
    failures++
    return `MISSING  ${!fgHex ? `--${fg}` : `--${bg}`} is not a hex colour in :root  (${use})`
  }
  const ratio = contrast(fgHex, bgHex)
  const pass = ratio >= min
  if (!pass) failures++
  return `${pass ? "pass" : "FAIL"}  ${ratio.toFixed(2).padStart(5)}:1  min ${min}  ${fg} on ${bg}  ${fgHex} on ${bgHex}  (${use})`
})

console.log(rows.join("\n"))
if (failures) {
  console.error(`\n${failures} of ${PAIRS.length} colour pairs fail WCAG 2.2 AA.`)
  process.exit(1)
}
console.log(`\nAll ${PAIRS.length} colour pairs meet WCAG 2.2 AA.`)
