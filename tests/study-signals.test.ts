import { describe, expect, it } from "vitest"
import { chapterStudyMinutes, type ChapterSection } from "@/lib/content"
import { needsPractice, officialAssignment, readSet, readTime, studentPace } from "@/lib/study-signals"
import { blindQueue, retryInsight } from "@/lib/blind-review"
import { chapterRetention } from "@/lib/retention"

describe("personal chapter estimates", () => {
  const sections: ChapterSection[] = ["a","b","c"].map(id => ({
    id, type: "reading", title: id, body: "word ".repeat(200), pretestQuestionIds: [], checkQuestionIds: [id],
  }))
  const course = [{ slug: "ch", section: "Quant" as const, sections }]
  const sample = { reading: 150, example: 30, exercise: 170, explanation: 100, solved: 1 }
  const insufficient = { "pace:ch:a": sample, "pace:ch:b": sample }
  it("keeps defaults until three samples, isolates subjects, and discounts submitted work", () => {
    expect(studentPace(insufficient, course)).toEqual({})
    const state = { ...insufficient, "pace:ch:c": { ...sample, reading: 50, exercise: 45 } }
    const pace = studentPace(state, course)
    expect(pace.Quant).toMatchObject({reading: 1.5, check: 1.5})
    expect(pace.Verbal).toBeUndefined()
    expect(chapterStudyMinutes(sections)).toBe(15)
    expect(chapterStudyMinutes(sections, undefined, pace.Quant)).toBe(25)
    expect(chapterStudyMinutes(sections, { sectionsRead: { a: true }, questions: { b: { submitted: true } } }, pace.Quant)).toBe(15)
    expect(chapterStudyMinutes(sections, { sectionsRead: { a: true, b: true, c: true } }, pace.Quant)).toBe(0)
  })
  it("rejects impossible measurements and ignores long idle gaps", () => {
    expect(readTime(sample, 0)).toBeNull()
    expect(readTime({ ...sample, example: -1 }, 1)).toBeNull()
    expect(studentPace({ ...insufficient, "pace:ch:c": { ...sample, solved: 0, reading: 3000 } }, course)).toEqual({})
  })
})

describe("blind review", () => {
  const a = { submitted: true, elapsedMs: 90000, hintsRevealed: 0, confidence: null }
  it("uses uncertainty or long timing, not correctness; skips hints and blanks", () => {
    const questions = Array(6).fill({ section: "Quant" })
    expect(blindQueue([a, { ...a, confidence: "low" }, { ...a, confidence: "high", elapsedMs: 210000 },
      { ...a, confidence: "medium" }, { ...a, hintsRevealed: 1, confidence: "low" },
      { ...a, submitted: false, confidence: "low" }], questions)).toEqual([1, 2, 3])
    expect(blindQueue([a, { ...a, confidence: "high" }], questions)).toEqual([0])
    expect(blindQueue([{ ...a, hintsRevealed: 1 }], questions)).toEqual([])
    expect(retryInsight(true, false)).toContain("changed")
    expect(retryInsight(false, true)).toContain("then correct")
    expect(retryInsight(false, false)).toContain("Missed twice")
  })
})

describe("seven-day retention", () => {
  const ids = "abcdefghijkl".split("")
  const groups = [{ chapterSlug: "a", chapterTitle: "A", tests: [{ questionIds: ids, id:"1", label:"Test", count:12,
    difficultyMix:{easy:4,medium:4,hard:4}, estimatedMinutes:25 }] }]
  const bank = new Map(ids.map(id => [id, { context: ["g","h"].includes(id) ? "same text" : "" }]))
  const attempt = (id: string, day: number, correct=true, hints=0) => ({
    question_id: id, created_at: new Date(day * 86400000).toISOString(), is_correct: correct, hints_revealed:hints,
  })
  it("counts only fresh, unaided questions on each side of the exact seven-day boundary", () => {
    const rows = [attempt("a",0), attempt("b",1), attempt("c",6.999), attempt("g",7),
      attempt("h",7), attempt("a",7), attempt("e",7,false), attempt("f",7,false),
      attempt("i",8,true,1), attempt("i",9), attempt("k",10), attempt("other",11)]
    const [r] = chapterRetention(rows, ["k"], groups, bank)
    expect(r.initial).toEqual({correct:3,total:3})
    expect(r.delayed).toEqual({correct:1,total:3})
    expect(r.revisit).toBe(true)
    expect(chapterRetention(rows, ["h","k"], groups, bank)[0].revisit).toBe(false)
  })
  it("does not turn a missing hint history or repeated question into a later result", () => {
    const rows = [attempt("a",0), attempt("a",8), { ...attempt("b",9), hints_revealed:null }]
    expect(chapterRetention(rows, [], groups, bank)[0].delayed.total).toBe(0)
  })
})

describe("official sets", () => {
  const last = { total: 8, correct: 7, issue: "Timing", difficulty: "Hard", solve: 18, review: 15 } as const
  it("budgets solve and review by subject, adjusts level on return and ignores tiny samples", () => {
    expect(officialAssignment("Quant",33)).toMatchObject({total:9, solve:18, review:15})
    expect(officialAssignment("DI",33).total).toBe(7)
    expect(officialAssignment("Quant",33,last)).toMatchObject({difficulty:"Medium", solve:16, review:17})
    expect(needsPractice("Quant",{...last,total:1,correct:0})).toBe(false)
    expect(officialAssignment("Quant",30,{...last,issue:"None",correct:8}).difficulty).toBe("Hard")
  })
  it("rejects malformed results and strips unrelated state", () => {
    expect(readSet({...last, official_exam_scores: []})).toEqual(last)
    for (const invalid of [{total:0},{correct:9},{solve:NaN},{review:-1},{issue:"unknown"},{difficulty:"easy"}]) {
      expect(readSet({...last,...invalid})).toBeNull()
    }
  })
})
