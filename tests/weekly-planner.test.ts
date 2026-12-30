import { describe, expect, it } from "vitest"
import { chapterStudyMinutes, getAllChapters } from "@/lib/content"
import { guidedPathFor } from "@/lib/guided-path"
import {
  availability,
  buildSchedule,
  planThisWeek,
  calendar,
  checkIn,
  type PlannerInput,
} from "@/lib/weekly-planner"
import {
  defaultPreferences,
  parsePreferences,
  resizeWeek,
  validDay,
} from "@/lib/planner-preferences"

const input: PlannerInput = {
  todayIso: "2026-12-16",
  examDate: "2027-01-25",
  target: 695,
  baseline: 625,
  official: [{ date: "2026-11-22", examNumber: 1, total: 625 }],
  mockCount: 0,
  reviews: 0,
  practice: [],
  weak: [
    {
      topic: "Algebra",
      accuracy: 0.5,
      attempts: 20,
      section: "Quant",
      chapterSlug: "linear",
      setSlug: "algebra",
    },
  ],
  chapters: [
    {
      key: "chapter-linear",
      title: "Equations",
      href: "/chapters/linear",
      section: "Quant",
      pretest: "passed",
    },
  ],
  drills: [
    {
      key: "drill-algebra",
      title: "Algebra",
      href: "/practice/session/algebra",
      section: "Quant",
    },
    {
      key: "drill-data-sufficiency",
      title: "Data Sufficiency",
      href: "/practice/session/data-sufficiency",
      section: "DI",
    },
    {
      key: "drill-critical-reasoning",
      title: "Critical Reasoning",
      href: "/practice/session/critical-reasoning",
      section: "Verbal",
    },
  ],
}
const base = defaultPreferences(20)
const week = buildSchedule(input, base)
const today = week.entries.filter((e) => e.day === week.today)

