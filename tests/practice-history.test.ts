import { describe, expect, it, vi } from "vitest"
import type { SupabaseClient } from "@supabase/supabase-js"
import { loadChapterAttempts } from "@/lib/practice-history"

vi.mock("server-only", () => ({}))
vi.mock("@/lib/server-data-observability", () => ({ reportDataFailure: vi.fn() }))

const newest = { slug: "ch-a-t1", id: "newest", correct_count: 8, total_questions: 10 }

function history(...pages: unknown[]) {
  const query = {
    from: vi.fn().mockReturnThis(),
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    like: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(),
    range: vi.fn(async () => pages.shift()),
  }
  return { query, read: () => loadChapterAttempts(query as unknown as SupabaseClient, "student") }
}

describe("practice hub history", () => {
  it("paginates over server limits without replacing the latest score or losing older tests", async () => {
    const { query, read } = history(
      { count: 3, data: [newest, { ...newest, id: "older", correct_count: 0 }] },
      { count: 3, data: [{ ...newest, id: "other", slug: "ch-b-t2" }] },
    )
    const result = await read()
    expect(result.incomplete).toBe(false)
    expect(result.attempts["ch-a-t1"]).toEqual({ sessionId: "newest", lastCorrect: 8, lastTotal: 10, attempts: 2 })
    expect(result.attempts["ch-b-t2"].sessionId).toBe("other")
    expect(query.range.mock.calls).toEqual([[0, 499], [2, 501]])
    expect(query.eq.mock.calls).toEqual([["user_id", "student"], ["user_id", "student"]])
    expect(query.like).toHaveBeenCalledWith("slug", "ch-%")
    expect(query.order.mock.calls.slice(0, 2)).toEqual([["created_at", { ascending: false }], ["id", { ascending: false }]])
  })

  it("distinguishes a genuinely empty result from a failed read", async () => {
    expect(await history({ count: 0, data: [] }).read()).toEqual({ attempts: {}, incomplete: false })
    expect((await history({ error: Error("timeout") }).read()).incomplete).toBe(true)
    expect((await history({ data: [], count: null }).read()).incomplete).toBe(true)
  })

  it("leaves verified reviews accessible when the next page fails", async () => {
    const result = await history({ count: 2, data: [newest] }, { error: Error("offline") }).read()
    expect(result.incomplete).toBe(true)
    expect(result.attempts[newest.slug].sessionId).toBe(newest.id)
  })
})
