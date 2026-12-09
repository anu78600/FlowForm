/**
 * Phase 1 acceptance test: "An automated RLS matrix shows that anon can't read
 * or write any table or call any function, a signed-in non-admin sees nothing,
 * and an administrator sees everything."
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import type { PGlite } from "@electric-sql/pglite"

import { ADMIN, USER, insertSubmission, seedFixtures, type Fixtures } from "./fixtures"
import { asOwner, asRole, count, createTestDatabase } from "./harness.mts"

/** Every table in the public schema. A new table must be added here (and to the policies). */
const TABLES = [
  "app_settings",
  "audit_logs",
  "form_access_tokens",
  "form_categories",
  "form_sites",
  "form_versions",
  "forms",
  "profiles",
  "question_options",
  "questions",
  "reporting_cycles",
  "reporting_periods",
  "respondents",
  "site_assignments",
  "sites",
  "submission_answers",
  "submission_files",
  "submission_revisions",
  "submissions",
] as const

/** Tables an administrator manages directly (full read and write). */
const ADMIN_MANAGED = [
  "form_categories",
  "forms",
  "form_versions",
  "questions",
  "question_options",
  "sites",
  "respondents",
  "site_assignments",
  "reporting_cycles",
  "reporting_periods",
  "form_sites",
] as const

let db: PGlite
let f: Fixtures

beforeAll(async () => {
  db = await createTestDatabase()
  f = await seedFixtures(db)
  const submissionId = await insertSubmission(db, {
    formId: f.formId,
    versionId: f.versionId,
    periodId: f.periodId,
    siteId: f.siteA1,
  })
  await db.query(
    `insert into public.submission_answers (submission_id, question_id, form_version_id, value, value_number)
     values ($1, $2, $3, '62'::jsonb, 62)`,
    [submissionId, f.questionId, f.versionId],
  )
  await db.query(`insert into public.form_sites (form_id, site_id) values ($1, $2)`, [f.formId, f.siteA1])
  await db.query(
    `insert into public.form_access_tokens (form_id, respondent_id, token_hash, token_ciphertext, token_hint)
     values ($1, $2, extensions.digest('token-1', 'sha256'), 'ciphertext', 'ab12')`,
    [f.formId, f.respondentId],
  )
  await db.query(
    `insert into public.submission_files (form_id, question_id, submission_id, draft_key, storage_path,
                                          original_name, mime_type, size_bytes, status, attached_at)
     values ($1, $2, $3, gen_random_uuid(), 'submissions/x/photo.jpg', 'photo.jpg', 'image/jpeg', 1024,
             'attached', now())`,
    [f.formId, f.questionId, submissionId],
  )
  await db.query(
    `insert into public.submission_revisions (submission_id, revision, previous_answers, reason, changed_by_type)
     values ($1, 1, '{}'::jsonb, 'Initial correction', 'admin')`,
    [submissionId],
  )
})

afterAll(async () => {
  await db?.close()
})

