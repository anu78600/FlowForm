/**
 * Test fixtures, created as the database owner. Each test file gets its own
 * database, so these rows exist only in tests.
 */
import type { PGlite, Transaction } from "@electric-sql/pglite"

import { createAuthUser } from "./harness.mts"

export interface Fixtures {
  adminId: string
  userId: string
  siteA1: string
  siteA2: string
  respondentId: string
  cycleId: string
  periodId: string
  nextPeriodId: string
  formId: string
  versionId: string
  questionId: string
  optionId: string
  otherFormId: string
  otherVersionId: string
  otherQuestionId: string
}

type Db = PGlite | Transaction

async function one<T>(db: Db, sql: string, params: unknown[] = []): Promise<T> {
  const { rows } = await db.query<T>(sql, params)
  if (rows.length !== 1) throw new Error(`Expected one row from: ${sql}`)
  return rows[0]
}

/** Creates a published form with one question and one option; returns its IDs. */
export async function createPublishedForm(db: Db, slug: string, cycleId: string | null) {
  const { id: formId } = await one<{ id: string }>(
    db,
    `insert into public.forms (slug, reporting_cycle_id, requires_site)
     values ($1, $2::uuid, $2::uuid is not null) returning id`,
    [slug, cycleId],
  )
  const { id: versionId } = await one<{ id: string }>(
    db,
    `insert into public.form_versions (form_id, version_number, title)
     values ($1, 1, 'Weekly site report') returning id`,
    [formId],
  )
  const { id: questionId } = await one<{ id: string }>(
    db,
    `insert into public.questions (form_version_id, key, type, title, position, is_required)
     values ($1, 'work_progress', 'percentage', 'Overall work progress', 0, true) returning id`,
    [versionId],
  )
  const { id: choiceQuestionId } = await one<{ id: string }>(
    db,
    `insert into public.questions (form_version_id, key, type, title, position)
     values ($1, 'weather', 'single_choice', 'Weather today', 1) returning id`,
    [versionId],
  )
  const { id: optionId } = await one<{ id: string }>(
    db,
    `insert into public.question_options (question_id, value, label, position)
     values ($1, 'clear', 'Clear', 0) returning id`,
    [choiceQuestionId],
  )
  await db.query(`update public.form_versions set status = 'published', published_at = now() where id = $1`, [
    versionId,
  ])
  await db.query(
    `update public.forms set status = 'published', current_version_id = $2, first_published_at = now()
     where id = $1`,
    [formId, versionId],
  )
  return { formId, versionId, questionId, optionId }
}

export async function seedFixtures(db: PGlite): Promise<Fixtures> {
  const adminId = await createAuthUser(db, "admin@example.com")
  const userId = await createAuthUser(db, "user@example.com")
  await db.query("select private.bootstrap_super_admin('admin@example.com')")

  const { rows: sites } = await db.query<{ id: string; code: string }>(
    `insert into public.sites (code, name, weight) values ('A1', 'Site A1', 1200000), ('A2', 'Site A2', 800000)
     returning id, code`,
  )
  const siteA1 = sites.find((s) => s.code === "A1")!.id
  const siteA2 = sites.find((s) => s.code === "A2")!.id

  const { id: respondentId } = await one<{ id: string }>(
    db,
    `insert into public.respondents (full_name, phone) values ('Rahul Sharma', '+919876543210') returning id`,
  )
  await db.query(`insert into public.site_assignments (site_id, respondent_id) values ($1, $3), ($2, $3)`, [
    siteA1,
    siteA2,
    respondentId,
  ])

  const { id: cycleId } = await one<{ id: string }>(
    db,
    `insert into public.reporting_cycles (name, frequency) values ('Weekly: construction', 'weekly') returning id`,
  )
  const { id: periodId } = await one<{ id: string }>(
    db,
    `insert into public.reporting_periods (cycle_id, name, period_start, period_end, opens_at, deadline_at, late_until)
     values ($1, 'Current week', current_date - 1, current_date + 5,
             now() - interval '1 day', now() + interval '6 days', now() + interval '8 days')
     returning id`,
    [cycleId],
  )
  const { id: nextPeriodId } = await one<{ id: string }>(
    db,
    `insert into public.reporting_periods (cycle_id, name, period_start, period_end, opens_at, deadline_at)
     values ($1, 'Next week', current_date + 6, current_date + 12,
             now() + interval '6 days', now() + interval '13 days')
     returning id`,
    [cycleId],
  )

  const main = await createPublishedForm(db, "weekly-site-report", cycleId)
  const other = await createPublishedForm(db, "safety-check", cycleId)

  return {
    adminId,
    userId,
    siteA1,
    siteA2,
    respondentId,
    cycleId,
    periodId,
    nextPeriodId,
    formId: main.formId,
    versionId: main.versionId,
    questionId: main.questionId,
    optionId: main.optionId,
    otherFormId: other.formId,
    otherVersionId: other.versionId,
    otherQuestionId: other.questionId,
  }
}

/** Inserts a submission as the database owner and returns its ID. */
export async function insertSubmission(
  db: Db,
  values: {
    formId: string
    versionId: string
    periodId?: string | null
    siteId?: string | null
  },
): Promise<string> {
  const { id } = await one<{ id: string }>(
    db,
    `insert into public.submissions (form_id, form_version_id, reporting_period_id, site_id, idempotency_key)
     values ($1, $2, $3, $4, gen_random_uuid()) returning id`,
    [values.formId, values.versionId, values.periodId ?? null, values.siteId ?? null],
  )
  return id
}

export const ADMIN = (f: Fixtures) => ({ sub: f.adminId, email: "admin@example.com" })
export const USER = (f: Fixtures) => ({ sub: f.userId, email: "user@example.com" })
