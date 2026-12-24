import { describe, expect, it } from "vitest"
import { getAllQuestions, getQuestionsBySetSlug, getQuestionSets } from "@/lib/content"
import { MAX_PRACTICE_QUESTIONS } from "@/lib/practice-save"
import {
  PRACTICE_RESUME_TTL_MS,
  parsePracticeResumeSnapshot,
  practiceContinuation,
  newestTarget,
  practiceTarget,
  restorePracticeResume,
  type PracticeResumeSnapshot,
} from "@/lib/practice-resume"

const NOW = 2_000_000_000_000
const questions = [
  { id: "q1", options: ["A", "B", "C"], hints: ["hint"] },
  {
    id: "q2",
    options: ["row 1", "row 2", "row 3"],
    twoPartColumns: ["First", "Second"],
  },
]

function snapshot(overrides: Partial<PracticeResumeSnapshot> = {}): PracticeResumeSnapshot {
  return {
    version: 1,
    userId: "user-1",
    slug: "chapter-test",
    questionIds: ["q2", "q1"],
    states: [
      {
        selected: null,
        twoPartSelections: [2, 0],
        submitted: true,
        elapsedMs: 80_000,
        hintsRevealed: 0,
        confidence: "medium",
        firstInteractionMs: 20_000,
      },
      {
        selected: 1,
        submitted: false,
        elapsedMs: 0,
        hintsRevealed: 1,
        confidence: "high",
        firstInteractionMs: 12_000,
      },
    ],
    currentIdx: 1,
    currentElapsedMs: 42_000,
    mode: "study",
    isReplay: false,
    updatedAt: NOW,
    ...overrides,
  }
}