describe("schema-wide guarantees", () => {
  it("covers every table in the public schema", async () => {
    const { rows } = await db.query<{ tablename: string }>(
      "select tablename from pg_tables where schemaname = 'public' order by tablename",
    )
    expect(rows.map((r) => r.tablename)).toEqual([...TABLES])
  })

  it("enables row level security on every public table", async () => {
    const { rows } = await db.query<{ relname: string }>(
      `select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity`,
    )
    expect(rows).toEqual([])
  })

  it("grants anon no privilege on any table, view or sequence", async () => {
    const { rows } = await db.query<{ relname: string }>(
      `select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind in ('r', 'v', 'S')
         and (has_table_privilege('anon', c.oid, 'select,insert,update,delete,truncate,references,trigger')
              or (c.relkind = 'S' and has_sequence_privilege('anon', c.oid, 'usage,select,update')))`,
    )
    expect(rows).toEqual([])
  })

  it("lets anon execute no function in the public or private schemas", async () => {
    const { rows } = await db.query<{ proname: string }>(
      `select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname in ('public', 'private') and has_function_privilege('anon', p.oid, 'execute')`,
    )
    expect(rows).toEqual([])
  })

  it("does not let anon use the private schema", async () => {
    const { rows } = await db.query<{ ok: boolean }>("select has_schema_privilege('anon', 'private', 'usage') as ok")
    expect(rows[0].ok).toBe(false)
  })

  it("lets signed-in users execute only the expected functions", async () => {
    const { rows } = await db.query<{ name: string }>(
      `select n.nspname || '.' || p.proname as name from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname in ('public', 'private') and has_function_privilege('authenticated', p.oid, 'execute')
       order by 1`,
    )
    expect(rows.map((r) => r.name)).toEqual([
      "private.admin_mfa_required",
      "private.answer_kind",
      "private.assert_admin",
      "private.copy_questions",
      "private.is_admin",
      "private.refuse",
      "private.write_audit",
      "public.create_draft_version",
      "public.create_form",
      "public.current_admin_status",
      "public.duplicate_form",
      "public.get_form_overview",
      "public.get_form_version",
      "public.list_forms",
      "public.log_admin_event",
      "public.publish_form_version",
      "public.save_form_draft",
      "public.set_form_status",
    ])
  })

  it("keeps the bootstrap function away from every API role", async () => {
    const { rows } = await db.query<{ anon: boolean; auth: boolean; service: boolean }>(
      `select has_function_privilege('anon', 'private.bootstrap_super_admin(text)', 'execute') as anon,
              has_function_privilege('authenticated', 'private.bootstrap_super_admin(text)', 'execute') as auth,
              has_function_privilege('service_role', 'private.bootstrap_super_admin(text)', 'execute') as service`,
    )
    expect(rows[0]).toEqual({ anon: false, auth: false, service: false })
  })
})

describe("anon (no session)", () => {
  for (const table of TABLES) {
    it(`cannot read ${table}`, async () => {
      await expect(
        asRole(db, "anon", null, (tx) => tx.query(`select 1 from public.${table} limit 1`)),
      ).rejects.toMatchObject({ code: "42501" })
    })

    it(`cannot write ${table}`, async () => {
      await expect(
        asRole(db, "anon", null, (tx) => tx.query(`insert into public.${table} default values`)),
      ).rejects.toMatchObject({ code: "42501" })
    })
  }

  it("cannot read the period-state view", async () => {
    await expect(
      asRole(db, "anon", null, (tx) => tx.query("select 1 from public.reporting_period_states")),
    ).rejects.toMatchObject({ code: "42501" })
  })

  it("cannot call the audit functions", async () => {
    await expect(
      asRole(db, "anon", null, (tx) => tx.query("select public.log_admin_event('form.viewed')")),
    ).rejects.toMatchObject({ code: "42501" })
    await expect(
      asRole(db, "anon", null, (tx) => tx.query("select public.record_auth_event('auth.signed_in')")),
    ).rejects.toMatchObject({ code: "42501" })
  })
})

describe("signed-in user without administrator access", () => {
  for (const table of TABLES.filter((t) => t !== "profiles")) {
    it(`sees no rows in ${table}`, async () => {
      const n = await asRole(db, "authenticated", USER(f), (tx) => count(tx, `select 1 from public.${table}`))
      expect(n).toBe(0)
    })
  }

  it("sees only their own profile", async () => {
    const rows = await asRole(db, "authenticated", USER(f), async (tx) => {
      const { rows } = await tx.query<{ email: string; role: string | null }>("select email, role from public.profiles")
      return rows
    })
    expect(rows).toEqual([{ email: "user@example.com", role: null }])
  })

  it("cannot give themselves administrator access", async () => {
    const updated = await asRole(db, "authenticated", USER(f), async (tx) => {
      const result = await tx.query("update public.profiles set role = 'super_admin' where id = $1", [f.userId])
      return result.affectedRows
    })
    expect(updated).toBe(0)
    const { rows } = await db.query<{ role: string | null }>("select role from public.profiles where id = $1", [
      f.userId,
    ])
    expect(rows[0].role).toBeNull()
  })

  it("cannot create rows in administrator tables", async () => {
    await expect(
      asRole(db, "authenticated", USER(f), (tx) =>
        tx.query("insert into public.sites (code, name) values ('Z9', 'Not allowed')"),
      ),
    ).rejects.toMatchObject({ code: "42501" })
  })

  it("cannot change or delete rows it cannot see", async () => {
    const affected = await asRole(db, "authenticated", USER(f), async (tx) => {
      const u = await tx.query("update public.sites set name = 'Changed'")
      const d = await tx.query("delete from public.form_categories")
      return (u.affectedRows ?? 0) + (d.affectedRows ?? 0)
    })
    expect(affected).toBe(0)
  })

  it("is refused by the administrator event function", async () => {
    await expect(
      asRole(db, "authenticated", USER(f), (tx) => tx.query("select public.log_admin_event('export.responses')")),
    ).rejects.toMatchObject({ code: "42501" })
  })
})

