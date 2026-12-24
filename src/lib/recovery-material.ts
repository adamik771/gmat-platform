import type { ParsedChapter, ParsedQuestion } from "./content"
import { builderEligibility } from "./advanced-review"
import { resolveChapterAssignment } from "./practice-tests-map"
import { findSimilarQuestions } from "./similar-questions"
import { withContextLastSeen } from "./question-selection"

function chapterOf(q: ParsedQuestion) {
  const match = resolveChapterAssignment(q.setSlug, q.subtopic)
  // A catch-all bank assignment isn't evidence of a matching skill.
  return q.challengeFor || (match.viaDefault ? null : match.chapter)
}

export function recoveryItems(
  seed: ParsedQuestion, bank: ParsedQuestion[],
  history: { lastSeen: ReadonlyMap<string, number>; errored: boolean }
) {
  if (history.errored) return []
  const seen = withContextLastSeen(bank, history.lastSeen)
  const contexts = new Set([seed.context?.trim()].filter(Boolean))
  const chapter = chapterOf(seed)
  const candidates = bank.filter(q =>
    q.section === seed.section && q.topic === seed.topic && q.type === seed.type &&
    !q.challengeFor && q.options.length && builderEligibility(q.id) !== "hold" &&
    !seen.has(q.id) && q.id !== seed.id &&
    ((chapter && chapterOf(q) === chapter) ||
      (seed.subtopic && seed.subtopic !== seed.topic && q.subtopic === seed.subtopic))
  )
  const ids: string[] = []
  for (const { question } of findSimilarQuestions(seed, candidates, candidates.length)) {
    const context = question.context?.trim()
    if (context && contexts.has(context)) continue
    if (context) contexts.add(context)
    ids.push(question.id)
    if (ids.length === 3) break
  }
  return ids
}

export function recoveryReading(q: ParsedQuestion, chapters: ParsedChapter[]) {
  const available = chapters.filter(ch => ch.section === q.section)
  const source = available.find(ch => ch.sections.some(s =>
    s.type === "reading" && s.checkQuestionIds.includes(q.id)))
    ?? available.find(ch => ch.slug === q.relatedReading)
    ?? available.find(ch => ch.slug === chapterOf(q))
    ?? available.find(ch => ch.problemSets.some(set => set.questionIds.includes(q.id)))
    ?? available.find(ch => ch.sections.some(s => s.pretestQuestionIds.includes(q.id)))
  if (!source) return null
  const readings = source.sections.filter(s => s.type === "reading")
  const words = new Set(q.subtopic.toLowerCase().match(/[a-z0-9]{4,}/g) ?? [])
  const ranked = readings.map(s => {
    const title = new Set(s.title.toLowerCase().split(/[^a-z0-9]+/))
    const body = new Set(s.body.toLowerCase().split(/[^a-z0-9]+/))
    let score = s.checkQuestionIds.includes(q.id) ? 1000 : 0
    if (words.size && s.title.toLowerCase().startsWith(q.subtopic.toLowerCase())) score += 8
    for (const word of words) {
      if (title.has(word)) score += 5
      if (body.has(word)) score++
    }
    return { s, score }
  }).sort((a,b) => b.score - a.score)
  // Don't invent an exact match when the skill is ambiguous.
  const section = ranked.length === 1 || (ranked[0]?.score > (ranked[1]?.score ?? 0))
    ? ranked[0]?.s : null
  return {
    href: "/chapters/" + source.slug + (section ? "#" + section.id : ""),
    title: section?.title ?? source.title,
  }
}
