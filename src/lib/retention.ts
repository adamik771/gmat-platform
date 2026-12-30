import type { ParsedQuestion, PracticeChapterGroup } from "./content"

type Accuracy = { correct: number; total: number }
export type Retention = { slug: string; title: string; initial: Accuracy; delayed: Accuracy; revisit: boolean }
type Row = { question_id: string; is_correct: boolean; hints_revealed: number | null; created_at: string }
const week = 7 * 86400000

// Caller supplies complete, chronologically ordered history. Treat unknown
// prior exposure conservatively, including another item on the same passage.
export function chapterRetention(
  rows: Row[], outside: Iterable<string>, groups: Pick<PracticeChapterGroup, "chapterSlug" | "chapterTitle" | "tests">[],
  bank: Map<string, Pick<ParsedQuestion, "context">>,
) {
  const chapters = new Map<string, typeof groups[number]>()
  for (const group of groups) {
    for (const test of group.tests) for (const id of test.questionIds) chapters.set(id, group)
  }
  const seen = new Set<string>()
  const passages = new Set<string>()
  function first(id: string) {
    const q = bank.get(id)
    if (!q || seen.has(id)) return false
    seen.add(id)
    const context = q.context?.trim()
    if (context && passages.has(context)) return false
    if (context) passages.add(context)
    return true
  }
  for (const id of outside) first(id)
  const start = new Map<string, number>()
  const results = new Map<string, Retention>()
  for (const row of rows) {
    if (!first(row.question_id) || row.hints_revealed !== 0) continue
    const group = chapters.get(row.question_id)
    const at = Date.parse(row.created_at)
    if (!group || !Number.isFinite(at)) continue
    const slug = group.chapterSlug
    if (!start.has(slug)) start.set(slug, at)
    const result = results.get(slug) ?? {
      slug, title: group.chapterTitle, initial: { correct: 0, total: 0 }, delayed: { correct: 0, total: 0 }, revisit: false,
    }
    const score = at - start.get(slug)! < week ? result.initial : result.delayed
    score.total++
    if (row.is_correct) score.correct++
    const { initial, delayed } = result
    result.revisit = initial.total >= 3 && delayed.total >= 3 &&
      initial.correct / initial.total - delayed.correct / delayed.total >= 0.15 - 1e-9
    results.set(slug, result)
  }
  return Array.from(results.values()).sort((a,b) => Number(b.revisit) - Number(a.revisit) ||
    b.delayed.total - a.delayed.total)
}
