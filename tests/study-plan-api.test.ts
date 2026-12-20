import { beforeEach, describe, expect, it, vi } from "vitest"
import { defaultPreferences } from "@/lib/planner-preferences"
import { POST } from "@/app/api/study-plan/route"

vi.mock("server-only", () => ({}))
const mock = vi.hoisted(() => ({ create: vi.fn() }))
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServer: mock.create }))
vi.mock("@/lib/tz", () => ({ getUserTz: async () => "UTC" }))

const student = {
  id: "student",
  user_metadata: {
    chapter_progress: { existing: { sectionsRead: { abc: true } } },
    target_score: 695,
  },
}
const protectedState = {
  active_practice: { answers: [1, 3] },
  official_exam_scores: [{ total: 655 }],
  chapter_progress: { a: 1 },
  saved_for_review: ["q1"],
}
const updateUser = vi.fn(async () => ({ error: null }))
const rpc = vi.fn(
  async (): Promise<{ error: null | { message: string } }> => ({ error: null })
)
const maybeSingle = vi.fn()
const data = defaultPreferences(20)
const request = (patch = {}) =>
  new Request("https://example.test/api/study-plan", {
    method: "POST",
    headers: { "Content-type": "application/json" },
    body: JSON.stringify({
      owner: "student",
      today: new Date().toISOString().slice(0, 10),
      revision: null,
      plan: data,
      ...patch,
    }),
  })

beforeEach(() => {
  vi.clearAllMocks()
  maybeSingle.mockResolvedValue({ data: { data: protectedState }, error: null })
  mock.create.mockResolvedValue({
    auth: {
      getUser: async () => ({ data: { user: student }, error: null }),
      updateUser,
    },
    rpc,
    from: (table: string) => {
      expect(table).toBe("user_state")
      return {
        select: () => ({
          eq: (key: string, id: string) => {
            expect([key, id]).toEqual(["user_id", student.id])
            return { maybeSingle }
          },
        }),
      }
    },
  })
})
describe("study plan writes", () => {
  it("sends only planner data in the atomic patch and leaves legacy metadata alone", async () => {
    const res = await POST(
      request({
        plan: { ...data, chapter_progress: {}, active_practice: null },
        official_exam_scores: [],
      })
    )
    expect(res.status).toBe(200)
    const { revision } = await res.json()
    expect(rpc).toHaveBeenCalledExactlyOnceWith("merge_user_state_seeded", {
      p_patch: { weekly_planner: { ...data, revision } },
      p_legacy_seed: {
        chapter_progress: student.user_metadata.chapter_progress,
      },
    })
    expect(updateUser).not.toHaveBeenCalled()
  })
  it("refuses a stale edit, wrong account, invalid payload or failed read without writing", async () => {
    expect((await POST(request({ owner: "somebody-else" }))).status).toBe(409)
    expect((await POST(request({ plan: {} }))).status).toBe(400)
    expect((await POST(request({ revision: "stale" }))).status).toBe(409)
    maybeSingle.mockResolvedValueOnce({
      data: null,
      error: { message: "Unavailable" },
    })
    expect((await POST(request())).status).toBe(503)
    expect(rpc).not.toHaveBeenCalled()
    expect(updateUser).not.toHaveBeenCalled()
  })
  it("does not change a profile after a failed planner write", async () => {
    rpc.mockResolvedValueOnce({ error: { message: "Not saved" } })
    const res = await POST(
      request({ examDate: "2038-01-01", previousDate: null })
    )
    expect(res.status).toBe(503)
    expect(updateUser).not.toHaveBeenCalled()
  })
})