describe("weekly planner", () => {
  it("schedules the next unread lesson, not an out-of-order chapter or its extra sets", () => {
    const chapters = getAllChapters()
    const rc = chapters[37]
    for (const state of ["untouched", "partial", "finished", "logged"]) {
      const completed = state === "finished" || state === "logged"
      const prefs = state === "logged" ? { ...base, records: [{
        key: "chapter-" + rc.slug, id: input.todayIso + ":0", day: input.todayIso,
        status: "done" as const, minutes: 30,
      }] } : base
      const original = structuredClone(prefs)
      const progress = Object.fromEntries([...chapters.slice(0, 3), rc].map(ch => [
        ch.slug, { sectionsRead: Object.fromEntries(ch.sections.slice(0, ch === rc && !completed ? Number(state === "partial") : undefined)
          .map(s => [s.id, true])) },
      ]))
      const path = guidedPathFor(chapters, progress)
      const schedule = buildSchedule({
        ...input,
        weak: [{ ...input.weak[0], topic: "Reading Comprehension", section: "Verbal", chapterSlug: rc.slug, setSlug: null }],
        chapters: [...path.readingQueue, ...chapters.filter(ch => path.read.has(ch.slug))].map(ch => ({
          key: "chapter-" + ch.slug, title: ch.title, section: ch.section, href: "/chapters/" + ch.slug,
          read: path.read.has(ch.slug), ahead: !path.eligible.has(ch.slug), studyMinutes: ch.estimatedMinutes,
          hasSets: ch.problemSets.some(set => set.questionIds.length > 0),
        })),
      }, prefs)
      expect(prefs).toEqual(original)
      if (state === "logged") expect(schedule.entries.some(e => e.done && e.task.key === "chapter-" + rc.slug)).toBe(true)
      const tasks = schedule.entries.filter(e => !e.done && e.day >= schedule.today && e.day < 7).map(e => e.task)
      expect(schedule.phase(0)).toContain(chapters[3].title)
      expect(tasks.find(t => /^(chapter|part)-/.test(t.key))?.href).toBe("/chapters/" + chapters[3].slug)
      // A logged session retains its spaced recall, never a new reading or extra set.
      expect(tasks.filter(t => t.href.includes(rc.slug)).map(t => t.mode))
        .toEqual(state === "logged" ? ["Recall"] : [])
    }
  })

  it("anchors dates to the provided local calendar, not the server day", () => {
    const c = calendar("2027-01-03", null)
    expect(c.today).toBe(6)
    expect(c.iso(0)).toBe("2026-12-28")
    expect(c.iso(7)).toBe("2027-01-04")
    expect(c.end).toBe(56)
    expect(validDay("2027-02-29")).toBe(false)
    expect(validDay("2028-02-29")).toBe(true)
  })

  it("preserves days off and fills longer weeks without time or item duplication", () => {
    for (const hours of [3, 10, 15, 20, 25, 30, 40, 50]) {
      const slots = resizeWeek(base.slots, hours)!
      expect(slots[6]).toBe(0)
      const p = buildSchedule({ ...input, examDate: null }, { ...base, slots })
      expect(
        p.entries
          .filter((e) => e.day >= 7 && e.day < 14)
          .reduce((n, e) => n + e.task.minutes, 0)
      ).toBe(hours * 60)
      expect(new Set(p.entries.map((e) => e.task.id)).size).toBe(
        p.entries.length
      )
      for (const e of p.entries) expect(e.task.minutes).toBeLessThanOrEqual(65)
    }
    expect(resizeWeek([0, 0, 0, 0, 0, 60, 0], 40)).toBeNull()
  })

  it("does not mutate history, manufacture a baseline or allocate a paid exam", () => {
    const original = structuredClone(input)
    expect(week.entries.find((e) => e.task.mock)?.task.title).toBe(
      "Official practice exam 2"
    )
    expect(week.reason).toContain("50%")
    expect(today[0].task.href).toBe("/chapters/linear")
    const p = buildSchedule(
      {
        ...input,
        official: [
          ...input.official,
          { date: "2026-12-06", examNumber: 2, total: 665 },
        ],
      },
      base
    )
    expect(p.entries.some((e) => e.task.mock)).toBe(false)
    const legacy = buildSchedule(
      { ...input, official: [{ date: "2026-10-11", total: 645 }] },
      base
    )
    expect(legacy.roadmap.kind).toBe("classify")
    expect(legacy.entries.some((e) => e.task.mock)).toBe(false)
    expect(input).toEqual(original)
    expect(base.records).toEqual([])
  })

  it("reserves a single full baseline and a later debrief, or shows the conflict", () => {
    const beginner = { ...input, official: [], baseline: null }
    const p = buildSchedule(beginner, base)
    const mock = p.entries.find((e) => e.task.mock)!
    expect(mock.task.minutes).toBe(145)
    expect(p.entries.filter((e) => e.day === mock.day)).toHaveLength(1)
    expect(
      p.entries.find((e) => e.task.key === "debrief")!.day
    ).toBeGreaterThan(mock.day)
    const small = buildSchedule(beginner, {
      ...base,
      slots: Array(7).fill(120),
    })
    expect(small.warnings.join(" ")).toContain("2h 25m")
    expect(small.entries.some((e) => e.task.mock)).toBe(false)
  })

  it("keeps completed blocks, retries later, and carries moved work across Monday", () => {
    const saved = checkIn(base, [today[0]], input.todayIso, "retry")
    const adjusted = checkIn(
      saved,
      today.slice(1),
      input.todayIso,
      "move",
      true
    )
    const p = buildSchedule(input, adjusted)
    expect(p.entries.filter((e) => e.done)).toHaveLength(1)
    expect(
      p.entries.find((e) => e.task.mode === "Reinforcement")!.day
    ).toBeGreaterThanOrEqual(p.today + 2)
    for (const t of today.slice(1)) {
      const moved = p.entries.filter((e) => e.task.id === t.task.id)
      expect(moved).toHaveLength(1)
      expect(moved[0].day).toBeGreaterThan(p.today)
    }
    const later = buildSchedule({ ...input, todayIso: "2026-12-21" }, adjusted)
    expect(later.entries.some((e) => e.task.id === today[1].task.id)).toBe(true)
    const unavailable = buildSchedule(input, {
      ...adjusted,
      slots: Array(7).fill(0),
    })
    expect(unavailable.waiting.length).toBeGreaterThan(0)
    expect(unavailable.entries.filter((e) => e.done)).toHaveLength(1)
  })

  it("does not backfill time saved by a pretest or overload the final week", () => {
    const prefs = checkIn(base, [today[0]], input.todayIso, "short")
    const p = buildSchedule(input, prefs)
    expect(
      p.entries
        .filter((e) => e.day === p.today)
        .reduce((n, e) => n + e.task.minutes, 0)
    ).toBe(base.slots[p.today] - today[0].task.minutes + 10)
    const final = buildSchedule(
      { ...input, examDate: "2026-12-21" },
      checkIn(base, today, input.todayIso, "move", true)
    )
    expect(
      final.entries.some((e) => e.task.mock || e.day >= final.end - 1)
    ).toBe(false)
    for (const d of final.weekDays(0))
      expect(
        final.entries
          .filter((e) => e.day === d)
          .reduce((n, e) => n + e.task.minutes, 0)
      ).toBeLessThanOrEqual(45)
  })

  it("keeps the planner boundary narrow and rejects malformed records", () => {
    expect(
      parsePreferences({ ...base, chapter_progress: { lost: true } })
    ).toEqual(base)
    expect(parsePreferences({ ...base, slots: Array(7).fill(-15) })).toBeNull()
    expect(parsePreferences({ ...base, off: ["not-a-date"] })).toBeNull()
    const a = checkIn(base, [today[0]], input.todayIso, "done")
    expect(
      parsePreferences({ ...a, records: [...a.records, ...a.records] })
    ).toBeNull()
    expect(
      parsePreferences({
        ...a,
        records: [{ ...a.records[0], key: "https://example.org" }],
      })
    ).toBeNull()
  })
})

