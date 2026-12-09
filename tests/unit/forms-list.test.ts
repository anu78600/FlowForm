import { describe, expect, it } from "vitest"

import {
  FORM_LIST_PAGE_SIZE,
  formListHref,
  isFiltered,
  listFormsArgs,
  parseFormList,
  parseFormListParams,
  type FormListParams,
} from "@/lib/forms/list"
import { liveVersion, parseFormOverview } from "@/lib/forms/overview"
import { statusMoves } from "@/lib/forms/status"

const DEFAULTS: FormListParams = { q: "", tab: "all", category: null, sort: "updated", page: 1 }
const CATEGORY = "5b0f3a52-9b6e-4f0e-8d0d-5b8f3f8e7c21"
const FORM_ID = "8b4ad5d6-7c38-4d68-9a4e-3a3f1f8f2b10"
const VERSION_ID = "1f0c3a52-9b6e-4f0e-8d0d-5b8f3f8e7c21"

describe("parseFormListParams", () => {
  it("reads the list's state from the address", () => {
    expect(
      parseFormListParams({
        q: "  site report ",
        status: "closed",
        category: CATEGORY.toUpperCase(),
        sort: "title",
        page: "3",
      }),
    ).toEqual({ q: "site report", tab: "closed", category: CATEGORY, sort: "title", page: 3 })
  })

  it("leaves anything unrecognised at its default", () => {
    expect(parseFormListParams({})).toEqual(DEFAULTS)
    expect(
      parseFormListParams({ status: "deleted", category: "safety", sort: "colour", page: "-2", q: ["a", "b"] }),
    ).toEqual({ ...DEFAULTS, q: "a" })
    for (const page of ["0", "1.5", "abc", "1e400"]) expect(parseFormListParams({ page }).page).toBe(1)
  })

  it("keeps a search to 100 characters", () => {
    expect(parseFormListParams({ q: "x".repeat(150) }).q).toHaveLength(100)
  })
})

describe("formListHref", () => {
  it("leaves defaults out of the address", () => {
    expect(formListHref(DEFAULTS)).toBe("/admin/forms")
    expect(formListHref(DEFAULTS, { tab: "all", sort: "updated" })).toBe("/admin/forms")
  })

  it("goes back to the first page on any change but the page", () => {
    const params = { ...DEFAULTS, q: "fire & safety", page: 4 }
    expect(formListHref(params, { tab: "draft" })).toBe("/admin/forms?q=fire+%26+safety&status=draft")
    expect(formListHref(params, { page: 5 })).toBe("/admin/forms?q=fire+%26+safety&page=5")
    expect(formListHref(params, { category: CATEGORY, sort: "responses" })).toBe(
      `/admin/forms?q=fire+%26+safety&category=${CATEGORY}&sort=responses`,
    )
  })

  it("round-trips through parseFormListParams", () => {
    const params: FormListParams = { q: "a&b=c", tab: "archived", category: CATEGORY, sort: "created", page: 2 }
    const href = formListHref(params, { page: 2 })
    const query = Object.fromEntries(new URL(href, "http://localhost").searchParams)
    expect(parseFormListParams(query)).toEqual(params)
  })
})

describe("isFiltered and listFormsArgs", () => {
  it("say what the database is asked for", () => {
    expect(isFiltered(DEFAULTS)).toBe(false)
    expect(isFiltered({ ...DEFAULTS, sort: "title", page: 3 })).toBe(false)
    expect(isFiltered({ ...DEFAULTS, tab: "archived" })).toBe(true)
    expect(listFormsArgs(DEFAULTS)).toEqual({
      p_search: undefined,
      p_status: undefined,
      p_category_id: undefined,
      p_sort: "updated",
      p_limit: FORM_LIST_PAGE_SIZE,
      p_offset: 0,
    })
    expect(listFormsArgs({ q: "fire", tab: "draft", category: CATEGORY, sort: "title", page: 3 })).toEqual({
      p_search: "fire",
      p_status: "draft",
      p_category_id: CATEGORY,
      p_sort: "title",
      p_limit: FORM_LIST_PAGE_SIZE,
      p_offset: 2 * FORM_LIST_PAGE_SIZE,
    })
  })
})

