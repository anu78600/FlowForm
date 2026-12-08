/**
 * Test harness for the database: boots an in-process PostgreSQL (PGlite), applies
 * a minimal Supabase stand-in (supabase-shim.sql) and then every migration in
 * supabase/migrations, in order, exactly as `supabase db push` would.
 */
import { readFileSync, readdirSync } from "node:fs"
import { basename, dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

import { PGlite, type Transaction } from "@electric-sql/pglite"
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist"
import { citext } from "@electric-sql/pglite/contrib/citext"
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto"

const here = dirname(fileURLToPath(import.meta.url))
const projectRoot = join(here, "..", "..")
const migrationsDir = join(projectRoot, "supabase", "migrations")

export function migrationFiles(): string[] {
  return readdirSync(migrationsDir)
    .filter((name) => name.endsWith(".sql"))
    .sort()
    .map((name) => join(migrationsDir, name))
}

export async function createTestDatabase(): Promise<PGlite> {
  const db = await PGlite.create({ extensions: { pgcrypto, citext, btree_gist } })
  // Supabase's search path for every role.
  await db.exec(`set search_path to "$user", public, extensions;`)
  await db.exec(readFileSync(join(here, "supabase-shim.sql"), "utf8"))

  for (const file of migrationFiles()) {
    try {
      await db.exec(readFileSync(file, "utf8"))
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      throw new Error(`Migration ${basename(file)} failed: ${message}`, { cause: error })
    }
  }
  return db
}

export type ApiRole = "anon" | "authenticated" | "service_role"

export interface JwtClaims {
  sub?: string
  email?: string
  aal?: "aal1" | "aal2"
}

/**
 * Runs `fn` inside a transaction as an API role with the given JWT claims, the
 * way the Supabase Data API does, and always rolls back afterwards so tests stay
 * independent. Errors from `fn` propagate (the transaction is rolled back).
 */
export async function asRole<T>(
  db: PGlite,
  role: ApiRole,
  claims: JwtClaims | null,
  fn: (tx: Transaction) => Promise<T>,
): Promise<T> {
  let result: T | undefined
  await db.transaction(async (tx) => {
    const jwt = claims ? JSON.stringify({ role, aal: "aal1", ...claims }) : ""
    await tx.query("select set_config('request.jwt.claims', $1, true)", [jwt])
    await tx.exec(`set local role ${role}`)
    result = await fn(tx)
    await tx.rollback()
  })
  return result as T
}

/** Runs `fn` as the database owner (postgres) in a transaction that is rolled back. */
export async function asOwner<T>(db: PGlite, fn: (tx: Transaction) => Promise<T>): Promise<T> {
  let result: T | undefined
  await db.transaction(async (tx) => {
    result = await fn(tx)
    await tx.rollback()
  })
  return result as T
}

/** Creates a user in auth.users (as Supabase Auth would) and returns its ID. */
export async function createAuthUser(db: PGlite | Transaction, email: string): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    "insert into auth.users (email) values ($1) returning id",
    [email],
  )
  return rows[0].id
}

export async function count(db: PGlite | Transaction, sql: string, params: unknown[] = []) {
  const { rows } = await db.query<{ n: number }>(`select count(*)::int as n from (${sql}) q`, params)
  return rows[0].n
}
