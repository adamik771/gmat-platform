import { beforeEach, describe, expect, it, vi } from "vitest"
import { POST } from "@/app/api/study-signals/route"

vi.mock("server-only", () => ({}))
const mock = vi.hoisted(() => ({
  getUser: vi.fn(), access: vi.fn(), read: vi.fn(), patch: vi.fn(),
}))
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServer: async () => ({ auth: { getUser: mock.getUser } }),
}))
vi.mock("@/lib/entitlements", () => ({ blockIfNoAccess: mock.access }))
vi.mock("@/lib/user-state", () => ({ getUserStateForWrite: mock.read, patchUserState: mock.patch }))

const slug = "quant-06-fractions-decimals"
const data = { total: 7, correct: 5, solve: 14, review: 10, difficulty: "Hard", issue: "Timing" }
const student = { id: "student" }
const request = (extra = {}, site = "same-origin") => POST(new Request("https://example.test/api/study-signals", {
  method: "POST", headers: { "content-type": "application/json", "sec-fetch-site": site },
  body: JSON.stringify({ owner: student.id, slug, kind: "official", data, ...extra }),
}))
beforeEach(() => {
  vi.resetAllMocks()
  mock.getUser.mockResolvedValue({ data: { user: student }, error: null })
  mock.access.mockResolvedValue(null)
  mock.read.mockResolvedValue({ state: { chapter_progress: { existing: true }, weekly_planner: { slots: [80] } }, errored: false })
  mock.patch.mockResolvedValue({ error: null })
})

describe("isolated study signal writes", () => {
  it("writes only the matching official key, never progress, exam scores or arbitrary fields", async () => {
    const response = await request({ data: { ...data, chapter_progress: {} }, official_exam_scores: [], weekly_planner: {} })
    expect(response.status).toBe(200)
    const { at } = await response.json()
    expect(mock.patch).toHaveBeenCalledWith(expect.anything(), student, {
      ["official-work:" + slug]: { ...data, at },
    }, { preserveLegacy: true })
  })

  it("isolates pace by an actual section and discards extra fields", async () => {
    const time = { reading: 85, exercise: 145, explanation: 80, example: 45, solved: 1 }
    const body = { kind: "pace", id: "fractions-fluency", data: { ...time, notes: "never store" } }
    expect((await request({ ...body, id: "missing" })).status).toBe(400)
    expect((await request(body)).status).toBe(200)
    expect(mock.patch).toHaveBeenCalledTimes(1)
    expect(mock.patch.mock.calls[0][2]).toEqual({ ["pace:" + slug + ":fractions-fluency"]: time })
  })

  it("refuses expired access, other users, cross-site requests, invalid chapters and unknown signal kinds", async () => {
    expect((await request({}, "cross-site")).status).toBe(400)
    for (const extra of [{ owner: "different" }, { slug: "missing" }, { kind: "weekly_planner" },
      { data: { ...data, correct: 9 } }]) {
      expect((await request(extra)).status).toBe(400)
    }
    mock.getUser.mockResolvedValueOnce({ data: { user: null } })
    expect((await request()).status).toBe(401)
    mock.access.mockResolvedValueOnce(new Response(null, { status: 403 }))
    expect((await request()).status).toBe(403)
    expect(mock.patch).not.toHaveBeenCalled()
  })

  it("never writes after failed reads or confirms a failed patch", async () => {
    mock.read.mockResolvedValueOnce({ errored: true })
    expect((await request()).status).toBe(503)
    expect(mock.patch).not.toHaveBeenCalled()
    mock.patch.mockResolvedValueOnce({ error: "unavailable" })
    expect((await request()).status).toBe(503)
  })
})
