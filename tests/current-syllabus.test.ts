import { describe, expect, it } from "vitest"
import { cardsFor } from "@/lib/chapter-recall"
import { resolveGradedSetRun } from "@/lib/chapter-set-version"
import {
  getAllChapters, getAllQuestions, getChapterBySlug, getPracticeChapterGroups,
  getQuestionsByIds, getQuestionsBySetSlug, getQuestionsForHistory,
} from "@/lib/content"
import { restorePracticeResumeVersions } from "@/lib/practice-resume"
import { isRetiredQuestion, previousDeck } from "@/lib/question-revisions"

const active = getAllQuestions()
const tests = getPracticeChapterGroups().flatMap(group => group.tests)
const chapters = getAllChapters()
const archived = getQuestionsForHistory().filter(q => isRetiredQuestion(q.id))

describe("current syllabus and historic question identity", () => {
  it("keeps retired items out of fresh pools, checks, pretests and chapter sets", () => {
    const ids = new Set(active.map(q => q.id))
    const replaced = previousDeck([...ids])!.filter(isRetiredQuestion)
    expect(new Set(replaced)).toEqual(new Set(archived.map(q => q.id)))
    expect(replaced).toHaveLength(26)
    expect(archived.every(q => !ids.has(q.id))).toBe(true)
    const pins = chapters.flatMap(c => [
      ...c.sections.flatMap(s => [...s.pretestQuestionIds, ...s.checkQuestionIds]),
      ...c.problemSets.flatMap(p => p.questionIds),
    ])
    expect([...pins, ...tests.flatMap(t => t.questionIds)].every(id => ids.has(id))).toBe(true)
    const outOfScope = /\b(?:geometry|triangles?|rectangles?|rectangular|perimeter|transversals?|perpendicular|circumference|hypotenuse|pythagorean|inscribed|isosceles|cylinders?|square plots|volume of a sphere)\b/i
    expect(active.filter(q => q.section !== "Verbal" &&
      outOfScope.test(q.subtopic + " " + q.prompt)).map(q => q.id)).toEqual([])
    for (const c of chapters) {
      for (const s of c.sections) expect(s.title + " " + s.body).not.toMatch(/\b(?:geometry|Pythagorean|isosceles|perimeter)\b/i)
    }
  })

  it("restores original graded runs, not answers under the new IDs", () => {
    const changed = chapters.flatMap(c => c.problemSets)
      .filter(p => p.previousQuestionIds?.some(isRetiredQuestion))
    expect(changed).toHaveLength(6)
    for (const p of changed) {
      const original = getQuestionsByIds(p.previousQuestionIds!)
      const current = getQuestionsByIds(p.questionIds)
      for (const questionIds of [undefined, p.previousQuestionIds]) {
        const restored = resolveGradedSetRun(current, original, { idx: 1, answers: [true], questionIds })
        expect(restored?.questions.map(q => q.id)).toEqual(p.previousQuestionIds)
        expect(restored?.previousVersion).toBe(true)
      }
    }
    const intro = cardsFor(getChapterBySlug("quant-section-intro")!)
    expect(intro.find(c => c.id === "7c1f8a122a947625")?.front).toContain("How many Quant questions")
  })

  it("keeps old numbered tests and topic drills resumable in the student's saved order", () => {
    const drills = [...new Set(archived.map(q => q.setSlug))].map(slug => ({
      id: slug, questionIds: getQuestionsBySetSlug(slug).map(q => q.id),
    }))
    const expected = { userId: "fixture", now: 50000 }
    let tested = 0
    for (const {id: slug, questionIds} of [...tests, ...drills]) {
      const prior = previousDeck(questionIds)
      if (!prior) continue
      tested++
      const old = getQuestionsByIds(prior).reverse()
      const current = getQuestionsByIds(questionIds)
      const extra = old.filter(q => isRetiredQuestion(q.id))
      const raw = {
        version: 1, ...expected, slug, mode: "study", isReplay: false, updatedAt: expected.now,
        questionIds: old.map(q => q.id), currentIdx: 1, currentElapsedMs: 300,
        states: old.map((q,i) => ({
          selected: i === 0 ? 0 : null, submitted: i === 0, elapsedMs: 20, hintsRevealed: 0,
          confidence: null, firstInteractionMs: null, twoPartSelections: q.twoPartColumns?.map(() => null),
        })),
      }
      const restore = (snapshot: unknown) =>
        restorePracticeResumeVersions(snapshot, current, undefined, { ...expected, slug }, extra)
      const restored = restore(raw)
      expect(restored?.previousVersion).toBe(true)
      expect(restored?.questions.map(q => q.id)).toEqual(raw.questionIds)
      expect(restore({ ...raw, userId: "someone-else" })).toBeNull()
      expect(restore({ ...raw, questionIds: ["unknown", ...raw.questionIds.slice(1)] })).toBeNull()
      expect(restore(null)).toBeNull()
    }
    expect(tested).toBeGreaterThanOrEqual(12)
  })

  it("checks the integer constraints, rates and both columns of the replacement data problems", () => {
    const answer = (id: string) => {
      const [q] = getQuestionsByIds([id])
      return q.twoPartCorrectAnswers?.map(i => Number(q.options[i])) ?? q.options[q.correctAnswer]
    }
    const range = Array.from({ length: 137 }, (_, i) => i)
    const feasible = range.flatMap(a => range.map(b => [a, b]))
    const cartons = feasible.filter(([s,t]) => s >= 4 && t >= 4 && s + t <= 18 && 6*s + 10*t === 138)
    expect(cartons).toEqual([answer("two-part-analysis-q97")])
    const renewals = feasible.filter(([p,r]) => p > 0 && 2*p === 2*r && 5*(136-p) === 12*r)
    expect(renewals).toEqual([answer("two-part-analysis-q99")])
    expect(feasible.filter(([a,b]) => a+b === 50 && 5*a + 8*b === 310)).toEqual([answer("two-part-analysis-q96")])
    expect(feasible.filter(([a,b]) => 5*a === 3*b && a + 12 === b - 12)).toEqual([answer("two-part-analysis-q98")])
    const notebooks = feasible.filter(([a,b]) => a > 0 && b > 0 && 7*a + 11*b === 205)
    expect(notebooks.length).toBeGreaterThan(1)
    expect(notebooks.filter(([a,b]) => a+b < 23)).toEqual([[1,18]])
    expect(answer("data-sufficiency-q110")).toContain("TOGETHER")
    const rates = [[108,12,16],[150,24,20],[100,9,14],[133,13,18],[168,14,24]]
      .map(([closed, reopened, hours]) => (closed - reopened) / hours)
    expect(answer("table-analysis-q94")).toBe("Team " + "ABCDE"[rates.indexOf(Math.max(...rates))])
  })
})
