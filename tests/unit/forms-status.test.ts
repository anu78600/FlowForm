/**
 * How form and version statuses read on the admin screens. Which status
 * changes are allowed is checked against the database in
 * tests/db/form-functions.test.ts.
 */
import { describe, expect, it } from "vitest"

import { FORM_STATUS_DISPLAY, versionStatusDisplay } from "@/components/forms/form-status-badge"
import type { FormStatus, VersionStatus } from "@/lib/forms/stored"
import { Constants } from "@/types/database"

const FORM_STATUSES: readonly FormStatus[] = Constants.public.Enums.form_status
const VERSION_STATUSES: readonly VersionStatus[] = Constants.public.Enums.version_status

describe("status display", () => {
  it("gives every form and version status a label", () => {
    expect(FORM_STATUSES.map((status) => FORM_STATUS_DISPLAY[status].label)).toEqual([
      "Draft",
      "Published",
      "Closed",
      "Archived",
    ])
    for (const status of VERSION_STATUSES) {
      for (const formStatus of FORM_STATUSES) expect(versionStatusDisplay(status, formStatus).label).not.toBe("")
    }
  })

  it("calls the published version live only while its form is published", () => {
    expect(versionStatusDisplay("published", "published")).toMatchObject({ label: "Live", tone: "success" })
    for (const formStatus of ["draft", "closed", "archived"] as const) {
      expect(versionStatusDisplay("published", formStatus)).toMatchObject({ label: "Published", tone: "neutral" })
    }
  })

  it("shows drafts and superseded versions the same whatever the form's status", () => {
    for (const formStatus of FORM_STATUSES) {
      expect(versionStatusDisplay("draft", formStatus).label).toBe("Draft")
      expect(versionStatusDisplay("superseded", formStatus).label).toBe("Superseded")
    }
  })
})
