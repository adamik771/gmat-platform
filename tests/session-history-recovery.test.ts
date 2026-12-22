import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  client: vi.fn(),
  eq: vi.fn(),
  notFound: vi.fn(() => { throw new Error("NOT_FOUND") }),
}))
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServer: mocks.client }))
vi.mock("next/navigation", () => ({ notFound: mocks.notFound, useRouter: () => ({ refresh: vi.fn() }) }))
vi.mock("@/lib/user-state", () => ({ getUserState: vi.fn().mockResolvedValue({}) }))
vi.mock("@/lib/content", () => ({ getQuestionsForHistory: () => [] }))

import SessionHistoryPage from "@/app/(app)/practice/history/[id]/page"

const params = Promise.resolve({ id: "123e4567-e89b-42d3-a456-426614174000" })
const session = { id: "session", topic: "Algebra", section: "Quant", accuracy: 50, correct_count: 1, total_questions: 2, total_time_ms: 60000, created_at: "2026-11-01T12:00:00Z" }

function query(result: unknown) {
  return {
    select: () => query(result),
    eq: (...args: unknown[]) => { mocks.eq(...args); return query(result) },
    maybeSingle: async () => result,
    order: async () => result,
  }
}

function seed(sessionResult: unknown, attemptResult: unknown) {
  mocks.client.mockResolvedValue({
    auth: { getUser: async () => ({ data: { user: { id: "user" } } }) },
    from: (table: string) => query(table === "practice_sessions" ? sessionResult : attemptResult),
  })
}

beforeEach(() => vi.clearAllMocks())

describe("saved session read recovery", () => {
  it("throws a retryable page error instead of a 404 when the session query fails", async () => {
    seed({ data: null, error: { message: "private database detail" } }, { data: [], error: null })
    await expect(SessionHistoryPage({ params })).rejects.toThrow("session detail read failed")
    expect(mocks.notFound).not.toHaveBeenCalled()
  })

  it("does not claim question detail was never recorded when the attempt read fails", async () => {
    seed({ data: session, error: null }, { data: null, error: { message: "timeout" } })
    await expect(SessionHistoryPage({ params })).rejects.toThrow("session detail read failed")
    expect(mocks.notFound).not.toHaveBeenCalled()
  })

  it("keeps missing or other-user sessions private with a 404", async () => {
    seed({ data: null, error: null }, { data: [], error: null })
    await expect(SessionHistoryPage({ params })).rejects.toThrow("NOT_FOUND")
    expect(mocks.eq.mock.calls.filter(([column]) => column === "user_id")).toEqual([
      ["user_id", "user"], ["user_id", "user"],
    ])
  })

  it("still displays a genuinely empty legacy record", async () => {
    seed({ data: session, error: null }, { data: [], error: null })
    const page = renderToStaticMarkup(await SessionHistoryPage({ params }))
    expect(page).toContain("No per-question detail was recorded")
    expect(page).toContain("50%")
  })
})