describe("practice resume snapshots", () => {
  it("protects the single active slot and never shares a return link across accounts", () => {
    expect(practiceTarget(snapshot(), "user-1", NOW)).toEqual({href: "/practice/session/chapter-test", updatedAt: snapshot().updatedAt})
    expect(practiceTarget(snapshot(), "another", NOW)).toBeNull()
    expect(practiceTarget(snapshot(), "user-1", NOW + PRACTICE_RESUME_TTL_MS + 1)).toBeNull()
    expect(practiceTarget(snapshot({slug:"review-di-2026-12-21"}), "user-1", NOW)?.href).toBe("/review/di")
  })

  it("protects an unsynced device checkpoint and never replaces a newer server checkpoint", () => {
    const local = JSON.stringify(snapshot({ updatedAt: NOW }))
    const earlier = { href: "/practice/session/algebra", updatedAt: NOW - 5 }
    const later = { href: "/practice/session/rates", updatedAt: NOW + 5 }
    const expected = { href: "/practice/session/chapter-test", updatedAt: NOW }
    expect(newestTarget(null, local, "user-1", NOW)).toEqual(expected)
    expect(newestTarget(earlier, local, "user-1", NOW)).toEqual(expected)
    expect(newestTarget(later, local, "user-1", NOW)).toBe(later)
    expect(newestTarget(null, local, "other-student", NOW)).toBeNull()
    expect(newestTarget(earlier, "bad json", "user-1", NOW)).toBe(earlier)
  })

  it("rebuilds a custom link in order without exposing answers, even for old saves", () => {
    const raw = snapshot({ slug: "custom", questionIds: ["algebra-q12", "algebra-q1"] })
    const legacy = practiceContinuation(raw, raw.userId, NOW)
    expect(legacy).toMatchObject({ title: "Custom test", position: 2, answered: 1, total: 2 })
    expect(legacy?.href).toBe("/practice/session/custom?ids=algebra-q12%2Calgebra-q1")
    const restored = practiceContinuation(JSON.stringify({
      ...raw, customTopic: "Rates & ratios", customSection: "Quant",
    }), raw.userId, NOW)
    expect(restored?.href).toBe(legacy?.href + "&topic=Rates+%26+ratios&section=Quant")
    expect(restored).not.toHaveProperty("states")
    expect(restored).not.toHaveProperty("userId")
  })

  it("never offers a foreign, stale, future, malformed or dynamic review link", () => {
    const raw = snapshot()
    for (const patch of [
      { userId: "other" }, { updatedAt: NOW - PRACTICE_RESUME_TTL_MS - 1 },
      { updatedAt: NOW + 61_000 }, { slug: "../dashboard" }, { slug: "review-quant-2026-12-17" },
      { slug: "custom", questionIds: ["algebra-q1&topic=oops", "algebra-q2"] },
    ]) expect(practiceContinuation({ ...raw, ...patch }, raw.userId, NOW)).toBeNull()
  })

  it("accepts every current question ID in a custom resume link", () => {
    const raw = snapshot({ slug: "custom", states: [snapshot().states[1]], currentIdx: 0 })
    for (const q of getAllQuestions()) {
      const result = practiceContinuation({ ...raw, questionIds: [q.id] }, raw.userId, NOW)
      expect(result?.href, q.id).toBe("/practice/session/custom?ids=" + q.id)
    }
  })

  it("restores every full topic drill from the v1 browser or server snapshot after reshuffling", () => {
    for (const { slug } of getQuestionSets()) {
      const deck = getQuestionsBySetSlug(slug).filter(q => q.options.length > 0)
      const saved = snapshot({
        slug,
        questionIds: deck.map(q => q.id),
        states: deck.map((q, index) => ({
          selected: q.twoPartColumns ? null : 0,
          twoPartSelections: q.twoPartColumns?.map(() => 0),
          submitted: index === 0,
          elapsedMs: index === 0 ? 15_000 : 0,
          hintsRevealed: 0,
          confidence: "medium",
          firstInteractionMs: 3000,
        })),
      })
      expect(deck.length, slug).toBeLessThanOrEqual(MAX_PRACTICE_QUESTIONS)
      const json = JSON.stringify(saved)
      expect(Buffer.byteLength(json), slug).toBeLessThan(150_000)
      for (const raw of [saved, json]) {
        const restored = restorePracticeResume(raw, [...deck].reverse(), {
          userId: saved.userId, slug, now: NOW + 1000,
        })
        expect(restored?.questions.map(q => q.id), slug).toEqual(saved.questionIds)
        expect(restored?.snapshot.states, slug).toEqual(saved.states)
      }
    }
  })

  it("restores order, position, answers, TPA selections, timer, and mode", () => {
    const restored = restorePracticeResume(JSON.stringify(snapshot()), questions, {
      userId: "user-1",
      slug: "chapter-test",
      now: NOW + 1_000,
    })
    expect(restored?.questions.map((q) => q.id)).toEqual(["q2", "q1"])
    expect(restored?.snapshot.currentIdx).toBe(1)
    expect(restored?.snapshot.currentElapsedMs).toBe(42_000)
    expect(restored?.snapshot.mode).toBe("study")
    expect(restored?.snapshot.states[0].twoPartSelections).toEqual([2, 0])
    expect(restored?.snapshot.states[1]).toMatchObject({
      selected: 1,
      hintsRevealed: 1,
      confidence: "high",
    })
  })

  it("rejects another user, another route, stale data, and changed decks", () => {
    expect(
      restorePracticeResume(snapshot(), questions, {
        userId: "user-2",
        slug: "chapter-test",
        now: NOW,
      })
    ).toBeNull()
    expect(
      restorePracticeResume(snapshot(), questions, {
        userId: "user-1",
        slug: "different",
        now: NOW,
      })
    ).toBeNull()
    expect(
      restorePracticeResume(snapshot(), questions, {
        userId: "user-1",
        slug: "chapter-test",
        now: NOW + PRACTICE_RESUME_TTL_MS + 1,
      })
    ).toBeNull()
    expect(
      restorePracticeResume(snapshot(), questions.slice(0, 1), {
        userId: "user-1",
        slug: "chapter-test",
        now: NOW,
      })
    ).toBeNull()
  })

  it("restores only the missed questions in a replay, never a partial original test", () => {
    const expected = { userId: "user-1", slug: "algebra", now: NOW }
    const replay = snapshot({
      slug: expected.slug, isReplay: true, questionIds: ["q2"],
      states: [snapshot().states[0]], currentIdx: 0,
    })
    const result = restorePracticeResume(replay, questions, expected)
    expect(result?.questions).toEqual([questions[1]])
    expect(result?.snapshot.states[0].twoPartSelections).toEqual([2, 0])
    expect(restorePracticeResume({ ...replay, isReplay: false }, questions, expected)).toBeNull()
    expect(restorePracticeResume({ ...replay, questionIds: ["outside"] }, questions, expected)).toBeNull()
    // Different custom sets can share questions. A subset must not hijack a new set.
    expect(restorePracticeResume({ ...replay, slug: "custom" }, questions, { ...expected, slug: "custom" })).toBeNull()
    const custom = { ...replay, slug: "custom", customSourceIds: ["q1", "q2"] }
    const customRoute = { ...expected, slug: "custom" }
    expect(restorePracticeResume(custom, questions, customRoute)?.questions).toEqual([questions[1]])
    expect(restorePracticeResume(custom, [{ ...questions[0], id: "other" }, questions[1]], customRoute)).toBeNull()
    expect(restorePracticeResume(custom, [questions[1]], customRoute)).toBeNull()
  })

  it("rejects answer indexes and hint counts that no longer fit live content", () => {
    const badAnswer = snapshot({
      states: [snapshot().states[0], { ...snapshot().states[1], selected: 9 }],
    })
    expect(
      restorePracticeResume(badAnswer, questions, {
        userId: "user-1",
        slug: "chapter-test",
        now: NOW,
      })
    ).toBeNull()

    const badHints = snapshot({
      states: [snapshot().states[0], { ...snapshot().states[1], hintsRevealed: 2 }],
    })
    expect(
      restorePracticeResume(badHints, questions, {
        userId: "user-1",
        slug: "chapter-test",
        now: NOW,
      })
    ).toBeNull()
  })

  it("bounds payload shape before it can enter user_state", () => {
    expect(parsePracticeResumeSnapshot(snapshot())).not.toBeNull()
    expect(parsePracticeResumeSnapshot({ ...snapshot(), states: [] })).toBeNull()
    const longSet = (length: number) => snapshot({
      questionIds: Array.from({ length }, (_, i) => `q${i}`),
      states: Array(length).fill(snapshot().states[1]),
    })
    expect(parsePracticeResumeSnapshot(longSet(MAX_PRACTICE_QUESTIONS))).not.toBeNull()
    expect(parsePracticeResumeSnapshot(longSet(MAX_PRACTICE_QUESTIONS + 1))).toBeNull()
  })
})
