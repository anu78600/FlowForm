#!/usr/bin/env node
/**
 * Fails when anything secret reaches the browser. Scans every file under
 * .next/static (what browsers download) for the names of server-only
 * variables, the secret-key prefix, and, when they are set in this shell,
 * the secret values themselves.
 *
 *   npm run build && npm run check:bundle
 *
 * Values are never printed: a match reports the variable name only.
 */
import { readdir, readFile } from "node:fs/promises"
import path from "node:path"

const root = path.resolve(process.argv[2] ?? ".next/static")
const SECRET_VARIABLES = ["SUPABASE_SECRET_KEY", "RESPONDENT_SESSION_SECRET", "TOKEN_ENCRYPTION_KEY", "CRON_SECRET"]

const needles = [
  ...SECRET_VARIABLES.map((name) => ({ label: `the name ${name}`, text: name })),
  { label: "the secret-key prefix sb_secret_", text: "sb_secret_" },
  { label: "a service_role reference", text: "service_role" },
]
for (const name of SECRET_VARIABLES) {
  const value = process.env[name]?.trim()
  if (value && value.length >= 8) needles.push({ label: `the value of ${name}`, text: value })
}

async function* files(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) yield* files(full)
    else yield full
  }
}

let scanned = 0
const findings = []
try {
  for await (const file of files(root)) {
    if (!/\.(js|mjs|css|html|json|txt|map)$/.test(file)) continue
    scanned += 1
    const content = await readFile(file, "utf8")
    for (const needle of needles) {
      if (content.includes(needle.text))
        findings.push(`${path.relative(process.cwd(), file)}: contains ${needle.label}`)
    }
  }
} catch (error) {
  if (error?.code === "ENOENT") {
    console.error(`No build output at ${root}. Run \`npm run build\` first.`)
    process.exit(2)
  }
  throw error
}

if (scanned === 0) {
  console.error(`No files to scan in ${root}. Run \`npm run build\` first.`)
  process.exit(2)
}
if (findings.length > 0) {
  console.error(`Secret material found in the browser bundle (${findings.length}):`)
  for (const finding of findings) console.error(`  - ${finding}`)
  process.exit(1)
}
const valuesChecked = needles.filter((n) => n.label.startsWith("the value")).length
console.log(
  `Client bundle is clean: ${scanned} files scanned for ${needles.length} markers` +
    (valuesChecked ? ` (including ${valuesChecked} secret values from the environment).` : "."),
)