describe("weekly availability", () => {
  it("uses the current week's daily limits, not next week's or the usual template", () => {
    const slots = [0, 0, 60, 0, 90, 120, 30]
    const plan = planThisWeek(base, input.todayIso, null, slots)
    expect(availability(plan, input.todayIso, null).confirmed).toBe(true)
    expect(plan.week?.slots.slice(0,2)).toEqual(base.slots.slice(0,2))
    const current = buildSchedule({ ...input, examDate: null }, plan)
    expect(current.caps.slice(2,7)).toEqual(slots.slice(2))
    expect(current.caps.slice(7,14)).toEqual(base.slots)
    for (const day of [2,3,4,5,6]) {
      const load = current.entries.filter(e => e.day === day).reduce((m,e) => m + e.task.minutes,0)
      expect(load).toBeLessThanOrEqual(slots[day])
    }
    expect(availability(plan,"2026-12-21",null).confirmed).toBe(false)
    expect(buildSchedule({ ...input, todayIso: "2026-12-21" },plan).caps.slice(0,7)).toEqual(base.slots)
    expect(parsePreferences(plan)).toEqual(plan)
  })

  it("does not erase recorded work or days off, even if every remaining day is zero", () => {
    const saved = checkIn(base,[today[0]],input.todayIso,"done")
    saved.off = ["2026-12-17"]
    const before = structuredClone(saved)
    const edited = planThisWeek(saved,input.todayIso,null,Array(7).fill(0))
    const sched = buildSchedule(input,edited)
    expect(saved).toEqual(before)
    expect(edited.records).toEqual(before.records)
    expect(edited.off).toEqual(before.off)
    expect(sched.entries.filter(e=>e.day<7).every(e=>e.done)).toBe(true)
    expect(sched.entries.some(e=>e.done && e.task.id===today[0].task.id)).toBe(true)
    expect(sched.entries.some(e=>e.day>=7)).toBe(true)
    expect(availability(edited,input.todayIso,null).locked[3]).toBe("Day off")
  })

  it("accepts only valid local Monday overrides including the 145-minute mock slot", () => {
    const week = { monday: "2026-12-28", slots:[0, 30, 145, 45, 120, 60, 60] }
    expect(parsePreferences({...base, week})?.week).toEqual(week)
    for (const invalid of [null, { ...week, monday:"2026-12-29" }, { ...week, slots:[0,1] },
      { ...week, slots:Array(7).fill(-30) }, { ...week, slots:Array(7).fill(615) }])
      expect(parsePreferences({...base,week:invalid})).toBeNull()
    expect(availability({...base,week},"2027-01-03",null).confirmed).toBe(true)
    expect(availability({...base,week},"2027-01-04",null).confirmed).toBe(false)
    expect(availability(base,input.todayIso,"2026-12-19").locked).toEqual(["Past","Past",null,null,"Exam break","Exam break","Exam break"])
  })
})

