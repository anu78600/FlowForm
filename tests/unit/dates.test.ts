import { describe, expect, it } from "vitest"

import { formatCalendarDate, formatCalendarRange, formatDate, formatLongDay, greetingFor, hourOfDay } from "@/lib/dates"

const india = { timezone: "Asia/Kolkata", locale: "en-IN" }
const london = { timezone: "Europe/London", locale: "en-GB" }

describe("dates in the organisation's time zone", () => {
  // 18:45 UTC on 9 Dec is 00:15 on 10 Dec in India
  const lateEvening = "2026-12-09T18:45:00Z"

  it("puts a timestamp on the organisation's calendar day, not the server's", () => {
    expect(formatLongDay(lateEvening, india)).toBe("Thursday, 10 December")
    expect(formatLongDay(lateEvening, london)).toBe("Wednesday 9 December")
    expect(formatDate(lateEvening, india)).toBe("10 Dec 2026")
  })

  it("reads the hour in the organisation's time zone", () => {
    expect(hourOfDay(lateEvening, india)).toBe(0)
    expect(hourOfDay(lateEvening, london)).toBe(18)
    expect(hourOfDay("2026-12-09T06:29:59Z", india)).toBe(11)
    expect(hourOfDay("2026-12-09T06:30:00Z", india)).toBe(12)
  })

  it.each([
    [0, "Good evening"],
    [4, "Good evening"],
    [5, "Good morning"],
    [11, "Good morning"],
    [12, "Good afternoon"],
    [16, "Good afternoon"],
    [17, "Good evening"],
    [23, "Good evening"],
  ] as const)("greets at %i:00 with %s", (hour, greeting) => {
    expect(greetingFor(hour)).toBe(greeting)
  })
})

describe("calendar days", () => {
  it("formats a day in the organisation's style without moving it to another day", () => {
    expect(formatCalendarDate("2026-12-09")).toBe("9 Dec 2026")
    expect(formatCalendarDate("2026-12-09", "en-US")).toBe("Dec 9, 2026")
    expect(formatCalendarDate("2027-01-01", "en-IN")).toBe("1 Jan 2027")
  })

  it("shows one date for a single day and a span otherwise", () => {
    expect(formatCalendarRange("2026-12-09", "2026-12-09")).toBe("9 Dec 2026")
    expect(formatCalendarRange("2026-12-08", "2026-12-09", "en-IN")).toBe("8–9 Dec 2026")
    expect(formatCalendarRange("2026-11-30", "2026-12-09", "en-IN")).toMatch(/^30 Nov\s*–\s*9 Dec 2026$/)
  })
})