describe("super administrator", () => {
  for (const table of TABLES) {
    it(`reads ${table}`, async () => {
      const n = await asRole(db, "authenticated", ADMIN(f), (tx) => count(tx, `select 1 from public.${table}`))
      expect(n).toBeGreaterThan(0)
    })
  }

  for (const table of ADMIN_MANAGED) {
    it(`may change ${table}`, async () => {
      const ok = await asRole(db, "authenticated", ADMIN(f), async (tx) => {
        const { rows } = await tx.query<{ ok: boolean }>(
          `select has_table_privilege('authenticated', 'public.${table}', 'select,insert,update,delete') as ok`,
        )
        return rows[0].ok
      })
      expect(ok).toBe(true)
    })
  }

  it("creates a site", async () => {
    const n = await asRole(db, "authenticated", ADMIN(f), async (tx) => {
      await tx.query("insert into public.sites (code, name) values ('A3', 'Site A3')")
      return count(tx, "select 1 from public.sites")
    })
    expect(n).toBe(3)
  })

  it("cannot insert or delete responses directly", async () => {
    await expect(
      asRole(db, "authenticated", ADMIN(f), (tx) =>
        tx.query(
          `insert into public.submissions (form_id, form_version_id, idempotency_key)
           values ($1, $2, gen_random_uuid())`,
          [f.formId, f.versionId],
        ),
      ),
    ).rejects.toMatchObject({ code: "42501" })
    await expect(
      asRole(db, "authenticated", ADMIN(f), (tx) => tx.query("delete from public.submissions")),
    ).rejects.toMatchObject({ code: "42501" })
  })

  it("can review a response but not rewrite its answers", async () => {
    const affected = await asRole(db, "authenticated", ADMIN(f), async (tx) => {
      const r = await tx.query("update public.submissions set status = 'reviewed', reviewed_at = now()")
      return r.affectedRows
    })
    expect(affected).toBe(1)
    await expect(
      asRole(db, "authenticated", ADMIN(f), (tx) => tx.query("update public.submissions set site_id = $1", [f.siteA2])),
    ).rejects.toMatchObject({ code: "42501" })
    await expect(
      asRole(db, "authenticated", ADMIN(f), (tx) => tx.query("update public.submission_answers set value = '1'")),
    ).rejects.toMatchObject({ code: "42501" })
  })

  it("can only revoke personal links, not rewrite them", async () => {
    const affected = await asRole(db, "authenticated", ADMIN(f), async (tx) => {
      const r = await tx.query("update public.form_access_tokens set revoked_at = now(), revoked_by = $1", [f.adminId])
      return r.affectedRows
    })
    expect(affected).toBe(1)
    await expect(
      asRole(db, "authenticated", ADMIN(f), (tx) => tx.query("update public.form_access_tokens set use_count = 99")),
    ).rejects.toMatchObject({ code: "42501" })
  })

  it("cannot change or delete audit entries", async () => {
    await expect(
      asRole(db, "authenticated", ADMIN(f), (tx) => tx.query("update public.audit_logs set summary = 'x'")),
    ).rejects.toMatchObject({ code: "42501" })
    await expect(
      asRole(db, "authenticated", ADMIN(f), (tx) => tx.query("delete from public.audit_logs")),
    ).rejects.toMatchObject({ code: "42501" })
  })

  it("loses access when the account is deactivated", async () => {
    const n = await asOwner(db, async (tx) => {
      // A second administrator keeps the "at least one" rule satisfied.
      await tx.query("insert into auth.users (email) values ('second@example.com')")
      await tx.query("update public.profiles set role = 'super_admin' where email = 'second@example.com'")
      await tx.query("update public.profiles set is_active = false where id = $1", [f.adminId])
      await tx.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(ADMIN(f))])
      await tx.exec("set local role authenticated")
      return count(tx, "select 1 from public.sites")
    })
    expect(n).toBe(0)
  })
})

