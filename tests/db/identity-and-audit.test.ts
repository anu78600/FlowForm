/**
 * Administrator identity (profiles, bootstrap, the admin check, the last-admin
 * guard) and the append-only audit log.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import type { PGlite, Transaction } from "@electric-sql/pglite"

import { ADMIN, USER, seedFixtures, type Fixtures } from "./fixtures"
import { asOwner, asRole, count, createAuthUser, createTestDatabase } from "./harness.mts"

let db: PGlite
let f: Fixtures

beforeAll(async () => {
  db = await createTestDatabase()
  f = await seedFixtures(db)
})

afterAll(async () => {
  await db?.close()
})

async function isAdmin(tx: Transaction) {
  const { rows } = await tx.query<{ ok: boolean }>("select private.is_admin() as ok")
  return rows[0].ok
}

describe("profiles", () => {
  it("creates a profile with no access for every new auth user", async () => {
    const profile = await asOwner(db, async (tx) => {
      const id = await createAuthUser(tx, "New.Person@Example.com")
      const { rows } = await tx.query<{ email: string; role: string | null; is_active: boolean }>(
        "select email::text, role, is_active from public.profiles where id = $1",
        [id],
      )
      return rows[0]
    })
    expect(profile).toEqual({ email: "New.Person@Example.com", role: null, is_active: true })
  })

  it("does not create a profile for a phone-only user", async () => {
    const n = await asOwner(db, async (tx) => {
      await tx.query("insert into auth.users (phone) values ('+919800000000')")
      return count(tx, "select 1 from public.profiles")
    })
    expect(n).toBe(2)
  })

  it("keeps the profile email and last sign-in in step with auth.users", async () => {
    const profile = await asOwner(db, async (tx) => {
      await tx.query("update auth.users set last_sign_in_at = now() where id = $1", [f.userId])
      const { rows } = await tx.query<{ signed_in: boolean }>(
        "select last_sign_in_at is not null as signed_in from public.profiles where id = $1",
        [f.userId],
      )
      return rows[0]
    })
    expect(profile.signed_in).toBe(true)
  })
})

describe("bootstrap of the first super administrator", () => {
  it("made the fixture account a super administrator", async () => {
    const { rows } = await db.query<{ role: string }>("select role::text from public.profiles where id = $1", [
      f.adminId,
    ])
    expect(rows[0].role).toBe("super_admin")
  })

  it("refuses to run once an active super administrator exists", async () => {
    await expect(
      asOwner(db, (tx) => tx.query("select private.bootstrap_super_admin('user@example.com')")),
    ).rejects.toMatchObject({ code: "42501" })
  })

  it("explains when the email address has no auth user", async () => {
    await expect(
      asOwner(db, async (tx) => {
        // Simulate a database with no administrator (rolled back afterwards).
        await tx.exec("alter table public.profiles disable trigger profiles_guard")
        await tx.query("update public.profiles set role = null where id = $1", [f.adminId])
        await tx.query("select private.bootstrap_super_admin('nobody@example.com')")
      }),
    ).rejects.toMatchObject({ code: "P0002" })
  })
})

describe("the administrator check", () => {
  it("is true for the super administrator", async () => {
    expect(await asRole(db, "authenticated", ADMIN(f), isAdmin)).toBe(true)
  })

  it("is false for a signed-in user without a role", async () => {
    expect(await asRole(db, "authenticated", USER(f), isAdmin)).toBe(false)
  })

  it("is false without a session", async () => {
    expect(await asRole(db, "service_role", null, isAdmin)).toBe(false)
  })
})

describe("current_admin_status (what the app asks after sign-in)", () => {
  async function status(tx: Transaction) {
    const { rows } = await tx.query<{ s: Record<string, unknown> }>("select public.current_admin_status() as s")
    return rows[0].s
  }

  it("reports an administrator", async () => {
    expect(await asRole(db, "authenticated", ADMIN(f), status)).toEqual({
      is_admin: true,
      role: "super_admin",
      is_active: true,
      mfa_required: false,
      aal: "aal1",
      email: "admin@example.com",
      full_name: null,
    })
  })

  it("reports a signed-in user with no access", async () => {
    expect(await asRole(db, "authenticated", USER(f), status)).toMatchObject({
      is_admin: false,
      role: null,
      email: "user@example.com",
    })
  })

  it("reports an administrator who still has to pass MFA", async () => {
    const result = await asOwner(db, async (tx) => {
      await tx.query("update public.app_settings set require_admin_mfa = true")
      await tx.query("select set_config('request.jwt.claims', $1, true)", [
        JSON.stringify({ ...ADMIN(f), role: "authenticated", aal: "aal1" }),
      ])
      await tx.exec("set local role authenticated")
      return status(tx)
    })
    expect(result).toMatchObject({ is_admin: false, role: "super_admin", mfa_required: true, aal: "aal1" })
  })

  it("is not available without a session", async () => {
    await expect(
      asRole(db, "anon", null, (tx) => tx.query("select public.current_admin_status()")),
    ).rejects.toMatchObject({ code: "42501" })
  })
})

describe("role changes", () => {
  it("never removes the last active super administrator", async () => {
    for (const statement of [
      "update public.profiles set role = null where id = $1",
      "update public.profiles set is_active = false where id = $1",
      "delete from public.profiles where id = $1",
    ]) {
      await expect(asOwner(db, (tx) => tx.query(statement, [f.adminId]))).rejects.toMatchObject({ code: "23514" })
    }
  })

  it("protects the last administrator even when the auth user is deleted", async () => {
    await expect(
      asOwner(db, (tx) => tx.query("delete from auth.users where id = $1", [f.adminId])),
    ).rejects.toMatchObject({ code: "23514" })
  })

  it("lets an administrator grant access and then step down", async () => {
    const roles = await asOwner(db, async (tx) => {
      await tx.query("select set_config('request.jwt.claims', $1, true)", [
        JSON.stringify({ ...ADMIN(f), role: "authenticated", aal: "aal1" }),
      ])
      await tx.exec("set local role authenticated")
      await tx.query("update public.profiles set role = 'super_admin' where id = $1", [f.userId])
      await tx.query("update public.profiles set role = null where id = $1", [f.adminId])
      await tx.exec("reset role")
      const { rows } = await tx.query<{ email: string; role: string | null }>(
        "select email::text, role::text from public.profiles where id in ($1, $2) order by email",
        [f.adminId, f.userId],
      )
      return rows
    })
    expect(roles).toEqual([
      { email: "admin@example.com", role: null },
      { email: "user@example.com", role: "super_admin" },
    ])
  })
})

describe("audit log", () => {
  it("records administrator changes with the actor, before and after", async () => {
    const entry = await asRole(db, "authenticated", ADMIN(f), async (tx) => {
      await tx.query("update public.sites set name = 'Site A1 · Tower B' where code = 'A1'")
      const { rows } = await tx.query<{
        actor_type: string
        actor_id: string
        actor_label: string
        action: string
        entity_type: string
        summary: string
        changes: { before: Record<string, unknown>; after: Record<string, unknown> }
      }>("select * from public.audit_logs where action = 'site.updated' order by id desc limit 1")
      return rows[0]
    })
    expect(entry).toMatchObject({
      actor_type: "admin",
      actor_id: f.adminId,
      actor_label: "admin@example.com",
      action: "site.updated",
      entity_type: "site",
      summary: "Updated site A1",
      changes: { before: { name: "Site A1" }, after: { name: "Site A1 · Tower B" } },
    })
  })

  it("records changes made by the system without a user", async () => {
    const { rows } = await db.query<{ actor_type: string; actor_id: string | null }>(
      "select actor_type::text, actor_id from public.audit_logs where action = 'site.created' order by id limit 1",
    )
    expect(rows[0]).toEqual({ actor_type: "system", actor_id: null })
  })

  it("records that a secret changed without ever storing its value", async () => {
    const entries = await asOwner(db, async (tx) => {
      const { rows: mark } = await tx.query<{ last: number }>(
        "select coalesce(max(id), 0)::int as last from public.audit_logs",
      )
      await tx.query("update public.forms set access_code_hash = '$2a$10$abcdefghijklmnopqrstuv' where id = $1", [
        f.formId,
      ])
      await tx.query(
        `insert into public.form_access_tokens (form_id, respondent_id, token_hash, token_ciphertext, token_hint)
         values ($1, $2, extensions.digest('secret-token', 'sha256'), 'secret-ciphertext', 'zz99')`,
        [f.formId, f.respondentId],
      )
      const { rows } = await tx.query<{ action: string; changes: string }>(
        `select action, changes::text from public.audit_logs
         where id > $1 and action in ('form.updated', 'access_link.created') order by id`,
        [mark[0].last],
      )
      return rows
    })
    expect(entries.map((e) => e.action)).toEqual(["form.updated", "access_link.created"])
    const [formChange, linkChange] = entries.map((e) => JSON.parse(e.changes))
    expect(formChange).toEqual({
      before: { access_code_hash: null },
      after: { access_code_hash: "[redacted]" },
    })
    expect(linkChange.after).toMatchObject({
      token_hash: "[redacted]",
      token_ciphertext: "[redacted]",
      token_hint: "zz99",
    })
    const text = entries.map((e) => e.changes).join("\n")
    expect(text).not.toContain("$2a$10$")
    expect(text).not.toContain("secret-ciphertext")
  })

  it("does not record an update that only touches ignored columns", async () => {
    const before = await count(db, "select 1 from public.audit_logs")
    await db.query("update auth.users set last_sign_in_at = now() where id = $1", [f.adminId])
    expect(await count(db, "select 1 from public.audit_logs")).toBe(before)
  })

  it("captures the client IP, user agent and request ID that the app forwards", async () => {
    const entry = await asRole(db, "authenticated", ADMIN(f), async (tx) => {
      await tx.query("select set_config('request.headers', $1, true)", [
        JSON.stringify({
          "x-formflow-client-ip": "203.0.113.7",
          "x-formflow-user-agent": "Mozilla/5.0 (Test)",
          "x-request-id": "req-123",
        }),
      ])
      await tx.query("update public.sites set region = 'North' where code = 'A2'")
      const { rows } = await tx.query<{ ip: string; user_agent: string; request_id: string }>(
        "select host(ip) as ip, user_agent, request_id from public.audit_logs order by id desc limit 1",
      )
      return rows[0]
    })
    expect(entry).toEqual({ ip: "203.0.113.7", user_agent: "Mozilla/5.0 (Test)", request_id: "req-123" })
  })

  it("is append-only, even for the database owner", async () => {
    await expect(asOwner(db, (tx) => tx.query("update public.audit_logs set summary = 'x'"))).rejects.toMatchObject({
      code: "42501",
    })
    await expect(asOwner(db, (tx) => tx.query("delete from public.audit_logs"))).rejects.toMatchObject({
      code: "42501",
    })
    await expect(asOwner(db, (tx) => tx.query("truncate public.audit_logs"))).rejects.toMatchObject({
      code: "42501",
    })
  })

  it("purges only entries older than the retention period, and records the purge", async () => {
    const result = await asOwner(db, async (tx) => {
      await tx.query(
        `insert into public.audit_logs (occurred_at, actor_type, action, summary)
         values (now() - interval '400 days', 'system', 'test.old_entry', 'Old')`,
      )
      await tx.query("update public.app_settings set audit_retention_days = 365")
      const { rows } = await tx.query<{ removed: string }>("select private.purge_audit_logs()::text as removed")
      const old = await count(tx, "select 1 from public.audit_logs where action = 'test.old_entry'")
      const purge = await count(tx, "select 1 from public.audit_logs where action = 'audit.purged'")
      return { removed: rows[0].removed, old, purge }
    })
    expect(result).toEqual({ removed: "1", old: 0, purge: 1 })
  })

  it("lets an administrator record an event", async () => {
    const entry = await asRole(db, "authenticated", ADMIN(f), async (tx) => {
      await tx.query("select public.log_admin_event('export.responses', 'form', $1, 'Exported 12 responses')", [
        f.formId,
      ])
      const { rows } = await tx.query<{ action: string; actor_label: string }>(
        "select action, actor_label from public.audit_logs order by id desc limit 1",
      )
      return rows[0]
    })
    expect(entry).toEqual({ action: "export.responses", actor_label: "admin@example.com" })
  })

  it("records sign-in events from the server (service role only)", async () => {
    const entry = await asRole(db, "service_role", null, async (tx) => {
      await tx.query(
        "select public.record_auth_event('auth.sign_in_failed', 'Someone@Example.com', null, '198.51.100.4', 'UA', 'req-9')",
      )
      const { rows } = await tx.query<{ actor_type: string; actor_label: string; summary: string; ip: string }>(
        "select actor_type::text, actor_label, summary, host(ip) as ip from public.audit_logs order by id desc limit 1",
      )
      return rows[0]
    })
    expect(entry).toEqual({
      actor_type: "public",
      actor_label: "someone@example.com",
      summary: "Sign-in failed",
      ip: "198.51.100.4",
    })

    await expect(
      asRole(db, "authenticated", ADMIN(f), (tx) => tx.query("select public.record_auth_event('auth.signed_in')")),
    ).rejects.toMatchObject({ code: "42501" })
    await expect(
      asRole(db, "service_role", null, (tx) => tx.query("select public.record_auth_event('auth.made_up')")),
    ).rejects.toMatchObject({ code: "22023" })
  })
})
