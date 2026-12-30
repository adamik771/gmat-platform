import { describe, expect, it } from "vitest"
import { defaultPreferences, parsePreferences } from "@/lib/planner-preferences"
import { fitSession, needsResume, sessionMatches, sessionStatus, studyDay } from "@/lib/study-day"
import { buildSchedule, checkIn, type PlannerInput } from "@/lib/weekly-planner"

const input: PlannerInput = {
  todayIso: "2026-12-21", examDate: "2027-03-20", target: 695, baseline: 625,
  official: [{ date: "2026-12-08", examNumber: 1, total: 625 }],
  chapters: [
    { key: "chapter-algebra", title: "Equations", href: "/chapters/algebra", section: "Quant", read: true },
    { key: "chapter-rates", title: "Rates", href: "/chapters/rates", section: "Quant", studyMinutes: 65 },
  ],
  mockCount: 0, reviews: 3, practice: [], weak: [], drills: [],
  recall: { count: 5, recalled: 1, retention: { slug: "algebra", title: "Equations" } },
}
const prefs = { ...defaultPreferences(12), slots: Array(7).fill(120), reserve: false }
function day(model = input, plan = prefs) {
  return studyDay("student", plan, "v1", buildSchedule(model, plan))
}

describe("the shared daily study session", () => {
  it("fits short sessions without splitting a check, overwriting plans or marking a full lesson done", () => {
    const today = day()
    const original = structuredClone(today)
    expect(fitSession(today, 15).entries.map(e => e.task.key)).toEqual(["retention-algebra"])
    for (const n of [5, 13, 15, 30, 45, 60, 72, 180]) {
      const session = fitSession(today, n)
      expect(sessionStatus(session.entries).minutes).toBeLessThanOrEqual(n)
      expect(session.entries.every(e => !e.done)).toBe(true)
    }
    expect(fitSession(today, 30).partial).toBe(today.entries[2].task.id)
    expect(fitSession(today, 0).entries).toEqual([])
    expect(fitSession(today, NaN).entries).toEqual([])
    expect(today).toEqual(original)
  })

  it("will not truncate a mock or skip it to get to practice", () => {
    const today = day()
    today.entries[0].task = { ...today.entries[0].task, key: "mock", mock: true, minutes: 135 }
    expect(fitSession(today, 60).entries).toEqual([])
    expect(fitSession(today, 180).entries).toHaveLength(1)
  })

  it("counts recall, delayed checks and review within the available time", () => {
    const today = day()
    expect(today.entries.slice(0,3).map(e => e.task.key)).toEqual(["cards", "retention-algebra", "review"])
    expect(today.entries[1].task.href).toBe("/chapters/algebra#retention-check")
    expect(sessionStatus(today.entries).minutes).toBeLessThanOrEqual(120)
    expect(day(input,{ ...prefs, slots: Array(7).fill(15) }).entries.some(e=>e.task.key === "cards")).toBe(false)
  })

  it("retains completed work without treating planner check-ins as graded activity", () => {
    const today = day()
    const checked = checkIn(prefs, today.entries.slice(0,2), today.date, "done")
    expect(parsePreferences(checked)).toEqual(checked)
    expect(prefs.records).toEqual([])
    const rebuilt = day(input, checked)
    const status = sessionStatus(rebuilt.entries)
    expect(status.completed).toBe(2)
    expect(status.minutes).toBeLessThanOrEqual(100)
    expect(status.remaining[0].task.key).toBe("review")
    expect(checked.records.every(r => r.status === "done")).toBe(true)
    expect(rebuilt.entries.every(e => !e.confirmed)).toBe(true)
    expect(checked).not.toHaveProperty("chapter_progress")
    expect(sessionStatus(today.entries.map(e=>({...e,done:true}))).finished).toBe(true)
  })

  it("doesn't reassign a finished flashcard round or count unrelated practice as a finished day", () => {
    const today = day({ ...input, recall:{count:0,recalled:6,retention:null},
      practice:[{day:input.todayIso,slug:"custom",count:50}] })
    expect(today.entries.find(e => e.task.key === "cards")?.done).toBe(true)
    expect(sessionStatus(today.entries).finished).toBe(false)
  })

  it("continues a partly read lesson without replacing its practice anchor", () => {
    const example = {...input, reviews:0, recall:undefined,
      chapters:[{...input.chapters[1],resumeSection:"speed"}]}
    const entries = day(example).entries
    expect(entries[0].task.href).toBe("/chapters/rates#speed")
    expect(entries.find(e=>e.task.topicPractice)?.task.href).toBe("/chapters/rates#chapter-problem-sets")
  })

  it("protects the debrief after a recent official exam", () => {
    const today = day({...input,official:[{date:"2026-12-18",examNumber:1,total:625}]})
    expect(today.entries[0].task.key).toBe("debrief")
    expect(sessionStatus(today.entries).minutes).toBeLessThanOrEqual(120)
  })

  it("respects rest, exam and full mock days", () => {
    expect(day(input,{...prefs,off:[input.todayIso]}).entries).toHaveLength(0)
    expect(day({...input,examDate:input.todayIso}).entries).toHaveLength(0)
    expect(sessionStatus([]).finished).toBe(false)
    const baseline = day({...input,official:[],baseline:null},{...prefs,slots:Array(7).fill(180)})
    expect(baseline.entries).toHaveLength(1)
    expect(baseline.entries[0].task.mock).toBe(true)
  })

  it("doesn't send a student with an unfinished set into another drill", () => {
    const task = {...day().entries[0].task,href:"/practice/session/algebra"}
    expect(needsResume(task, "/practice/session/rates")).toBe(true)
    expect(needsResume(task, task.href)).toBe(false)
    expect(needsResume({...task, href:"/review"}, "/review/quant")).toBe(true)
    expect(needsResume({...task, href:"/test-builder"}, "/practice/session/custom?ids=a")).toBe(true)
    expect(needsResume(task, null)).toBe(false)
    expect(needsResume({...task, href:"/chapters/rates"}, "/practice/session/rates")).toBe(false)
  })

  it("only shows practice controls on the correct results, never during a test", () => {
    const task = {...day().entries[0].task,href:"/practice/session/algebra"}
    expect(sessionMatches(task,task.href,false)).toBe(false)
    expect(sessionMatches(task,task.href,true)).toBe(true)
    expect(sessionMatches(task,"/practice/session/rates",true)).toBe(false)
    expect(sessionMatches({...task,href:"/review"},"/review/quant",false)).toBe(false)
    expect(sessionMatches({...task,href:"/review"},"/review/all",true)).toBe(true)
    expect(sessionMatches({...task,href:"/mock"},"/mock/quant",false)).toBe(false)
  })
})
