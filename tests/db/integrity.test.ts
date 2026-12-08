/**
 * Data integrity rules enforced by the database itself: the one-report-per-site
 * rule, composite keys, overlap exclusions, version immutability and guards.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import type { PGlite } from "@electric-sql/pglite"

import { createPublishedForm, insertSubmission, seedFixtures, type Fixtures } from "./fixtures"
import { asOwner, count, createAuthUser, createTestDatabase } from "./harness.mts"

let db: PGlite
let f: Fixtures

beforeAll(async () => {
  db = await createTestDatabase()
  f = await seedFixtures(db)
})

afterAll(async () => {
  await db?.close()
})

describe("one report per site per reporting period (the mandatory rule)", () => {
  it("rejects a second report for the same form, period and site", async () => {
    await expect(
      asOwner(db, async (tx) => {
        await insertSubmission(tx, { formId: f.formId, versionId: f.versionId, periodId: f.periodId, siteId: f.siteA1 })
        await insertSubmission(tx, { formId: f.formId, versionId: f.versionId, periodId: f.periodId, siteId: f.siteA1 })
      }),
    ).rejects.toMatchObject({ code: "23505", constraint: "submissions_one_per_site_per_period" })
  })

  it("accepts other sites, other periods and other forms", async () => {
    const n = await asOwner(db, async (tx) => {
      await insertSubmission(tx, { formId: f.formId, versionId: f.versionId, periodId: f.periodId, siteId: f.siteA1 })
      await insertSubmission(tx, { formId: f.formId, versionId: f.versionId, periodId: f.periodId, siteId: f.siteA2 })
      await insertSubmission(tx, {
        formId: f.formId,
        versionId: f.versionId,
        periodId: f.nextPeriodId,
        siteId: f.siteA1,
      })
      await insertSubmission(tx, {
        formId: f.otherFormId,
        versionId: f.otherVersionId,
        periodId: f.periodId,
        siteId: f.siteA1,
      })
      return count(tx, "select 1 from public.submissions")
    })
    expect(n).toBe(4)
  })

  it("refuses a site-based report without a period, which would bypass the rule", async () => {
    await expect(
      asOwner(db, (tx) => insertSubmission(tx, { formId: f.formId, versionId: f.versionId, siteId: f.siteA1 })),
    ).rejects.toMatchObject({ code: "23514", constraint: "submissions_site_needs_period" })
  })

  it("allows any number of responses to a form without sites or periods", async () => {
    const n = await asOwner(db, async (tx) => {
      await insertSubmission(tx, { formId: f.formId, versionId: f.versionId })
      await insertSubmission(tx, { formId: f.formId, versionId: f.versionId })
      return count(tx, "select 1 from public.submissions")
    })
    expect(n).toBe(2)
  })

  it("treats a retried submission (same idempotency key) as a duplicate attempt", async () => {
    await expect(
      asOwner(db, async (tx) => {
        const sql = `insert into public.submissions (form_id, form_version_id, idempotency_key)
                     values ($1, $2, '00000000-0000-4000-8000-000000000001')`
        await tx.query(sql, [f.formId, f.versionId])
        await tx.query(sql, [f.formId, f.versionId])
      }),
    ).rejects.toMatchObject({ code: "23505", constraint: "submissions_idempotency_key_key" })
  })

  it("issues readable, random reference codes", async () => {
    const codes = await asOwner(db, async (tx) => {
      await insertSubmission(tx, { formId: f.formId, versionId: f.versionId })
      await insertSubmission(tx, { formId: f.formId, versionId: f.versionId })
      const { rows } = await tx.query<{ reference_code: string }>("select reference_code from public.submissions")
      return rows.map((r) => r.reference_code)
    })
    expect(codes).toHaveLength(2)
    for (const code of codes) {
      expect(code).toMatch(/^FF-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$/)
    }
    expect(codes[0]).not.toBe(codes[1])
  })
})

describe("composite keys", () => {
  it("refuses a submission whose version belongs to another form", async () => {
    await expect(
      asOwner(db, (tx) => insertSubmission(tx, { formId: f.formId, versionId: f.otherVersionId })),
    ).rejects.toMatchObject({ code: "23503", constraint: "submissions_version_fk" })
  })

  it("refuses an answer to a question from a different version", async () => {
    await expect(
      asOwner(db, async (tx) => {
        const id = await insertSubmission(tx, { formId: f.formId, versionId: f.versionId })
        await tx.query(
          `insert into public.submission_answers (submission_id, question_id, form_version_id, value)
           values ($1, $2, $3, '"x"')`,
          [id, f.otherQuestionId, f.versionId],
        )
      }),
    ).rejects.toMatchObject({ code: "23503", constraint: "submission_answers_question_fk" })
  })

  it("refuses an answer that claims a different version than its submission", async () => {
    await expect(
      asOwner(db, async (tx) => {
        const id = await insertSubmission(tx, { formId: f.formId, versionId: f.versionId })
        await tx.query(
          `insert into public.submission_answers (submission_id, question_id, form_version_id, value)
           values ($1, $2, $3, '"x"')`,
          [id, f.otherQuestionId, f.otherVersionId],
        )
      }),
    ).rejects.toMatchObject({ code: "23503", constraint: "submission_answers_submission_fk" })
  })

  it("refuses a live version that belongs to another form", async () => {
    await expect(
      asOwner(db, async (tx) => {
        // The key is checked at commit (so publishing can reorder rows); check it now.
        await tx.exec("set constraints all immediate")
        await tx.query("update public.forms set current_version_id = $2 where id = $1", [f.formId, f.otherVersionId])
      }),
    ).rejects.toMatchObject({ code: "23503", constraint: "forms_current_version_fk" })
  })
})

describe("versions are frozen once published", () => {
  it("refuses changes to a published version", async () => {
    await expect(
      asOwner(db, (tx) => tx.query("update public.form_versions set title = 'Edited' where id = $1", [f.versionId])),
    ).rejects.toMatchObject({ code: "42501" })
  })

  it("refuses new, changed or deleted questions and options in a published version", async () => {
    await expect(
      asOwner(db, (tx) =>
        tx.query(
          `insert into public.questions (form_version_id, key, type, title, position)
           values ($1, 'extra', 'short_text', 'Extra', 9)`,
          [f.versionId],
        ),
      ),
    ).rejects.toMatchObject({ code: "42501" })
    await expect(
      asOwner(db, (tx) => tx.query("update public.questions set title = 'Changed' where id = $1", [f.questionId])),
    ).rejects.toMatchObject({ code: "42501" })
    await expect(
      asOwner(db, (tx) => tx.query("delete from public.questions where id = $1", [f.questionId])),
    ).rejects.toMatchObject({ code: "42501" })
    await expect(
      asOwner(db, (tx) => tx.query("update public.question_options set label = 'Sunny' where id = $1", [f.optionId])),
    ).rejects.toMatchObject({ code: "42501" })
  })

  it("refuses to delete a published version on its own", async () => {
    await expect(
      asOwner(db, (tx) => tx.query("delete from public.form_versions where id = $1", [f.versionId])),
    ).rejects.toMatchObject({ code: "42501" })
  })

  it("refuses a version created as anything but a draft", async () => {
    await expect(
      asOwner(db, (tx) =>
        tx.query(
          `insert into public.form_versions (form_id, version_number, title, status, published_at)
           values ($1, 2, 'v2', 'published', now())`,
          [f.formId],
        ),
      ),
    ).rejects.toMatchObject({ code: "42501" })
  })

  it("allows one draft at a time", async () => {
    await expect(
      asOwner(db, async (tx) => {
        await tx.query("insert into public.form_versions (form_id, version_number, title) values ($1, 2, 'v2')", [
          f.formId,
        ])
        await tx.query("insert into public.form_versions (form_id, version_number, title) values ($1, 3, 'v3')", [
          f.formId,
        ])
      }),
    ).rejects.toMatchObject({ code: "23505", constraint: "form_versions_one_draft" })
  })

  it("publishes a new draft by superseding the live version", async () => {
    const states = await asOwner(db, async (tx) => {
      const { rows } = await tx.query<{ id: string }>(
        `insert into public.form_versions (form_id, version_number, title, based_on_version_id)
         values ($1, 2, 'Weekly site report v2', $2) returning id`,
        [f.formId, f.versionId],
      )
      const draftId = rows[0].id
      await tx.query(
        `insert into public.questions (form_version_id, key, type, title, position)
         values ($1, 'work_progress', 'percentage', 'Overall work progress (%)', 0)`,
        [draftId],
      )
      await tx.query("update public.form_versions set status = 'superseded', superseded_at = now() where id = $1", [
        f.versionId,
      ])
      await tx.query("update public.form_versions set status = 'published', published_at = now() where id = $1", [
        draftId,
      ])
      await tx.query("update public.forms set current_version_id = $2 where id = $1", [f.formId, draftId])
      const result = await tx.query<{ version_number: number; status: string }>(
        "select version_number, status::text from public.form_versions where form_id = $1 order by 1",
        [f.formId],
      )
      return result.rows
    })
    expect(states).toEqual([
      { version_number: 1, status: "superseded" },
      { version_number: 2, status: "published" },
    ])
  })

  it("refuses two published versions at once", async () => {
    await expect(
      asOwner(db, async (tx) => {
        const { rows } = await tx.query<{ id: string }>(
          "insert into public.form_versions (form_id, version_number, title) values ($1, 2, 'v2') returning id",
          [f.formId],
        )
        await tx.query("update public.form_versions set status = 'published', published_at = now() where id = $1", [
          rows[0].id,
        ])
      }),
    ).rejects.toMatchObject({ code: "23505", constraint: "form_versions_one_published" })
  })

  it("deletes a form that has no responses, with all its versions", async () => {
    const remaining = await asOwner(db, async (tx) => {
      const temp = await createPublishedForm(tx, "temporary-form", null)
      await tx.query("delete from public.forms where id = $1", [temp.formId])
      return count(tx, "select 1 from public.form_versions where form_id = $1", [temp.formId])
    })
    expect(remaining).toBe(0)
  })

  it("refuses to delete a form that has responses", async () => {
    await expect(
      asOwner(db, async (tx) => {
        await insertSubmission(tx, { formId: f.formId, versionId: f.versionId })
        await tx.query("delete from public.forms where id = $1", [f.formId])
      }),
    ).rejects.toSatisfy((error: { code?: string; table?: string }) =>
      // foreign_key_violation (PostgreSQL 17) or restrict_violation (newer releases)
      ["23503", "23001"].includes(error.code ?? ""),
    )
  })

  it("still lets an account be deleted after it created and published a version", async () => {
    const after = await asOwner(db, async (tx) => {
      const author = await createAuthUser(tx, "publisher@example.com")
      const { rows: forms } = await tx.query<{ id: string }>(
        "insert into public.forms (slug) values ('published-by-author') returning id",
      )
      const { rows: versions } = await tx.query<{ id: string }>(
        `insert into public.form_versions (form_id, version_number, title, created_by)
         values ($1, 1, 'v1', $2) returning id`,
        [forms[0].id, author],
      )
      await tx.query(
        "update public.form_versions set status = 'published', published_at = now(), published_by = $2 where id = $1",
        [versions[0].id, author],
      )
      await tx.query("delete from auth.users where id = $1", [author])
      const { rows } = await tx.query<{ created_by: string | null; published_by: string | null; status: string }>(
        "select created_by, published_by, status::text from public.form_versions where id = $1",
        [versions[0].id],
      )
      return rows[0]
    })
    expect(after).toEqual({ created_by: null, published_by: null, status: "published" })
  })
})

describe("sites, assignments and periods", () => {
  it("treats Site IDs case-insensitively", async () => {
    await expect(
      asOwner(db, (tx) => tx.query("insert into public.sites (code, name) values ('a1', 'Duplicate')")),
    ).rejects.toMatchObject({ code: "23505", constraint: "sites_code_key" })
  })

  it("allows one in-charge per site on any date", async () => {
    await expect(
      asOwner(db, async (tx) => {
        const { rows } = await tx.query<{ id: string }>(
          "insert into public.respondents (full_name) values ('Amit Verma') returning id",
        )
        await tx.query("insert into public.site_assignments (site_id, respondent_id) values ($1, $2)", [
          f.siteA1,
          rows[0].id,
        ])
      }),
    ).rejects.toMatchObject({ code: "23P01", constraint: "site_assignments_one_in_charge" })
  })

  it("allows a hand-over on consecutive dates, and deputies alongside the in-charge", async () => {
    const n = await asOwner(db, async (tx) => {
      const { rows } = await tx.query<{ id: string }>(
        "insert into public.respondents (full_name) values ('Suresh Kumar') returning id",
      )
      const suresh = rows[0].id
      await tx.query(
        "update public.site_assignments set valid_to = current_date + 9 where site_id = $1 and valid_to is null",
        [f.siteA1],
      )
      await tx.query(
        "insert into public.site_assignments (site_id, respondent_id, valid_from) values ($1, $2, current_date + 10)",
        [f.siteA1, suresh],
      )
      await tx.query("insert into public.site_assignments (site_id, respondent_id, role) values ($1, $2, 'deputy')", [
        f.siteA2,
        suresh,
      ])
      return count(tx, "select 1 from public.site_assignments")
    })
    expect(n).toBe(4)
  })

  it("refuses overlapping periods in the same cycle", async () => {
    await expect(
      asOwner(db, (tx) =>
        tx.query(
          `insert into public.reporting_periods (cycle_id, name, period_start, period_end, opens_at, deadline_at)
           values ($1, 'Overlap', current_date, current_date + 2, now(), now() + interval '1 day')`,
          [f.cycleId],
        ),
      ),
    ).rejects.toMatchObject({ code: "23P01", constraint: "reporting_periods_no_overlap" })
  })

  it("ignores cancelled periods when checking overlaps", async () => {
    const n = await asOwner(db, async (tx) => {
      await tx.query("update public.reporting_periods set status = 'cancelled' where id = $1", [f.periodId])
      await tx.query(
        `insert into public.reporting_periods (cycle_id, name, period_start, period_end, opens_at, deadline_at)
         values ($1, 'Replacement week', current_date - 1, current_date + 5, now(), now() + interval '1 day')`,
        [f.cycleId],
      )
      return count(tx, "select 1 from public.reporting_periods where cycle_id = $1", [f.cycleId])
    })
    expect(n).toBe(3)
  })

  it("computes each period's effective state from its dates", async () => {
    const states = await asOwner(db, async (tx) => {
      const { rows: cycle } = await tx.query<{ id: string }>(
        "insert into public.reporting_cycles (name, frequency) values ('State check', 'custom') returning id",
      )
      const c = cycle[0].id
      const insert = (name: string, offsetDays: number, opens: string, deadline: string, late: string | null) =>
        tx.query(
          `insert into public.reporting_periods
             (cycle_id, name, period_start, period_end, opens_at, deadline_at, late_until)
           values ($1, $2, current_date + $3::int, current_date + $3::int,
                   now() + $4::interval, now() + $5::interval, now() + $6::interval)`,
          [c, name, offsetDays, opens, deadline, late],
        )
      await insert("upcoming", 0, "1 day", "2 days", null)
      await insert("open", 10, "-1 day", "1 day", null)
      await insert("late", 20, "-3 days", "-1 day", "1 day")
      await insert("closed", 30, "-3 days", "-2 days", "-1 day")
      await insert("cancelled", 40, "-1 day", "1 day", null)
      await tx.query(
        "update public.reporting_periods set status = 'cancelled' where cycle_id = $1 and name = 'cancelled'",
        [c],
      )
      const { rows } = await tx.query<{ name: string; effective_state: string }>(
        "select name, effective_state::text from public.reporting_period_states where cycle_id = $1 order by period_start",
        [c],
      )
      return rows
    })
    expect(states.map((s) => [s.name, s.effective_state])).toEqual([
      ["upcoming", "upcoming"],
      ["open", "open"],
      ["late", "late"],
      ["closed", "closed"],
      ["cancelled", "cancelled"],
    ])
  })
})

describe("time zones", () => {
  it("rejects an unknown organisation time zone", async () => {
    await expect(
      asOwner(db, (tx) => tx.query("update public.app_settings set timezone = 'Mars/Olympus'")),
    ).rejects.toMatchObject({ code: "22023" })
  })

  it("gives a new reporting cycle the organisation time zone", async () => {
    const tz = await asOwner(db, async (tx) => {
      const { rows } = await tx.query<{ timezone: string }>(
        "insert into public.reporting_cycles (name, frequency) values ('Monthly HR', 'monthly') returning timezone",
      )
      return rows[0].timezone
    })
    expect(tz).toBe("Asia/Kolkata")
  })

  it("accepts a valid IANA time zone for a cycle", async () => {
    const tz = await asOwner(db, async (tx) => {
      const { rows } = await tx.query<{ timezone: string }>(
        "insert into public.reporting_cycles (name, frequency, timezone) values ('Gulf', 'weekly', 'Asia/Dubai') returning timezone",
      )
      return rows[0].timezone
    })
    expect(tz).toBe("Asia/Dubai")
  })
})
