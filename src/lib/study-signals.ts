import type { Section } from "@/types"
import type { ParsedChapter } from "./content"
import type { UserState } from "./user-state-keys"
import { SECTION_TARGET_SECONDS } from "./pacing"

export type SectionTime = { reading: number; example: number; exercise: number; explanation: number; solved: number }
export type Pace = { reading: number; check: number; readingSamples: number; checkSamples: number }
export type PaceMap = Partial<Record<Section | "General", Pace>>
export const paceKey = (slug: string, id: string) => `pace:${slug}:${id}` as const
export const officialKey = (slug: string) => `official-work:${slug}` as const

const whole = (v: unknown, min: number, max: number): v is number =>
  typeof v === "number" && Number.isInteger(v) && v >= min && v <= max

export function readTime(raw: unknown, checks: number): SectionTime | null {
  if (!raw || typeof raw !== "object") return null
  const { reading, example, exercise, explanation, solved } = raw as SectionTime
  if (![reading, example, exercise, explanation].every(n => whole(n, 0, 7200)) ||
      !whole(solved, 0, checks) || reading + example + exercise + explanation < 30) return null
  return { reading, example, exercise, explanation, solved }
}

// A single skim or a long break shouldn't determine next week's timetable.
// Learn reading (including worked examples) and solve + review independently.
function factor(ratios: number[]) {
  if (ratios.length < 3) return 1
  const sorted = [...ratios].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  const median = (sorted[mid] + sorted[Math.floor((sorted.length - 1) / 2)]) / 2
  return Math.max(0.75, Math.min(1.8, median))
}

export function studentPace(state: UserState, chapters: Pick<ParsedChapter, "section" | "slug" | "sections">[]): PaceMap {
  const out: PaceMap = {}
  for (const subject of ["Quant", "Verbal", "DI"] as const) {
    const reading: number[] = []
    const checks: number[] = []
    for (const ch of chapters) {
      if (ch.section !== subject) continue
      for (const s of ch.sections) {
        const count = new Set([...s.pretestQuestionIds, ...s.checkQuestionIds]).size
        const t = readTime(state[paceKey(ch.slug, s.id)], count)
        if (!t) continue
        const words = ((s.intro ?? "") + " " + s.body).match(/\S+/g)?.length ?? 0
        const read = (t.reading + t.example) / (words * 0.6)
        if (words >= 100 && read >= 0.4 && read <= 3) reading.push(read)
        const solve = (t.exercise + t.explanation) / (180 * t.solved)
        if (t.solved && t.exercise && solve >= 0.35 && solve <= 3) checks.push(solve)
      }
    }
    if (reading.length >= 3 || checks.length >= 3) out[subject] = {
      reading: factor(reading), check: factor(checks), readingSamples: reading.length, checkSamples: checks.length,
    }
  }
  return out
}

export const difficulties = ["Medium", "Medium to hard", "Hard"] as const
export const issues = ["Timing", "Concept", "Approach", "Misread", "Calculation", "None"] as const
export type OfficialSet = {
  total: number; correct: number; solve: number; review: number
  difficulty: typeof difficulties[number]; issue: typeof issues[number]
}
export type OfficialLog = OfficialSet & { at: number }
export function readSet(raw: unknown): OfficialSet | null {
  if (!raw || typeof raw !== "object") return null
  const { total, correct, solve, review, difficulty, issue } = raw as OfficialSet
  if (!whole(total, 1, 100) || !whole(correct, 0, total) || !whole(solve, 1, 360) ||
      !whole(review, 0, 360) || !difficulties.includes(difficulty) || !issues.includes(issue)) return null
  return { total, correct, solve, review, difficulty, issue }
}

export function latestSet(raw: unknown, now: number): OfficialLog | undefined {
  const set = readSet(raw)
  const at = (raw as OfficialLog | undefined)?.at
  if (set && whole(at, 1, now)) return { ...set, at }
}

export function needsPractice(section: Section, log: OfficialSet) {
  return log.total >= 3 && (log.correct / log.total < 0.75 || log.issue !== "None" ||
    log.solve * 60 > SECTION_TARGET_SECONDS[section] * log.total * 1.3)
}

export function officialAssignment(section: Section, minutes: number, last?: OfficialSet) {
  const focus = last && needsPractice(section, last)
  const solve = Math.max(1, Math.floor(minutes * (focus ? 0.5 : 0.55)))
  const total = Math.max(1, Math.floor(solve * 60 / SECTION_TARGET_SECONDS[section]))
  const difficulty = focus ? "Medium" : last && last.total >= 5 && last.correct / last.total >= 0.9
    ? "Hard" : "Medium to hard"
  const tip = last?.issue === "Timing" ? "Mark where you lost time and redo that step without a timer."
    : last?.issue === "Misread" ? "Restate exactly what the question asks before solving."
    : last?.issue === "Concept" ? "Revisit one worked example before starting the set."
    : last?.issue === "Calculation" ? "Estimate the answer first, then check the arithmetic."
    : "Redo misses and guesses before reading the official explanations."
  return { total, solve, review: minutes - solve, difficulty, tip }
}
