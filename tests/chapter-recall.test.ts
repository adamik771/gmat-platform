import { describe, expect, it } from "vitest"
import { flashcardContext } from "@/content/flashcard-context"
import { getAllChapters, getAllQuestions } from "@/lib/content"
import {
  cardsFor,
  deckPlan,
  dueCards,
  exerciseIds,
  recordsFor,
} from "@/lib/chapter-recall"
import {
  nextRating,
  parseRecord,
  recallKey,
  reviewKey,
  retentionDue,
  sameDeck,
} from "@/lib/study-review"

const chapters = getAllChapters()
const now = Date.UTC(2026, 11, 21)
const day = 86400000
const ch = chapters.find((c) => c.slug === "quant-19-percents")!
const card = cardsFor(ch)[0]

describe("chapter flashcards", () => {
  it("serves a standalone deck for every chapter without leaking reveal markers", () => {
    const seen = new Set()
    for (const c of chapters) {
      const deck = cardsFor(c)
      expect(deck.length, c.slug).toBeGreaterThan(0)
      for (const q of deck) {
        expect(q.front.trim()).toBeTruthy()
        expect(q.back.trim()).toBeTruthy()
        expect(q.front + q.back).not.toContain("⦙REVEAL⦙")
        expect(c.sections.some((s) => s.id === q.sectionId)).toBe(true)
        expect(seen.has(recallKey(c.slug, q.id))).toBe(false)
        seen.add(recallKey(c.slug, q.id))
      }
    }
    console.log(chapters.length, "decks,", seen.size, "cards")
  })
  it("keeps standalone prompts attached to the reviewed chapter checks", () => {
    const rendered = new Map(
      chapters.flatMap((chapter) =>
        cardsFor(chapter).map((c) => [recallKey(chapter.slug, c.id), c] as const)
      )
    )
    for (const [key, copy] of Object.entries(flashcardContext)) {
      // A chapter rewrite changes its digest. Flag orphaned copy for review.
      expect(rendered.get(key), key).toMatchObject(copy)
    }
    for (const [key, c] of rendered) {
      expect(c.front, key).not.toMatch(
        /\b(?:the same two conditions|in the Maria problem|the loop, in order|what are the main takeaways from this chapter)\b|\(Answer:/i
      )
    }
  })
  it("shows the study routine without resetting an existing welcome card rating", () => {
    const welcome = chapters.find((c) => c.slug === "gmat-welcome")!
    const id = "de04d8696fb1fd79"
    const rating = nextRating(null, true, now)
    const state = { [recallKey(welcome.slug, id)]: rating }
    const saved = dueCards(welcome, state, now).find((c) => c.id === id)!
    expect(saved.front).toMatch(/six steps.*new chapter/i)
    expect(saved.back.match(/^\d\. /gm)).toHaveLength(6)
    expect(saved).toMatchObject({
      sectionId: "how-the-platform-works",
      recalledAt: now,
      due: rating.due,
      ready: false,
    })
    expect(dueCards(welcome, state, rating.due).find((c) => c.id === id)?.ready).toBe(true)
  })
  it("includes both statements and the question on the ticket-sales card", () => {
    const ds = chapters.find((c) => c.slug === "data-sufficiency")!
    const ticket = cardsFor(ds).find((c) => c.id === "f89a27ee80dee245")!
    expect(ticket.front).toMatch(/more than half.*\$30/)
    expect(ticket.front).toContain("(1) Sales totaled $1,110")
    expect(ticket.front).toMatch(/\(2\).*\$23.*\$25/)
    expect(ticket.back).toContain("**E.")
  })
  it("does not assign unread content; due cards are scoped to the completed section", () => {
    expect(deckPlan({}, now).decks.every((d) => !d.due)).toBe(true)
    const state = {
      chapter_progress: {
        [ch.slug]: { sectionsRead: { [card.sectionId]: true } },
      },
    }
    const due = dueCards(ch, state, now).filter((c) => c.ready)
    expect(due.length).toBeGreaterThan(0)
    expect(due.every((c) => c.sectionId === card.sectionId)).toBe(true)
  })
  it("caps the optional daily task without hiding the remaining chapter decks", () => {
    const sectionsRead = Object.fromEntries(
      ch.sections.map((s) => [s.id, true])
    )
    const state = { chapter_progress: { [ch.slug]: { sectionsRead } } }
    const reviewed = Object.fromEntries(
      cardsFor(ch)
        .slice(0, 6)
        .map((c) => [recallKey(ch.slug, c.id), nextRating(null, true, now)])
    )
    expect(deckPlan(state, now).count).toBe(6)
    const after = { ...state, ...reviewed }
    expect(deckPlan(after, now + 1000).count).toBe(0)
    expect(
      deckPlan(after, now + 1000).decks.find((d) => d.slug === ch.slug)?.due
    ).toBeGreaterThan(0)
    expect(deckPlan(after, now + day).count).toBe(6)
  })
  it("spaces recalled cards, keeps misses due and doesn't double-advance early practice", () => {
    const first = nextRating(null, true, now)
    expect(first.due).toBe(now + day)
    expect(nextRating(first, true, now + 1)).toEqual(first)
    const second = nextRating(first, true, first.due)
    expect(second.due).toBe(now + 4 * day)
    const state = { [recallKey(ch.slug, card.id)]: second }
    expect(dueCards(ch, state, now).some((c) => c.ready)).toBe(false)
    expect(dueCards(ch, state, second.due).filter((c) => c.ready)).toHaveLength(
      1
    )
    expect(nextRating(second, false, now)).toEqual({ box: 0, due: now })
  })
})

describe("end of chapter", () => {
  it("keeps extra exercises separate from all original pins and old versions", () => {
    const bank = new Map(getAllQuestions().map((q) => [q.id, q]))
    let sets = 0,
      full = 0,
      later = 0
    for (const c of chapters) {
      const { checkpoint, follow } = exerciseIds(c, {})
      if (checkpoint.length) full++
      if (follow.length) later++
      const ids = [...checkpoint, ...follow]
      const used = new Set([
        ...c.problemSets.flatMap((s) => [
          ...s.questionIds,
          ...(s.previousQuestionIds ?? []),
        ]),
        ...c.sections.flatMap((s) => [
          ...s.checkQuestionIds,
          ...s.pretestQuestionIds,
        ]),
      ])
      expect([0, 8]).toContain(checkpoint.length)
      expect(new Set(ids).size).toBe(ids.length)
      for (const id of ids) {
        expect(used.has(id)).toBe(false)
        expect(bank.get(id)?.section, id).toBe(c.section)
        expect(bank.get(id)?.challengeFor).toBeFalsy()
      }
      for (const set of c.problemSets) {
        sets++
        const ids = set.questionIds
        const record = {
          ids,
          answers: ids.map(() => false),
          flags: [],
          done: true,
          at: now,
        }
        expect(parseRecord(record), c.slug).toEqual(record)
      }
    }
    expect(sets).toBeGreaterThanOrEqual(124)
    console.log({ sets, full, later })
  })
  it("does not require accuracy to schedule a delayed check or mutate any previous study data", () => {
    const initial = {
      chapter_progress: {
        [ch.slug]: {
          problemSetRuns: { hard: { idx: 1 } },
          notes: { a: "saved" },
        },
      },
      weekly_planner: { revision: "1" },
    }
    const previous = structuredClone(initial)
    const ids = exerciseIds(ch, {}).checkpoint
    const done = {
      ids,
      answers: ids.map(() => false),
      flags: [0],
      done: true,
      at: now,
    }
    const state = { ...initial, [reviewKey(ch.slug, "full")]: done }
    const records = recordsFor(state, ch.slug)
    expect(retentionDue(records, null)).toBe(now + 3 * day)
    expect(deckPlan(state, now).retention).toBeNull()
    expect(deckPlan(state, now + 3 * day).retention?.slug).toBe(ch.slug)
    expect(initial).toEqual(previous)
    expect(
      sameDeck(
        ids.map((id) => ({ id })),
        records.full
      )
    ).toEqual(done)
    expect(
      sameDeck(
        ids.toReversed().map((id) => ({ id })),
        records.full
      )
    ).toBeUndefined()
    expect(parseRecord({ ...done, flags: [ids.length] })).toBeNull()
    expect(parseRecord({ ...done, done: false })).toBeNull()
  })
})
