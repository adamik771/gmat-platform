import { localDayIso } from "./utils"
import { builderEligibility } from "./advanced-review"
import { createHash } from "node:crypto"
import { flashcardContext } from "../content/flashcard-context"
import {
  getAllChapters,
  getPracticeChapterGroups,
  type ParsedChapter,
} from "./content"
import { isChapterRead } from "./chapter-progress-merge"
import { REVEAL_SENTINEL, transformRecallChecks } from "./recall-reveal"
import type { UserState } from "./user-state-keys"
import {
  parseRecord,
  readRating,
  recallKey,
  reviewKey,
  reviewKinds,
  retentionDue,
  type Deck,
  type RecallCard,
  type Records,
  type ReviewKind,
} from "./study-review"

const deckCache = new WeakMap<ParsedChapter, RecallCard[]>()

// Derive cards only from existing material. Reordering a lesson must not
// reassign a student's interval to a different concept.
export function cardsFor(chapter: ParsedChapter): RecallCard[] {
  const cached = deckCache.get(chapter)
  if (cached) return cached
  const cards: RecallCard[] = []
  function add(sectionId: string, source: string, front: string, back: string) {
    const digest = createHash("sha256")
      .update(front + "\n" + back)
      .digest("hex")
      .slice(0, 16)
    // Same timing and method-selection recall, with the old syllabus aside
    // removed. Only this precise edit should retain the original interval.
    const id = chapter.slug === "quant-section-intro" && digest === "f8a3f487ed186695"
      ? "7c1f8a122a947625"
      : digest
    if (!cards.some((c) => c.id === id)) {
      // Ratings belong to the original chapter check, not its standalone wording.
      const copy = flashcardContext[recallKey(chapter.slug, id)]
      cards.push({ front, back, source, ...copy, id, sectionId })
    }
  }
  for (const section of chapter.sections) {
    const lines = transformRecallChecks(section.body).split("\n")
    lines.forEach((line, i) => {
      const back = line.split(REVEAL_SENTINEL)[1]?.trim()
      const front = lines[i - 2]?.split("**Recall check.**")[1]?.trim()
      if (
        !front ||
        !back ||
        front.length > 440 ||
        /\b(above|below|previous example|earlier example|this passage)\b|\?\s*\([^)]{12,}\)\s*\w/i.test(
          front
        )
      )
        return
      add(section.id, section.title, front, back)
    })
  }
  // Some short chapters use worked questions rather than inline reveals.
  if (cards.length < 2) {
    const summary = chapter.sections.find((s) => s.type === "summary")
    if (summary) {
      const points = summary.body
        .split("\n")
        .filter((p) => p.startsWith("- "))
        .map((p) => p.slice(2))
      if (points.length === 3 && points.every((p) => p.length < 220)) {
        for (const point of points) {
          const words = point.split(" ")
          const cut = Math.max(3, Math.floor(words.length / 2))
          add(
            summary.id,
            chapter.title,
            "Complete the idea: " + words.slice(0, cut).join(" ") + " …",
            point
          )
        }
      } else {
        add(
          summary.id,
          chapter.title,
          "What are the main takeaways from this chapter?",
          summary.body
        )
      }
    }
  }
  deckCache.set(chapter, cards)
  return cards
}

type ChapterState = {
  sectionsRead?: Record<string, boolean>
  problemSetResults?: Record<string, { at?: number; total?: number }>
}
function progressFor(state: UserState, slug: string) {
  return (state.chapter_progress as Record<string, ChapterState> | undefined)?.[
    slug
  ]
}
export function dueCards(
  chapter: ParsedChapter,
  state: UserState,
  now: number
) {
  const progress = progressFor(state, chapter.slug)
  const read = isChapterRead(chapter.sections, progress?.sectionsRead)
  return cardsFor(chapter).flatMap((card) => {
    const rating = readRating(state[recallKey(chapter.slug, card.id)])
    const due =
      rating?.due ??
      (read || progress?.sectionsRead?.[card.sectionId] ? 0 : null)
    return [
      {
        ...card,
        recalledAt: rating?.recalledAt,
        due,
        ready: due !== null && due <= now,
      },
    ]
  })
}
export function deckPlan(state: UserState, now: number, tz?: string) {
  const today = localDayIso(new Date(now), tz)
  let recalled = 0
  const decks: Deck[] = []
  let retention: { slug: string; title: string } | null = null
  for (const ch of getAllChapters()) {
    const cards = dueCards(ch, state, now)
    recalled += cards.filter(
      (c) =>
        typeof c.recalledAt === "number" &&
        c.recalledAt > now - 2 * 86400000 &&
        c.recalledAt <= now &&
        localDayIso(new Date(c.recalledAt), tz) === today
    ).length
    const times = cards.flatMap((c) => (c.due === null ? [] : [c.due]))
    decks.push({
      slug: ch.slug,
      section: ch.section,
      title: ch.title,
      count: cards.length,
      due: cards.filter((c) => c.ready).length,
      started: times.length > 0,
      next: times.length ? Math.min(...times) : null,
    })
    if (!retention && ch.problemSets.length) {
      const records = recordsFor(state, ch.slug)
      const latest = Object.values(
        progressFor(state, ch.slug)?.problemSetResults ?? {}
      ).flatMap((v) =>
        v?.total && typeof v.at === "number" && v.at > 0 ? [v.at] : []
      )
      const due = retentionDue(
        records,
        latest.length ? Math.min(...latest) : null
      )
      if (
        due &&
        due <= now &&
        !records.later?.done &&
        exerciseIds(ch, records).follow.length > 0
      )
        retention = { slug: ch.slug, title: ch.title }
    }
  }
  const count = Math.min(
    decks.reduce((n, d) => n + d.due, 0),
    Math.max(0, 6 - recalled)
  )
  return { decks, retention, count, recalled }
}
export function recordsFor(state: UserState, slug: string) {
  const records: Records = {}
  for (const kind of reviewKinds) {
    const record = parseRecord(state[reviewKey(slug, kind)])
    if (record) records[kind] = record
  }
  return records
}

export function chapterPool(ch: ParsedChapter) {
  const used = new Set([
    ...ch.sections.flatMap((s) => [
      ...s.pretestQuestionIds,
      ...s.checkQuestionIds,
    ]),
    ...ch.problemSets.flatMap((s) => [
      ...s.questionIds,
      ...(s.previousQuestionIds ?? []),
    ]),
  ])
  const pool =
    getPracticeChapterGroups()
      .find((g) => g.chapterSlug === ch.slug)
      ?.tests.flatMap((t) => t.questionIds) ?? []
  return [...new Set(pool)].filter(
    (id) => !used.has(id) && builderEligibility(id) !== "hold"
  )
}

// Prefer a separate delayed check. Never cannibalise a pinned set or a
// previous version of it just to meet a checkpoint question count.
export function exerciseIds(ch: ParsedChapter, records: Records) {
  const pool = chapterPool(ch)
  const saved = (kind: ReviewKind) =>
    records[kind]?.ids.filter((id) => pool.includes(id)) ?? []
  const full = saved("full"),
    later = saved("later")
  const available = pool.filter((id) => !later.includes(id))
  const checkpoint = full.length
    ? full
    : available.length >= 9
      ? available.slice(0, 8)
      : []
  const follow = later.length
    ? later
    : pool.filter((id) => !checkpoint.includes(id)).slice(0, 3)
  return { checkpoint, follow }
}