describe("administrator MFA requirement", () => {
  async function sitesVisibleWith(aal: "aal1" | "aal2") {
    return asOwner(db, async (tx) => {
      await tx.query("update public.app_settings set require_admin_mfa = true")
      await tx.query("select set_config('request.jwt.claims', $1, true)", [
        JSON.stringify({ ...ADMIN(f), role: "authenticated", aal }),
      ])
      await tx.exec("set local role authenticated")
      return count(tx, "select 1 from public.sites")
    })
  }

  it("hides everything from an administrator who has not passed MFA", async () => {
    expect(await sitesVisibleWith("aal1")).toBe(0)
  })

  it("allows an administrator who has passed MFA", async () => {
    expect(await sitesVisibleWith("aal2")).toBe(2)
  })
})

describe("service role (server-side secret key)", () => {
  it("bypasses row level security", async () => {
    const n = await asRole(db, "service_role", null, (tx) => count(tx, "select 1 from public.sites"))
    expect(n).toBe(2)
  })

  it("still cannot change the audit log", async () => {
    await expect(
      asRole(db, "service_role", null, (tx) => tx.query("delete from public.audit_logs")),
    ).rejects.toMatchObject({ code: "42501" })
  })

  it("cannot make anyone a super administrator", async () => {
    await expect(
      asRole(db, "service_role", null, (tx) => tx.query("select private.bootstrap_super_admin('user@example.com')")),
    ).rejects.toMatchObject({ code: "42501" })
  })
})

describe("storage", () => {
  it("creates the two buckets with their limits", async () => {
    const { rows } = await db.query<{ id: string; public: boolean; file_size_limit: string }>(
      "select id, public, file_size_limit::text from storage.buckets order by id",
    )
    expect(rows).toEqual([
      { id: "form-assets", public: true, file_size_limit: "2097152" },
      { id: "submission-files", public: false, file_size_limit: "10485760" },
    ])
  })

  it("refuses uploads from anon", async () => {
    await expect(
      asRole(db, "anon", null, (tx) =>
        tx.query("insert into storage.objects (bucket_id, name) values ('form-assets', 'x.png')"),
      ),
    ).rejects.toMatchObject({ code: "42501" })
  })

  it("lets administrators upload form assets but not submission files", async () => {
    await asRole(db, "authenticated", ADMIN(f), (tx) =>
      tx.query("insert into storage.objects (bucket_id, name) values ('form-assets', 'branding/logo.png')"),
    )
    await expect(
      asRole(db, "authenticated", ADMIN(f), (tx) =>
        tx.query("insert into storage.objects (bucket_id, name) values ('submission-files', 'x.pdf')"),
      ),
    ).rejects.toMatchObject({ code: "42501" })
  })

  it("shows submission files to administrators only", async () => {
    await db.query("insert into storage.objects (bucket_id, name) values ('submission-files', 'submissions/a.pdf')")
    const asAdmin = await asRole(db, "authenticated", ADMIN(f), (tx) =>
      count(tx, "select 1 from storage.objects where bucket_id = 'submission-files'"),
    )
    const asUser = await asRole(db, "authenticated", USER(f), (tx) =>
      count(tx, "select 1 from storage.objects where bucket_id = 'submission-files'"),
    )
    expect(asAdmin).toBe(1)
    expect(asUser).toBe(0)
  })
})
