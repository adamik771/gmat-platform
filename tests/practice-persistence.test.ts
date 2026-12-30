import { beforeEach, describe, expect, it, vi } from "vitest"
import { MAX_PRACTICE_QUESTIONS } from "@/lib/practice-save"
import { POST as finish } from "@/app/api/practice-sessions/route"
import { POST as resume } from "@/app/api/practice-resume/route"

const mocks = vi.hoisted(() => ({
  client: vi.fn(), patch: vi.fn(), gate: vi.fn(),
}))
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServer: mocks.client }))
vi.mock("@/lib/entitlements", () => ({ blockIfNoAccess: mocks.gate }))
vi.mock("@/lib/server-data-observability", () => ({ reportDataFailure: vi.fn() }))
vi.mock("@/lib/user-state", () => ({
  patchUserState: mocks.patch,
  getUserStateForWrite: vi.fn(async () => ({ state: {}, errored: false })),
}))

const user = { id: "student" }
const from = vi.fn()
const insert = vi.fn()
const attemptInsert = vi.fn()
const duplicate = vi.fn()
const count = vi.fn()

beforeEach(() => {
  vi.resetAllMocks()
  mocks.client.mockResolvedValue({ auth: { getUser: async () => ({ data: { user } }) }, from })
  mocks.patch.mockResolvedValue({ error: null })
  duplicate.mockResolvedValue({ data: null, error: null })
  const sessions = {
    eq: () => sessions, gte: () => sessions, limit: () => sessions,
    select: () => sessions, maybeSingle: duplicate, insert,
    single: async () => ({ data: { id: "saved" }, error: null }),
  }
  insert.mockReturnValue(sessions)
  attemptInsert.mockResolvedValue({ error: null })
  const attempts = { insert: attemptInsert, select: () => ({ eq: count }) }
  from.mockImplementation(name => name === "practice_sessions" ? sessions : attempts)
})

function post(body: object) {
  return new Request("http://localhost/", { method: "POST", body: JSON.stringify(body) })
}

function session(size: number) {
  return {
    slug: "critical-reasoning", topic: "Critical Reasoning", section: "Verbal",
    totalQuestions: size, correctCount: 1, accuracy: Math.round(100 / size), totalTimeMs: 8000 * size,
    attempts: Array.from({ length: size }, (_, i) => ({
      questionId: `critical-reasoning-q${i + 1}`, section: "Verbal", topic: "Critical Reasoning",
      difficulty: "Intermediate", questionType: "Critical Reasoning", subtopic: "Assumption",
      selectedAnswer: 2, isCorrect: i === 0, timeSpentMs: 8000,
    })),
  }
}

describe("full-length topic drill persistence", () => {
  it.each([100, 101, 114, 125, 127, 185, 254, MAX_PRACTICE_QUESTIONS])(
    "checkpoints and saves all %i answers with no truncation",
    async size => {
      const body = session(size)
      const snapshot = {
        version: 1, slug: body.slug, userId: user.id, mode: "study", isReplay: false,
        currentIdx: size - 1, currentElapsedMs: 8000, updatedAt: Date.now(),
        questionIds: body.attempts.map(a => a.questionId),
        states: body.attempts.map(a => ({
          selected: a.selectedAnswer, submitted: true, elapsedMs: a.timeSpentMs,
          firstInteractionMs: 1234, confidence: "high", hintsRevealed: 0,
        })),
      }
      expect((await resume(post(snapshot))).status).toBe(200)
      expect(mocks.patch).toHaveBeenCalledWith(expect.anything(), user, { active_practice: snapshot })
      expect(await (await finish(post(body))).json()).toEqual({ sessionId: "saved" })
      expect(insert).toHaveBeenCalledWith(expect.objectContaining({ total_questions: size, correct_count: 1 }))
      const rows = attemptInsert.mock.calls[0][0] as { question_id: string }[]
      expect(rows.map(r => r.question_id)).toEqual(snapshot.questionIds)
    },
  )

  it("rejects over-limit totals and arrays independently without any writes", async () => {
    const tooMany = session(MAX_PRACTICE_QUESTIONS + 1)
    expect((await finish(post({ ...tooMany, attempts: [] }))).status).toBe(400)
    expect((await finish(post({ ...tooMany, totalQuestions: 1 }))).status).toBe(400)
    expect(from).not.toHaveBeenCalled()
  })

  it.each([null, 1, 101])("only confirms an existing save with all its attempts (count %s)", async n => {
    duplicate.mockResolvedValue({ data: { id: "prior" }, error: null })
    count.mockResolvedValue({ count: n, error: n === null ? { message: "timeout" } : null })
    const response = await finish(post(session(101)))
    expect(response.status).toBe(n === 101 ? 200 : 503)
    if (response.ok) expect(await response.json()).toEqual({ sessionId: "prior" })
    expect(insert).not.toHaveBeenCalled()
    expect(attemptInsert).not.toHaveBeenCalled()
  })
})