describe("practice-first pacing", () => {
  const chapters = Array.from({length: 24}, (_, n) => ({
    key: "chapter-topic-" + n, title: "Topic " + n, href: "/chapters/topic-" + n,
    section: "Quant" as const, hasSets: true, read: n < 3,
  }))
  const example = { ...input, todayIso: "2026-12-14", examDate: null,
    official: [...input.official, { date:"2026-11-29", examNumber:2, total:655 }],
    chapters, weak: [{ ...input.weak[0], chapterSlug: "topic-1" }],
  }
  const weekWith = (minutes: number) => ({
    ...base, slots:[minutes,minutes,minutes,minutes,minutes,0,0],
  })
  const firstWeek = (minutes: number) =>
    buildSchedule(example,weekWith(minutes)).entries.filter(e => e.day < 7)
  it("increases coverage by about a third per doubling and keeps most added time for practice", () => {
    const topics = (minutes:number) => firstWeek(minutes)
      .filter(e => e.task.mode === "Chapter").map(e => e.task.key)
    expect(topics(120)).toHaveLength(5)
    expect(topics(240)).toHaveLength(7)
    expect(topics(480)).toHaveLength(9)
    expect(topics(480)).toEqual(chapters.slice(3,12).map(c => c.key))
    for (const m of [120,240]) {
      const practice = (n:number) => firstWeek(n).filter(e => e.task.mode !== "Chapter")
        .reduce((total, e) => total + e.task.minutes, 0)
      expect(practice(2*m) - practice(m)).toBeGreaterThanOrEqual(0.6 * 5 * m)
    }
    const learned = new Set([0,1,2].map(i => "topic-" + i))
    for (const day of [0,1,2,3,4]) {
      const entries = firstWeek(480).filter(e => e.day === day)
      expect(entries.reduce((m,e)=>m+e.task.minutes,0)).toBe(480)
      const lessons = entries.filter(e=>e.task.mode === "Chapter")
      expect(lessons.length).toBeGreaterThan(0)
      const extra = entries.filter(e=>e.task.topicPractice)
      expect(extra.length).toBeGreaterThan(1)
      for (const {task} of lessons) {
        learned.add(task.key.slice(8))
        expect(extra.some(e=>e.task.href===task.href+"#chapter-problem-sets")).toBe(true)
      }
      for (const e of extra) expect(learned.has(e.task.key.slice(6))).toBe(true)
      expect(entries.at(-1)?.task.mode).toBe("Error review")
    }
    expect(firstWeek(480).some(e => e.task.key === "apply-topic-1")).toBe(true)
  })
  it("splits a long chapter, preserves a moved block and resumes without double-counting progress", () => {
    const long = { ...chapters[3], studyMinutes: 100, remainingMinutes: 100 }
    const start = { ...example, chapters: [long,...chapters.slice(4)] }
    const prefs = weekWith(120)
    const plan = buildSchedule(start,prefs)
    const first = plan.entries[0]
    expect(first.task).toMatchObject({key:"part-topic-3",minutes:80,chapterTotal:100})
    expect(plan.entries.some(e => e.day===0 && e.task.key==="apply-topic-3")).toBe(false)
    expect(plan.entries.find(e => e.task.key==="examples-topic-3")?.task.href).toBe(long.href)
    const saved = checkIn(prefs,[first],start.todayIso,"done")
    expect(parsePreferences(saved)).toEqual(saved)
    const after = buildSchedule({...start, todayIso:"2026-12-15",
      chapters:[{...long,remainingMinutes:35}, ...chapters.slice(4)]},saved)
    expect(after.entries.find(e => e.task.id===first.task.id)?.done).toBe(true)
    expect(after.entries.find(e => e.task.key===long.key)).toMatchObject({day:1,task:{minutes:20}})
    expect(after.entries.some(e=>e.task.id===first.task.id+"r")).toBe(false)
    expect(long.read).toBe(false)
    const postponed = buildSchedule(start,checkIn(prefs,[first],start.todayIso,"move"))
    expect(postponed.entries.filter(e=>e.task.key===first.task.key)).toHaveLength(1)
    expect(postponed.entries.find(e=>e.task.key===long.key)?.day).toBe(2)
  })
  it("budgets the actual syllabus, including unfinished chapters, without rushing dense material", () => {
    const curriculum = getAllChapters().map(c=>({
      key:"chapter-"+c.slug, title:c.title, section:c.section, href:"/chapters/"+c.slug,
      studyMinutes:c.estimatedMinutes, hasSets:c.problemSets.length>0,
    }))
    const dense = curriculum.findIndex(c=>c.key==="chapter-data-sufficiency")
    expect(dense).toBeGreaterThan(0)
    for (const [start, expected] of [[0,[5,7]], [dense,[3,4]]] as const) {
      const counts = [120,240].map(m=>{
        const {entries} = buildSchedule({...example, chapters:curriculum.slice(start)},weekWith(m))
        const week = entries.filter(e=>e.day<7)
        for (const day of [0,1,2,3,4]) {
          expect(week.filter(e=>e.day===day).reduce((n,e)=>n+e.task.minutes,0)).toBe(m)
        }
        return week.filter(e=>e.task.mode==="Chapter").length
      })
      expect(counts).toEqual(expected)
    }
  })
  it("counts inline questions once, excludes submitted work and leaves separate sets out", () => {
    const chapter = getAllChapters().find(c=>c.slug==="data-sufficiency")!
    expect(chapter.estimatedMinutes).toBeGreaterThan(chapter.editorialMinutes)
    const section = { ...chapter.sections[1], intro:"", body:"word ".repeat(3000),
      pretestQuestionIds:["a"],checkQuestionIds:["a","b"] }
    expect(chapterStudyMinutes([section])).toBe(40)
    expect(chapterStudyMinutes([section],{questions:{a:{submitted:true}}})).toBe(35)
    expect(chapterStudyMinutes([section],{sectionsRead:{[section.id]:true}})).toBe(0)
  })
  it("uses small gaps for recall without manufacturing a five-minute practice set", () => {
    const start = { ...example, chapters:[{...chapters[3],studyMinutes:25}] }
    const short = buildSchedule(start,weekWith(30)).entries[0].task
    expect(short.minutes).toBe(30)
    expect(short.steps.at(-1)).toContain("last 5 minutes")
    const tiny = buildSchedule(start,weekWith(15)).entries
    expect(tiny[0].task.mode).toBe("Chapter block")
    expect(tiny[1].task.key).toBe(chapters[3].key)
  })
  it("doesn't turn outside questions into test scores or replace a done chapter with a new one", () => {
    const prefs = weekWith(240)
    const original = structuredClone(example)
    const entries = firstWeek(240)
    const chapter = entries.find(e => e.task.mode === "Chapter")!
    const extra = entries.find(e => e.task.topicPractice)!
    const saved = checkIn(prefs,[chapter,extra],example.todayIso,"done")
    const plan = buildSchedule(example,saved)
    const sameDay = plan.entries.filter(e=>e.day===0)
    expect(sameDay.filter(e=>e.task.mode==="Chapter")).toHaveLength(1)
    expect(sameDay.find(e=>e.task.topicPractice)).toMatchObject({
      done:true, task:{key:extra.task.key,href:extra.task.href},
    })
    expect(sameDay.some(e=>e.confirmed)).toBe(false)
    expect(plan.entries.some(e=>e.task.id === extra.task.id+"r" && e.day >= 2)).toBe(true)
    expect(parsePreferences(saved)).toEqual(saved)
    expect(example).toEqual(original)
  })
  it("handles introductory pages and still reserves mock days and the final week", () => {
    const start = { ...example, official: [], chapters: [
      { ...chapters[0], key:"chapter-welcome", hasSets:false, read:false },
      ...chapters.slice(3),
    ]}
    const plan = buildSchedule(start,weekWith(480))
    expect(plan.entries.filter(e=>e.day===0)).toHaveLength(1)
    expect(plan.entries[0].task.mock).toBe(true)
    expect(plan.entries.some(e=>e.task.key==="apply-welcome")).toBe(false)
    expect(plan.entries.find(e=>e.task.key==="chapter-welcome")?.task.minutes).toBe(15)
    const last = buildSchedule({...example, examDate:"2026-12-20"},weekWith(480))
    expect(last.entries.every(e=>!e.task.topicPractice && !e.task.mock && e.day<5)).toBe(true)
  })
})
