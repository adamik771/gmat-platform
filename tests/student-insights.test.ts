import { describe, expect, it } from "vitest"
import { reviewSummary, type ResultItem } from "../src/lib/practice-results"
import { describePractice, type PracticeWeek } from "../src/lib/practice-trend"

const skipped: ResultItem = { outcome: "skipped", elapsedMs: 0, confident: false }
const hit: ResultItem = { ...skipped, outcome: "correct", elapsedMs: 90000 }
const miss: ResultItem = { ...hit, outcome: "incorrect" }

describe("results review", () => {
  it("does not describe a blank or partly answered set as perfect", () => {
    expect(reviewSummary([skipped])).toMatchObject({ perfect: false, answered: 0, misses: 0 })
    expect(reviewSummary([hit, skipped])).toMatchObject({ perfect: false, answered: 1, skipped: 1, priorityIndex: 1 })
    expect(reviewSummary([hit])).toMatchObject({ perfect: true, priorityIndex: null })
  })
  it("points to the first confident miss without reordering the original questions", () => {
    const rows = [skipped, miss, hit, { ...miss, confident: true }]
    expect(reviewSummary(rows)).toMatchObject({ priorityIndex: 3, misses: 2, confidentMisses: 1 })
    expect(rows[0]).toBe(skipped)
    expect(reviewSummary([skipped, hit, miss]).priorityIndex).toBe(2)
  })
})

function week(index: number, accuracy: number | null, seconds: number | null, questions = 20): PracticeWeek {
  const sample = { questions, seconds }
  return {
    index, weekKey: String(index), weekLabel: "Week " + index,
    overallAccuracy: 70, quant: accuracy, verbal: null, di: null,
    samples: { Overall: sample, Quant: sample, Verbal: sample, DI: sample },
  }
}

describe("weekly practice comparisons", () => {
  it("uses the same two active weeks for section accuracy and pace", () => {
    const weeks = [week(1, 60, 92), week(2, null, 123), week(3, 75, 104)]
    const result = describePractice(weeks, "Quant")
    expect(result).toMatchObject({ points: 15, seconds: 12, previous: { date: "Week 1" } })
    expect(describePractice(weeks, "Overall").points).toBe(0)
    expect(describePractice(weeks, "DI").latest).toBeUndefined()
  })
  it("withholds tiny comparisons and never interprets missing timing as a faster solve", () => {
    const first = week(1, 70, 100)
    expect(describePractice([first], "Quant").points).toBeNull()
    expect(describePractice([first, week(2, 100, 12, 1)], "Quant")).toMatchObject({ points: null, seconds: null })
    expect(describePractice([first, week(2, 65, null)], "Quant")).toMatchObject({ points: -5, seconds: null })
  })
})
