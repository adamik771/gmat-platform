import { describe, expect, it, vi, beforeEach, afterEach } from "vitest"
import { GET, POST } from "@/app/api/study-plan/route"
import { defaultPreferences } from "@/lib/planner-preferences"

const mock = vi.hoisted(() => ({
  read: vi.fn(), save: vi.fn(), auth: vi.fn()
}))
vi.mock("@/lib/tz", () => ({ getUserTz: async () => "Europe/Oslo" }))
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServer: () => ({ auth: { getUser: mock.auth } }),
}))
vi.mock("@/lib/user-state", () => ({
  getUserStateForWrite: mock.read, patchUserState: mock.save,
}))

const user = { id: "sample", user_metadata: { onboarding: { weeklyHours: 15 } } }
const plan = {
  ...defaultPreferences(20), revision: "original", off: ["2026-12-24"], reserve: true,
  records: [{ id: "2026-12-21:0", day: "2026-12-21", key: "chapter-algebra", minutes: 45, status: "done" }],
}
const request = (parameters: Record<string, unknown> = {}) => POST(new Request("http://localhost/api/study-plan", {
  method: "POST", headers: { "Content-Type":"application/json" },
  body: JSON.stringify({ owner: user.id, today: "2026-12-22", revision: plan.revision,
    weekSlots: [0, 45, 0, 120, 90, 0, 60], ...parameters })
}))

describe("weekly availability endpoint", () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-12-21T23:30:00Z"))
    mock.auth.mockResolvedValue({ data: { user } })
    mock.read.mockResolvedValue({ state: { weekly_planner: plan, chapter_progress: { existing: true } }, errored: false })
    mock.save.mockResolvedValue({ error: null })
  })
  afterEach(() => { vi.useRealTimers(); vi.clearAllMocks() })

  it("returns only availability and version data using the student's local day", async () => {
    const response = await GET()
    expect(response.headers.get("Cache-Control")).toContain("no-store")
    const body = await response.json()
    expect(body).toMatchObject({ today:"2026-12-22", monday:"2026-12-21", confirmed:false, slots:plan.slots })
    expect(body.locked.slice(0,4)).toEqual(["Past", null, null, "Day off"])
    expect(body.records).toBeUndefined()
    expect(body.chapter_progress).toBeUndefined()
    expect(mock.save).not.toHaveBeenCalled()
  })

  it("changes just the current week, keeping completed work, days off and recurring slots", async () => {
    expect((await request()).status).toBe(200)
    const [, , patch, options] = mock.save.mock.calls[0]
    expect(Object.keys(patch)).toEqual(["weekly_planner"])
    expect(options).toEqual({preserveLegacy:true})
    expect(patch.weekly_planner).toEqual({ ...plan, revision: expect.any(String),
      week: {monday: "2026-12-21", slots: [plan.slots[0],45,0,plan.slots[3],90,0,60]} })
    const saved=patch.weekly_planner
    mock.read.mockResolvedValue({state:{weekly_planner:saved},errored:false})
    expect((await (await GET()).json()).confirmed).toBe(true)
    expect((await request({weekSlots:undefined, revision:saved.revision, plan: {...plan, reserve:false}})).status).toBe(200)
    expect(mock.save.mock.calls[1][2].weekly_planner.week).toEqual(saved.week)
    vi.setSystemTime(new Date("2026-12-27T23:01:00Z"))
    expect(await (await GET()).json()).toMatchObject({confirmed:false, slots:plan.slots})
  })

  it("uses onboarding hours until the first save", async () => {
    mock.read.mockResolvedValue({state:{},errored:false})
    expect((await (await GET()).json()).slots).toEqual(defaultPreferences(15).slots)
    expect(mock.save).not.toHaveBeenCalled()
    expect((await request({revision:null})).status).toBe(200)
  })

  it("refuses stale, cross-account, malformed and ambiguous writes", async () => {
    for (const data of [{owner:"other"}, {revision:null}, {today:"2026-12-21"}])
      expect((await request(data)).status).toBe(409)
    for (const data of [{weekSlots:[0]}, {examDate:null}, {plan}])
      expect((await request(data)).status).toBe(400)
    mock.read.mockResolvedValue({state:{},errored:true})
    expect((await request()).status).toBe(503)
    expect(mock.save).not.toHaveBeenCalled()
  })

  it("does not report success on failed saves or expired sessions", async () => {
    mock.save.mockResolvedValue({error: "failed"})
    expect((await request()).status).toBe(503)
    mock.auth.mockResolvedValue({data:{user:null}})
    expect((await GET()).status).toBe(401)
    expect((await request()).status).toBe(401)
    expect(mock.save).toHaveBeenCalledTimes(1)
  })
})