describe("parseFormList", () => {
  const row = {
    id: FORM_ID,
    slug: "site-visit",
    status: "published",
    title: "Site visit",
    category: { id: CATEGORY, name: "Safety" },
    live_version_number: 2,
    draft_version_id: VERSION_ID,
    draft_version_number: 3,
    has_unpublished_changes: true,
    question_count: 12,
    response_count: 40,
    last_response_at: "2026-12-09T09:30:00+00:00",
    updated_at: "2026-12-09T10:00:00+00:00",
    created_at: "2026-12-01T10:00:00+00:00",
  }

  it("puts rows in the app's terms and counts each tab", () => {
    const list = parseFormList({ total: 1, counts: { published: 3, draft: 2, archived: 4 }, forms: [row] })
    expect(list.counts).toEqual({ all: 5, published: 3, draft: 2, closed: 0, archived: 4 })
    expect(list.forms[0]).toEqual({
      id: FORM_ID,
      slug: "site-visit",
      status: "published",
      title: "Site visit",
      category: { id: CATEGORY, name: "Safety" },
      liveVersionNumber: 2,
      draftVersionId: VERSION_ID,
      draftVersionNumber: 3,
      hasUnpublishedChanges: true,
      questionCount: 12,
      responseCount: 40,
      lastResponseAt: "2026-12-09T09:30:00+00:00",
      updatedAt: "2026-12-09T10:00:00+00:00",
      createdAt: "2026-12-01T10:00:00+00:00",
    })
  })

  it("throws on an answer that isn't the expected shape", () => {
    expect(() => parseFormList({ total: 1, counts: {}, forms: [{ ...row, status: "deleted" }] })).toThrow()
    expect(() => parseFormList(null)).toThrow()
  })
})

describe("parseFormOverview", () => {
  const version = (number: number, status: string, id: string) => ({
    id,
    version_number: number,
    status,
    title: "Site visit",
    revision: 3,
    change_note: null,
    published_at: status === "draft" ? null : "2026-12-02T10:00:00+00:00",
    superseded_at: null,
    updated_at: "2026-12-09T10:00:00+00:00",
    question_count: 4,
    response_count: status === "published" ? 7 : 0,
  })
  const raw = {
    id: FORM_ID,
    slug: "site-visit",
    status: "published",
    title: "Site visit",
    description: null,
    category: null,
    current_version_id: FORM_ID,
    draft_version_id: VERSION_ID,
    created_at: "2026-12-01T10:00:00+00:00",
    updated_at: "2026-12-09T10:00:00+00:00",
    first_published_at: "2026-12-02T10:00:00+00:00",
    closed_at: null,
    archived_at: null,
    question_count: 4,
    response_count: 7,
    last_response_at: null,
    versions: [version(2, "draft", VERSION_ID), version(1, "published", FORM_ID)],
  }

  it("finds the live version among the versions", () => {
    const overview = parseFormOverview(raw)
    expect(overview.versions.map((v) => v.versionNumber)).toEqual([2, 1])
    expect(liveVersion(overview)).toMatchObject({ versionNumber: 1, status: "published", responseCount: 7 })
    expect(liveVersion(parseFormOverview({ ...raw, current_version_id: null }))).toBeNull()
  })
})

describe("statusMoves", () => {
  const offered = (status: Parameters<typeof statusMoves>[0], hasLive: boolean) =>
    statusMoves(status, hasLive).map((move) => move.label)

  it("offers the moves that make sense from each status", () => {
    expect(offered("published", true)).toEqual(["Close", "Unpublish", "Archive"])
    expect(offered("closed", true)).toEqual(["Reopen", "Archive"])
    expect(offered("draft", true)).toEqual(["Publish again", "Archive"])
    expect(offered("draft", false)).toEqual(["Archive"])
    expect(offered("archived", true)).toEqual(["Restore"])
  })

  it("names the form in each confirmation and says what happens to responses or the link", () => {
    for (const status of ["published", "closed", "draft", "archived"] as const) {
      for (const move of statusMoves(status, true)) {
        expect(move.title("Site visit")).toContain("“Site visit”")
        expect(move.description).toMatch(/link|Publish it again/)
      }
    }
  })
})
