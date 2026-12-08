import { afterAll, beforeAll, describe, expect, it } from "vitest"

import type { PGlite } from "@electric-sql/pglite"

import { createTestDatabase, migrationFiles } from "./harness.mts"

let db: PGlite

beforeAll(async () => {
  db = await createTestDatabase()
})

afterAll(async () => {
  await db?.close()
})

describe("migrations", () => {
  it("apply in order on a clean database", () => {
    expect(migrationFiles().length).toBeGreaterThanOrEqual(8)
  })
})
