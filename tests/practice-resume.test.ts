import { describe, expect, it } from "vitest"
import { getAllQuestions, getQuestionsBySetSlug } from "@/lib/content"
import { MAX_PRACTICE_QUESTIONS } from "@/lib/practice-save"
import {
  PRACTICE_RESUME_TTL_MS,
  parsePracticeResumeSnapshot,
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
  it("restores every full topic drill from the v1 browser or server snapshot after reshuffling", () => {
    for (const slug of new Set(getAllQuestions().map(q => q.setSlug))) {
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
