import { describe, expect, it } from "vitest"
import {
  buildSchedule,
  calendar,
  checkIn,
  type PlannerInput,
} from "@/lib/weekly-planner"
import {
  defaultPreferences,
  parsePreferences,
  resizeWeek,
  validDay,
} from "@/lib/planner-preferences"

const input: PlannerInput = {
  todayIso: "2026-12-16",
  examDate: "2027-01-25",
  target: 695,
  baseline: 625,
  official: [{ date: "2026-11-22", examNumber: 1, total: 625 }],
  mockCount: 0,
  reviews: 0,
  practice: [],
  weak: [
    {
      topic: "Algebra",
      accuracy: 0.5,
      attempts: 20,
      section: "Quant",
      chapterSlug: "linear",
      setSlug: "algebra",
    },
  ],
  chapters: [
    {
      key: "chapter-linear",
      title: "Equations",
      href: "/chapters/linear",
      section: "Quant",
      pretest: "passed",
    },
  ],
  drills: [
    {
      key: "drill-algebra",
      title: "Algebra",
      href: "/practice/session/algebra",
      section: "Quant",
    },
    {
      key: "drill-data-sufficiency",
      title: "Data Sufficiency",
      href: "/practice/session/data-sufficiency",
      section: "DI",
    },
    {
      key: "drill-critical-reasoning",
      title: "Critical Reasoning",
      href: "/practice/session/critical-reasoning",
      section: "Verbal",
    },
  ],
}
const base = defaultPreferences(20)
const week = buildSchedule(input, base)
const today = week.entries.filter((e) => e.day === week.today)

describe("weekly planner", () => {
  it("anchors dates to the provided local calendar, not the server day", () => {
    const c = calendar("2027-01-03", null)
    expect(c.today).toBe(6)
    expect(c.iso(0)).toBe("2026-12-28")
    expect(c.iso(7)).toBe("2027-01-04")
    expect(c.end).toBe(56)
    expect(validDay("2027-02-29")).toBe(false)
    expect(validDay("2028-02-29")).toBe(true)
  })

  it("preserves days off and fills longer weeks without time or item duplication", () => {
    for (const hours of [3, 10, 15, 20, 25, 30, 40, 50]) {
      const slots = resizeWeek(base.slots, hours)!
      expect(slots[6]).toBe(0)
      const p = buildSchedule({ ...input, examDate: null }, { ...base, slots })
      expect(
        p.entries
          .filter((e) => e.day >= 7 && e.day < 14)
          .reduce((n, e) => n + e.task.minutes, 0)
      ).toBe(hours * 60)
      expect(new Set(p.entries.map((e) => e.task.id)).size).toBe(
        p.entries.length
      )
      for (const e of p.entries) expect(e.task.minutes).toBeLessThanOrEqual(65)
    }
    expect(resizeWeek([0, 0, 0, 0, 0, 60, 0], 40)).toBeNull()
  })

  it("does not mutate history, manufacture a baseline or allocate a paid exam", () => {
    const original = structuredClone(input)
    expect(week.entries.find((e) => e.task.mock)?.task.title).toBe(
      "Official practice exam 2"
    )
    expect(week.reason).toContain("50%")
    expect(today[0].task.href).toBe("/chapters/linear")
    const p = buildSchedule(
      {
        ...input,
        official: [
          ...input.official,
          { date: "2026-12-06", examNumber: 2, total: 665 },
        ],
      },
      base
    )
    expect(p.entries.some((e) => e.task.mock)).toBe(false)
    const legacy = buildSchedule(
      { ...input, official: [{ date: "2026-10-11", total: 645 }] },
      base
    )
    expect(legacy.roadmap.kind).toBe("classify")
    expect(legacy.entries.some((e) => e.task.mock)).toBe(false)
    expect(input).toEqual(original)
    expect(base.records).toEqual([])
  })

  it("reserves a single full baseline and a later debrief, or shows the conflict", () => {
    const beginner = { ...input, official: [], baseline: null }
    const p = buildSchedule(beginner, base)
    const mock = p.entries.find((e) => e.task.mock)!
    expect(mock.task.minutes).toBe(145)
    expect(p.entries.filter((e) => e.day === mock.day)).toHaveLength(1)
    expect(
      p.entries.find((e) => e.task.key === "debrief")!.day
    ).toBeGreaterThan(mock.day)
    const small = buildSchedule(beginner, {
      ...base,
      slots: Array(7).fill(120),
    })
    expect(small.warnings.join(" ")).toContain("2h 25m")
    expect(small.entries.some((e) => e.task.mock)).toBe(false)
  })

  it("keeps completed blocks, retries later, and carries moved work across Monday", () => {
    const saved = checkIn(base, [today[0]], input.todayIso, "retry")
    const adjusted = checkIn(
      saved,
      today.slice(1),
      input.todayIso,
      "move",
      true
    )
    const p = buildSchedule(input, adjusted)
    expect(p.entries.filter((e) => e.done)).toHaveLength(1)
    expect(
      p.entries.find((e) => e.task.mode === "Reinforcement")!.day
    ).toBeGreaterThanOrEqual(p.today + 2)
    for (const t of today.slice(1)) {
      const moved = p.entries.filter((e) => e.task.id === t.task.id)
      expect(moved).toHaveLength(1)
      expect(moved[0].day).toBeGreaterThan(p.today)
    }
    const later = buildSchedule({ ...input, todayIso: "2026-12-21" }, adjusted)
    expect(later.entries.some((e) => e.task.id === today[1].task.id)).toBe(true)
    const unavailable = buildSchedule(input, {
      ...adjusted,
      slots: Array(7).fill(0),
    })
    expect(unavailable.waiting.length).toBeGreaterThan(0)
    expect(unavailable.entries.filter((e) => e.done)).toHaveLength(1)
  })

  it("does not backfill time saved by a pretest or overload the final week", () => {
    const prefs = checkIn(base, [today[0]], input.todayIso, "short")
    const p = buildSchedule(input, prefs)
    expect(
      p.entries
        .filter((e) => e.day === p.today)
        .reduce((n, e) => n + e.task.minutes, 0)
    ).toBe(base.slots[p.today] - today[0].task.minutes + 10)
    const final = buildSchedule(
      { ...input, examDate: "2026-12-21" },
      checkIn(base, today, input.todayIso, "move", true)
    )
    expect(
      final.entries.some((e) => e.task.mock || e.day >= final.end - 1)
    ).toBe(false)
    for (const d of final.weekDays(0))
      expect(
        final.entries
          .filter((e) => e.day === d)
          .reduce((n, e) => n + e.task.minutes, 0)
      ).toBeLessThanOrEqual(45)
  })

  it("keeps the planner boundary narrow and rejects malformed records", () => {
    expect(
      parsePreferences({ ...base, chapter_progress: { lost: true } })
    ).toEqual(base)
    expect(parsePreferences({ ...base, slots: Array(7).fill(-15) })).toBeNull()
    expect(parsePreferences({ ...base, off: ["not-a-date"] })).toBeNull()
    const a = checkIn(base, [today[0]], input.todayIso, "done")
    expect(
      parsePreferences({ ...a, records: [...a.records, ...a.records] })
    ).toBeNull()
    expect(
      parsePreferences({
        ...a,
        records: [{ ...a.records[0], key: "https://example.org" }],
      })
    ).toBeNull()
  })
})
