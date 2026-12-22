import { describe, expect, it } from "vitest"
import { builderEligibility } from "@/lib/advanced-review"
import { chapterChallenges } from "@/lib/chapter-challenges"
import { getAllChapters, getAllQuestions, getPracticeChapterGroups, getQuestionSets, getQuestionsByIds } from "@/lib/content"

const bank = getAllQuestions()
const originals = bank.filter(q => !q.challengeFor)
const answer = (slug: string) => {
  const q = chapterChallenges.find(q => q.challengeFor?.startsWith(slug))!
  return q.options[q.correctAnswer]
}

describe("optional transfer questions", () => {
  it("keeps permanent history IDs outside graded sets, topic drills and fixed tests", () => {
    const chapters = getAllChapters().filter(c => c.problemSets.length)
    const fixed = new Set([
      ...chapters.flatMap(c => c.problemSets.flatMap(s => s.questionIds)),
      ...getPracticeChapterGroups().flatMap(g => g.tests.flatMap(t => t.questionIds)),
    ])
    const drills = new Set(getQuestionSets().map(s => s.slug))
    expect(chapterChallenges.map(q => q.challengeFor).sort()).toEqual(chapters.map(c => c.slug).sort())
    expect(getQuestionsByIds(chapterChallenges.map(q => q.id))).toEqual(chapterChallenges)
    for (const q of chapterChallenges) {
      const version = q.challengeFor === "quant-03-estimation" ? 2 : 1
      expect(q.id).toBe("challenge-" + q.challengeFor + "-v" + version + "-q1")
      expect(fixed.has(q.id)).toBe(false)
      expect(drills.has(q.setSlug)).toBe(false)
      expect(q.section).toBe(chapters.find(c => c.slug === q.challengeFor)?.section)
      expect(q.difficulty).toBe("Advanced")
      expect(new Set(q.options).size).toBe(5)
      expect(q.explanation).not.toContain("undefined")
      if (q.type === "Two-Part Analysis") {
        expect(q.twoPartCorrectAnswers?.map(i => q.options[i])).toEqual(["4", "7"])
        expect(q.twoPartColumns).toEqual(["Large", "Small"])
      } else {
        expect(q.options[q.correctAnswer]).toBeTruthy()
        expect(q.correctAnswerLetter).toBe("ABCDE"[q.correctAnswer])
      }
      if (q.type === "Reading Comprehension") expect(q.context).toBeTruthy()
    }
  })

  it("keeps reviewed legacy items available by ID without treating every Advanced label as Hard", () => {
    const hard = originals.filter(q => builderEligibility(q.id) === "hard")
    const held = originals.filter(q => builderEligibility(q.id) === "hold")
    expect(hard).toHaveLength(155)
    expect(held).toHaveLength(13)
    expect(hard.every(q => q.difficulty === "Advanced")).toBe(true)
    expect(getQuestionsByIds(held.map(q => q.id))).toEqual(held)
    expect(builderEligibility("arithmetic-q118")).toBe("standard")
    expect(builderEligibility("arithmetic-q24")).toBe("hold")
    for (const section of ["Quant", "Verbal", "DI"]) {
      expect([...hard, ...chapterChallenges].filter(q => q.section === section).length).toBeGreaterThanOrEqual(45)
    }
  })

  it("checks rounding, divisibility, signs and boundaries by enumeration", () => {
    const integers = Array.from({ length: 2700 }, (_, i) => i + 1)
    const stock = integers.filter(n => {
      const first = n - Math.ceil(n / 6)
      return first - Math.ceil(first / 5) === 37
    })
    expect(answer("quant-01")).toBe(String(Math.max(...stock)))
    const oldMargin = (498 - 452) / 498
    const newMargin = (502 - 455) / 502
    expect(answer("quant-03")).toBe((100 * (newMargin / oldMargin - 1)).toFixed(1) + "%")
    const flashes = integers.filter(t => t % 18 === 0 && t % 30 === 0 && t % 24 !== 12)
    expect(answer("quant-07")).toBe(String(flashes.length))
    const square = integers.find(n => n > 100 && n % 7 === 2 && n % 5 === 4 && Number.isInteger(Math.sqrt(n)))
    expect(answer("quant-10")).toBe(String(square))
    const roots = integers.slice(0, 100).filter(n => {
      const diff = Math.sqrt(n + 9) - Math.sqrt(n)
      return diff > 0.5 && diff < 1
    })
    expect(answer("quant-12")).toBe(String(roots.length))
    const solutions = integers.map(n => n - 100).filter(x => Math.abs(2*x - 3) < Math.abs(x + 6) && Math.abs(x - 2) >= 3)
    expect(answer("quant-15")).toBe(String(solutions.length))
    const seq = [3, 8]
    while (seq.length < 100) seq.push(Math.abs(seq.at(-1)! - seq.at(-2)!))
    expect(answer("quant-16")).toBe(String(seq.reduce((a, b) => a + b)))
  })

  it("counts the four-digit numbers, panel selections and schedules independently", () => {
    let digits = 0
    for (let n = 1000; n < 10000; n += 5) {
      const d = [...String(n)].map(Number)
      if (new Set(d).size === 4 && d.filter(x => x % 2 === 0).length === 2) digits++
    }
    expect(answer("quant-24")).toBe(String(digits))
    let panels = 0
    for (let mask = 0; mask < 2 ** 11; mask++) {
      const selected = Array.from({ length: 11 }, (_, i) => (mask >> i) & 1)
      const engineers = selected.slice(0, 6).reduce((a, b) => a + b)
      if (selected.reduce((a, b) => a + b) !== 6 || engineers < 2 || engineers > 4) continue
      const pair = selected[0] + selected[1]
      if (pair < 2 && (!selected[6] || pair === 1)) panels++
    }
    expect(answer("quant-25")).toBe(String(panels))
    let schedules = 0
    function visit(order: string, left: string) {
      if (!left) {
        const b = order.indexOf("B")
        if (b === order.indexOf("A") + 2 && order.indexOf("C") > b + 1) schedules++
      }
      for (const letter of left) visit(order + letter, left.replace(letter, ""))
    }
    visit("", "ABCDEFG")
    expect(answer("quant-26")).toBe(String(schedules))
  })

  it("checks the updated case denominator, the pass counterexamples and the ticket constraint", () => {
    const data = chapterChallenges.find(q => q.type === "Graphics Interpretation")!.chartSpec!.data
    const target = data.reduce((sum, row) => sum + Number(row.submitted), 0) * 0.8
    const done = data.map(row => Number(row.resolved) * (row.x === "C" ? 0.9 : 1))
    const required = target - done.reduce((sum, count) => sum + count, 0)
    expect(answer("graphics")).toBe(Math.round(required * 100 / (Number(data[2].submitted) - done[2])) + "%")
    const outcomes = new Set<boolean>()
    const tickets = new Set<boolean>()
    for (let a = 1; a <= 25; a++) for (let b = 1; b <= 25; b++) {
      if (7*a + 11*b === 110) tickets.add(a > b)
      const ratio = 24*a / (45*b)
      if (a >= 2*b && ratio > 1.25 && ratio < 1.5) outcomes.add(24*a + 45*b > 30*(a+b))
    }
    expect(tickets).toEqual(new Set([true]))
    expect(answer("data-sufficiency")).toMatch(/^Statement \(2\) ALONE/)
    expect(outcomes.size).toBe(2)
    expect(answer("di-timing")).toContain("NOT sufficient")
  })
})
