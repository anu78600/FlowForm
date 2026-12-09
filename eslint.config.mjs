import { defineConfig, globalIgnores } from "eslint/config"
import nextVitals from "eslint-config-next/core-web-vitals"
import nextTs from "eslint-config-next/typescript"

/**
 * Import boundaries (docs/03-folder-structure.md, "Safety rails"):
 *  - src/lib is shared by browser and server: no server modules, no request APIs.
 *  - src/components never reach into server code, except the admin shell,
 *    which is a Server Component that checks access, and server actions
 *    (src/server/actions), which reach the browser only as references to call.
 * `server-only` in every src/server file is the second line of defence: the
 * build fails if one is pulled into browser code.
 */
const noHeaders = { group: ["next/headers"], message: "Shared code must not read request headers or cookies." }

const noServerImports = {
  patterns: [{ group: ["@/server", "@/server/*"], message: "Shared code must not import server modules." }, noHeaders],
}

const onlyServerActions = {
  patterns: [
    {
      // Any @/server path except @/server/actions and what is under it.
      regex: "^@/server(?!/actions(?:/|$))(?:/|$)",
      message: "Components may import server actions (@/server/actions), but no other server module.",
    },
    noHeaders,
  ],
}

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["src/lib/**/*.{ts,tsx}"],
    rules: { "no-restricted-imports": ["error", noServerImports] },
  },
  {
    files: ["src/components/**/*.{ts,tsx}"],
    ignores: ["src/components/layout/admin-shell.tsx"],
    rules: { "no-restricted-imports": ["error", onlyServerActions] },
  },
  {
    rules: {
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts", "coverage/**"]),
])

export default eslintConfig
