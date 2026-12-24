import {
  deriveExamRoadmap,
  MS_PER_DAY,
  type OfficialExamEntry,
} from "./official-exams"
import type { CheckIn, Preferences } from "./planner-preferences"
import type { Section } from "@/types"
import { needsPractice, type OfficialLog, type PaceMap } from "./study-signals"
import type { Retention } from "./retention"

export const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
export const sections = [
  "Data Insights",
  "Verbal",
  "Quant",
  "Exam prep",
] as const
export const time = (m: number) =>
  m < 60
    ? m + " min"
    : Math.floor(m / 60) + "h" + (m % 60 ? " " + (m % 60) + "m" : "")
export const sum = (values: number[]) => values.reduce((a, b) => a + b, 0)

export type Lesson = {
  key: string
  title: string
  section: Section | "General"
  href: string
  read?: boolean
  ahead?: boolean
  hasSets?: boolean
  lastOfficial?: OfficialLog
  studyMinutes?: number
  remainingMinutes?: number
  resumeSection?: string
  pretest?: "ready" | "passed" | "attempted"
}
export type PlannerInput = {
  todayIso: string
  examDate: string | null
  target: number | null
  baseline: number | null
  official: OfficialExamEntry[]
  mockCount: number
  chapters: Lesson[]
  drills: Lesson[]
  weak: {
    topic: string
    accuracy: number
    attempts: number
    section: Section
    chapterSlug: string | null
    setSlug: string | null
  }[]
  reviews: number
  pace?: PaceMap
  retentionScores?: Retention[] | null
  recall?: { count: number; recalled: number; retention: { slug: string; title: string } | null }
  practice: { day: string; count: number; slug: string }[]
}

export type Task = {
  id: string
  key: string
  section: (typeof sections)[number]
  minutes: number
  title: string
  mode: string
  href: string
  why: string
  steps: string[]
  pretest?: Lesson["pretest"]
  mock?: boolean
  topicPractice?: boolean
  officialTopic?: { slug: string; title: string; section: Section; lastOfficial?: OfficialLog }
  chapterTotal?: number
}
export type Entry = {
  task: Task
  day: number
  original: number
  done: boolean
  confirmed?: boolean
}

export function calendar(todayIso: string, examDate: string | null) {
  const today = (new Date(todayIso).getUTCDay() + 6) % 7
  const monday = Date.parse(todayIso) - today * MS_PER_DAY
  const iso = (day: number) =>
    new Date(monday + day * MS_PER_DAY).toISOString().slice(0, 10)
  const dayOf = (value: string) => (Date.parse(value) - monday) / MS_PER_DAY
  const date = (
    day: number,
    options: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }
  ) =>
    new Date(iso(day)).toLocaleDateString("en-GB", {
      ...options,
      timeZone: "UTC",
    })
  const exam = examDate ? dayOf(examDate) : null
  // An undated plan is a rolling view, not a made-up exam date.
  const end = exam === null || exam < today ? 56 : Math.min(364, exam)
  const weeks = Math.max(1, Math.ceil(end / 7))
  const weekDays = (w: number) =>
    days.map((_, i) => 7 * w + i).filter((d) => d < end)
  return { today, iso, date, dayOf, exam, end, weeks, weekDays }
}

// The recurring schedule is the fallback for every week except the one
// explicitly confirmed. Slot values include work already logged that day.
export function availability(prefs: Preferences, todayIso: string, examDate: string | null) {
  const { iso, exam, today } = calendar(todayIso, examDate)
  const monday = iso(0)
  const override = prefs.week?.monday === monday ? prefs.week : undefined
  const slots = override?.slots ?? prefs.slots
  const locked = days.map((_, i) =>
    i < today ? "Past" :
    exam !== null && exam >= today && i >= exam - 1 ? "Exam break" :
    prefs.off.includes(iso(i)) ? "Day off" : null
  )
  return { monday, slots, locked, confirmed: !!override }
}

export function planThisWeek(
  prefs: Preferences,
  todayIso: string,
  examDate: string | null,
  requested: number[]
): Preferences {
  const { monday, locked, slots } = availability(prefs, todayIso, examDate)
  return {
    ...prefs,
    week: { monday, slots: slots.map((m, i) => locked[i] ? m : requested[i]) },
  }
}

const label = (s: Lesson["section"]): Task["section"] =>
  s === "DI" ? "Data Insights" : s === "General" ? "Exam prep" : s
const mockKey = "official"
const reviewKey = "review"
const prep = (
  key: string,
  title: string,
  href: string,
  section: Lesson["section"] = "General"
): Lesson => ({ key, title, href, section })
const review = prep(reviewKey, "Review due questions", "/review")
const cards = prep("cards", "Daily flashcards", "/study-plan/flashcards?today=1")
const errors = prep("errors", "Revisit missed questions", "/error-log")
const mixed = prep("mixed", "Mixed practice", "/test-builder")
const debrief = prep("debrief", "Review your practice exam", "/mock")
const rest = prep("checklist", "Test-day checklist", "/mock")
const sectionPractice = prep("rehearse", "Rehearse section pacing", "/practice")

// At 10 hours allow about five regular topics. Each doubling grows that
// target by ~35%. Dense chapters also draw down a separate time budget.
function readingBudget(minutes: number) {
  const topics = Math.max(1, Math.round(5 * (minutes / 600) ** Math.log2(1.35)))
  return { topics, minutes: Math.min(topics * 60, Math.max(15, Math.floor(minutes * 0.6 / 5) * 5)) }
}

const partKey = (key: string) => key.replace(/^chapter-/, "part-")
const chapterKey = (key: string) => key.replace(/^part-/, "chapter-")
const isReading = (t: Task) => !t.id.endsWith("r") && /^(chapter|part)-/.test(t.key)

export function buildSchedule(input: PlannerInput, prefs: Preferences) {
  const { todayIso, examDate, official, chapters, drills } = input
  const revisit = new Set(input.retentionScores?.filter(r => r.revisit).map(r => "chapter-" + r.slug))
  const officialNeeds = new Set(chapters.filter(ch =>
    ch.section !== "General" && ch.lastOfficial &&
    Date.parse(todayIso) - ch.lastOfficial.at <= 21 * MS_PER_DAY &&
    needsPractice(ch.section, ch.lastOfficial)
  ).map(ch => ch.key))
  const ahead = new Set(chapters.filter(ch => ch.ahead).map(ch => ch.key))
  const weak = input.weak.filter(w => !ahead.has("chapter-" + w.chapterSlug))
  const cal = calendar(todayIso, examDate)
  const { today, iso, dayOf, exam, end } = cal
  const remaining = (d: number): number =>
    exam === null || exam < today ? Infinity : exam - d
  const roadmap = deriveExamRoadmap({
    todayIso,
    examDate,
    entries: official,
    siteMockCount: input.mockCount,
  })
  const isFinal = remaining(today) <= 7
  const first = chapters.find((ch) => !ch.read)
  const top = weak[0]
  const title =
    remaining(today) === 0
      ? "Exam day"
      : isFinal
        ? "Final review and rest"
        : !official.length
          ? "Set your starting score"
          : top
            ? "Focus on " + top.topic
            : first
              ? "Continue with " + first.title
              : "Mixed practice and review"
  const reason = isFinal
    ? "Keep familiar skills fresh and leave the day before your exam free."
    : !official.length
      ? "An official practice exam sets your baseline. Review the result before choosing what to specialise in."
      : top
        ? top.topic +
          " accuracy is " +
          Math.round(top.accuracy * 100) +
          "% across " +
          top.attempts +
          " attempts. Give this topic more time, then try a fresh set."
        : first
          ? "Your plan starts with unread chapters and mixes in practice across the three sections."
          : "Use timed sets and review to check whether you can apply familiar methods under pressure."
  const officialTask = prep(
    mockKey,
    "Official practice exam " + (roadmap.officialNumber ?? ""),
    "/mock"
  )
  // Practice has its own key so a moved or completed block cannot be
  // mistaken for a chapter read, an in-app drill score or an official exam.
  const practice = new Map<string, Lesson>()
  for (const ch of chapters) {
    if (ch.section === "General" || ch.hasSets === false) continue
    const slug = ch.key.slice("chapter-".length)
    practice.set(ch.key, {
      ...ch,
      key: "apply-" + slug,
      href: ch.href + "#chapter-problem-sets",
    })
  }
  const corrections = new Map([...practice].map(([key, item]) => [
    key, { ...item, key: item.key.replace(/^apply-/, "correct-") },
  ]))
  const examples = chapters.filter(ch => practice.has(ch.key))
    .map(ch => ({ ...ch, key: ch.key.replace(/^chapter-/, "examples-") }))
  const checks = chapters.map(ch => ({
    ...ch, key: ch.key.replace(/^chapter-/, "retention-"), href: ch.href + "#retention-check",
  }))
  const lookup = new Map(
    [
      cards,
      ...checks,
      review,
      errors,
      mixed,
      debrief,
      rest,
      sectionPractice,
      officialTask,
      ...drills,
      ...chapters,
      ...chapters.map(ch => ({ ...ch, key: partKey(ch.key) })),
      ...examples,
      ...practice.values(),
      ...corrections.values(),
    ].map((t) => [t.key, t])
  )
  function task(item: Lesson, id: string, minutes: number): Task {
    const base = {
      id,
      key: item.key,
      title: item.title,
      minutes,
      section: label(item.section),
      href: item.resumeSection && /^(chapter|part)-/.test(item.key)
        ? item.href + "#" + item.resumeSection : item.href,
    }
    if (item === cards) return {
      ...base, mode: "Flashcards",
      why: "Recall the answer before turning each card over.",
      steps: ["Try each due card from memory.", "Rate each answer to set the next review date."],
    }
    if (item.key.startsWith("retention-")) return {
      ...base, mode: "Retention check",
      why: "Check what stuck from an earlier chapter.",
      steps: ["Open the delayed check in the chapter practice area.", "Solve without notes, then review the reasoning."],
    }
    if (item === officialTask)
      return {
        ...base,
        mock: true,
        mode: "Full mock",
        why: roadmap.reason,
        steps: [
          "Sit all three sections in one quiet block, allowing for the optional break.",
          "Log your scores and exam number in Exams. Note where you felt rushed.",
        ],
      }
    if (item === debrief)
      return {
        ...base,
        mode: "Debrief",
        why: "Separate content gaps from pacing errors.",
        steps: [
          "Reconstruct the decisions you guessed or rushed before reading the solutions.",
          "Record recurring mistakes and choose one skill for your next practice block.",
        ],
      }
    if (item === rest)
      return {
        ...base,
        mode: "Preparation",
        why: "Remove avoidable surprises on test day.",
        steps: [
          "Check your appointment, ID requirements and travel or online setup.",
          "Choose your section order and break plan, then finish early.",
        ],
      }
    if (item === review || item === errors)
      return {
        ...base,
        mode: "Recall",
        why: "Try the problem again without relying on the explanation.",
        steps: [
          "Redo missed questions before opening the solutions.",
          "Find the first decision that went wrong and write down a cue for next time.",
        ],
      }
    if (item.key.startsWith("correct-"))
      return {
        ...base,
        mode: "Error review",
        why: "Check whether you can now solve the questions you missed or guessed.",
        steps: [
          "Return to today’s questions on this topic, including correct guesses. Cover the solutions.",
          "Redo one or two from scratch. If you missed none, solve a new variation.",
          "Write down the first decision you would change next time.",
        ],
      }
    if (item.key.startsWith("apply-") || item.key.startsWith("examples-")) {
      const inProgress = item.key.startsWith("examples-")
      const slug = item.key.replace(/^(apply|examples)-/, "")
      const key = "chapter-" + slug
      const solving = Math.max(5, Math.floor(minutes * 0.6 / 5) * 5)
      return {
        ...base,
        mode: inProgress ? "Example practice" : "Topic practice",
        topicPractice: true,
        officialTopic: item.section !== "General" && minutes >= 10
          ? { slug, title: item.title, section: item.section, lastOfficial: item.lastOfficial } : undefined,
        why: revisit.has(key) ? "Your accuracy fell on fresh questions after a week. Recheck the method."
          : officialNeeds.has(key) ? "Your last official set suggests another pass at this topic."
          : "Use what you learned on unfamiliar questions before moving on.",
        steps: [
          inProgress
            ? "Redo a worked example from the section you just studied. Try a similar question in your Official Guide or on GMAT Club."
            : "Find unseen questions on " + item.title + " in your Official Guide or on GMAT Club. The chapter set works too.",
          "Solve for " + solving + " minutes without notes. Mark any guess, even if you’re fairly sure.",
          "Use the last " + (minutes - solving) + " minutes to redo misses and guesses. Name the clue you missed before reading the explanation.",
        ],
      }
    }
    if (item.key.startsWith("part-"))
      return {
        ...base,
        mode: "Chapter block",
        chapterTotal: item.studyMinutes,
        why: "This session covers part of the chapter. Continue from your last unread section next time.",
        steps: [
          "Work through the examples and try each check before reading its solution.",
          "Stop at a natural break. Finishing this block does not mark the chapter read.",
        ],
      }
    if (item.key.startsWith("chapter-"))
      return {
        ...base,
        chapterTotal: !item.read && item.studyMinutes && minutes < item.studyMinutes
          ? item.studyMinutes : undefined,
        pretest: item.pretest,
        mode: item.read ? "Reinforcement" : item.hasSets === false ? "Orientation" : "Chapter",
        why: item.read
          ? "Recent results point back to this topic."
          : "Use the next unread section as your starting point.",
        steps: [
          "Start with a question before reading the explanation.",
          "Close the example and reconstruct the key step from memory.",
          "Use the chapter checks to decide what to revisit.",
        ],
      }
    const detail = drillTips[item.key]
    return {
      ...base,
      mode: minutes < 30 ? "Practice" : "Timed set",
      why:
        detail?.[0] ??
        "Choose the method yourself before looking at a solution.",
      steps: [
        detail?.[1] ?? "Use fresh questions and note where you hesitate.",
        "Spend about " +
          Math.max(5, Math.round((minutes * 0.6) / 5) * 5) +
          " minutes solving. Use the rest to check both guesses and misses.",
      ],
    }
  }
  const entries: Entry[] = []
  const waiting: Task[] = []
  const warnings: string[] = []
  const current = availability(prefs, todayIso, examDate)
  const caps = Array.from({ length: end }, (_, d) => {
    if (remaining(d) <= 1 || prefs.off.includes(iso(d))) return 0
    return d < 7 ? current.slots[d] : prefs.slots[d % 7]
  })
  const left = [...caps]
  const ids = new Set(prefs.records.map((r) => r.id))
  const retries: CheckIn[] = []
  const moves: CheckIn[] = []
  const savedMinutes = new Map<number, number>()
  function put(t: Task, day: number, original = day, done = false) {
    entries.push({ task: t, day, original, done })
    left[day] -= t.minutes
  }
  // Self-reports are planning data only. Historical attempts, scores and
  // chapter completion remain authoritative in their own stores.
  for (const r of prefs.records) {
    const d = dayOf(r.day)
    if (r.status === "move") {
      moves.push(r)
      continue
    }
    if (d >= 0 && d < end) {
      const t = task(lookup.get(r.key) ?? mixed, r.id, r.minutes)
      if (r.status === "short") {
        t.mode = "Quick check"
        savedMinutes.set(
          d,
          (savedMinutes.get(d) ?? 0) + Math.max(0, r.minutes - 10)
        )
        t.minutes = 10
      }
      put(t, d, d, true)
      caps[d] = Math.max(caps[d], caps[d] - left[d])
      left[d] = Math.max(0, left[d])
    }
    if (
      !r.id.endsWith("r") &&
      !ids.has(r.id + "r") &&
      d + 9 >= today &&
      !r.key.startsWith("part-") &&
      r.key !== cards.key &&
      !r.key.startsWith("retention-") &&
      r.key !== "checklist" &&
      r.key !== "debrief"
    )
      retries.push(r)
  }
  for (let d = 0; d < today && d < end; d++) {
    caps[d] -= left[d]
    left[d] = 0
  }
  function book(t: Task, from: number, until = end, solo = false) {
    for (let d = Math.max(today, from); d < Math.min(end, until); d++) {
      if (
        left[d] < t.minutes ||
        remaining(d) <= 1 ||
        (remaining(d) <= 7 && caps[d] - left[d] + t.minutes > 45)
      )
        continue
      if (entries.some((e) => e.day === d && (solo || e.task.mock))) continue
      put(t, d, t.mock ? d : from)
      return d
    }
    return -1
  }
  if (exam !== null && exam < today)
    warnings.push(
      "Your exam date has passed. Choose a new date to plan your next attempt."
    )
  if (!isFinal && roadmap.kind === "classify")
    warnings.push(
      "Tag your logged scores in Exams before planning another official exam."
    )
  const latest = official.reduce(
    (n, r) => Math.max(n, dayOf(r.date)),
    -Infinity
  )
  // Only the next unused free official is reserved. Never assume a purchase,
  // choose a retake, split an exam or schedule one during the final week.
  if (
    !isFinal &&
    roadmap.officialNumber &&
    roadmap.officialNumber <= 2 &&
    !roadmap.isRetake &&
    (!official.length || roadmap.officialTargetDate)
  ) {
    const target = roadmap.officialTargetDate
      ? dayOf(roadmap.officialTargetDate)
      : today
    const earliest = Math.max(today, latest + 7)
    if (target < end && earliest < end) {
      const t = task(officialTask, iso(today) + ":90", 145)
      const last = exam === null ? end : Math.min(end, exam - 7)
      const booked = book(
        t,
        Math.max(earliest, Math.min(target, last - 7)),
        last,
        true
      )
      if (booked < 0)
        warnings.push(
          "A full mock needs 2h 25m in one block before the final week. Adjust your availability to fit it in."
        )
      else {
        const follow = task(debrief, iso(booked) + ":91", 30)
        if (book(follow, booked + 1) < 0) waiting.push(follow)
      }
    }
  }
  if (
    latest <= today &&
    latest >= today - 6 &&
    !prefs.records.some((r) => r.key === "debrief" && dayOf(r.day) >= latest)
  ) {
    const t = task(debrief, iso(latest) + ":91", 30)
    if (book(t, latest + 1) < 0) waiting.push(t)
  }
  for (const r of [...moves, ...retries]) {
    const moved = r.status === "move"
    const t = task(
      lookup.get(r.key) ?? mixed,
      moved ? r.id : r.id + "r",
      moved ? r.minutes : r.status === "retry" ? 30 : 15
    )
    if (!moved) {
      t.chapterTotal = undefined
      t.pretest = undefined
      t.mode = r.status === "retry" ? "Reinforcement" : "Recall"
      t.title =
        (r.status === "retry" ? "Work through: " : "Quick check: ") + t.title
      t.why =
        "A delayed retry checks what you can still do without the solution."
      t.steps = [
        "Reconstruct your earlier approach before opening any notes.",
        "Try a fresh example and explain the decision that matters.",
      ]
    }
    const from = dayOf(r.day) + (moved ? 1 : 2)
    if (book(t, from) < 0) waiting.push(t)
  }

  const focus = weak.flatMap((w) => {
    const drill = lookup.get("drill-" + w.setSlug)
    return drill ? [drill] : []
  })
  // Partial reading is calendar credit only. Reader progress can reduce
  // the same estimate, so take the smaller remainder rather than subtract twice.
  const unread = chapters.filter((ch) => !ch.read)
  const partial = new Map<string, number>()
  const practiced = new Map<string, number>()
  const covered = new Map<string, number>()
  // A completed detour still counts as read, but should not seed extra
  // chapter assignments while the learner is catching up to it.
  for (const ch of chapters) if (ch.read && !ch.ahead) covered.set(ch.key, -Infinity)
  for (const record of prefs.records) {
    if (record.status === "move") continue
    const d = dayOf(record.day)
    if (record.key.startsWith("part-") && d < 0) {
      const key = chapterKey(record.key)
      partial.set(key, (partial.get(key) ?? 0) + record.minutes)
    }
    if (record.key.startsWith("chapter-") && !record.id.endsWith("r"))
      covered.set(record.key, Math.max(covered.get(record.key) ?? -Infinity, d))
    if (record.key.startsWith("apply-"))
      practiced.set(record.key, Math.max(practiced.get(record.key) ?? -Infinity, d))
  }
  const weakChapters = new Set(weak.map((w) => "chapter-" + w.chapterSlug))
  const load: Record<Section, number> = { Quant: 0, Verbal: 0, DI: 0 }
  const weight: Record<Section, number> = { Quant: 1, Verbal: 1, DI: 1 }
  weak.forEach((w, i) => {
    weight[w.section] += 1 / (i + 1)
  })
  const usage = new Map<string, number>()
  let index = 0
  const allSections: Section[] = ["Quant", "Verbal", "DI"]
  let allowance = readingBudget(0)
  let weekCapacity = 0
  let elapsed = 0
  const started = new Set<string>()
  const eligible = caps.map((m, d) =>
    remaining(d) <= 14 || entries.some(e => e.day === d && e.task.mock) ? 0 : m
  )
  function accountReading(t: Task) {
    const key = chapterKey(t.key)
    if (lookup.get(key)?.hasSets !== false) started.add(key)
    allowance.minutes -= t.minutes
    if (t.key.startsWith("part-")) partial.set(key, (partial.get(key) ?? 0) + t.minutes)
  }
  for (let d = 0; d < end; d++) {
    if (d % 7 === 0) {
      weekCapacity = sum(eligible.slice(d, d + 7))
      allowance = readingBudget(weekCapacity)
      started.clear()
      elapsed = 0
    }
    elapsed += eligible[d]
    const booked = entries.filter((e) => e.day === d)
    const readings = booked.filter(e => isReading(e.task))
    for (const e of readings) accountReading(e.task)
    if (d < today) continue
    if (booked.some((e) => e.task.mock)) continue
    const fresh = iso(d)
    let serial = 0
    const nextId = () => {
      while (ids.has(fresh + ":" + serial)) serial++
      return fresh + ":" + serial++
    }
    if (remaining(d) <= 7) {
      if (!booked.length && left[d] >= 15) {
        const light =
          remaining(d) === 2
            ? rest
            : input.reviews && d === today
              ? review
              : d % 2
                ? sectionPractice
                : input.practice.length
                  ? errors
                  : sectionPractice
        put(
          task(light, nextId(), Math.min(left[d], light === rest ? 15 : 30)),
          d
        )
      }
      continue
    }
    const reserve = prefs.reserve ? Math.round(caps[d] / 50) * 5 : 0
    let open = left[d] - reserve - (savedMinutes.get(d) ?? 0)
    // Moving a block is not a request to refill the same time.
    open -= sum(moves.filter((m) => m.day === fresh).map((m) => m.minutes))
    if (open < 15) continue
    const used = new Set(booked.map((e) => e.task.key))
    // Recall uses today's available minutes, not an extra assignment on top.
    // Keep mock days, exam breaks, and the last 15 minutes for the main block.
    if (d === today && input.recall) {
      const { count, recalled, retention } = input.recall
      const movedToday = moves.filter(m => m.day === fresh)
      if (open >= 20 && (count || recalled) && !used.has(cards.key) &&
          !movedToday.some(m => m.key === cards.key)) {
        const t = task(cards, nextId(), 5)
        if (count) t.title = "Review " + count + (count === 1 ? " flashcard" : " flashcards")
        put(t, d, d, !count)
        open -= t.minutes
      }
      const check = retention && lookup.get("retention-" + retention.slug)
      if (check && open >= 30 && ![...used, ...movedToday.map(m => m.key)].some(k => k.startsWith("retention-"))) {
        put(task(check, nextId(), 15), d)
        open -= 15
      }
    }
    if (
      d === today &&
      input.reviews > 0 &&
      !used.has(review.key) &&
      !moves.some((m) => m.key === review.key && m.day === fresh)
    ) {
      const m = Math.min(
        open,
        Math.min(40, Math.max(15, Math.ceil(input.reviews / 2) * 5))
      )
      put(task(review, nextId(), m), d)
      open -= m
    }
    // Spread introductions across available days. A long reading carries
    // forward before the next topic, without unlocking its graded practice.
    const topics = readings.filter(e => e.task.key.startsWith("chapter-") && !ahead.has(e.task.key))
      .map(e => e.task.key)
    let unfinished = readings.find(e => e.task.key.startsWith("part-"))?.task.key
    for (const key of topics) covered.set(key, d)
    const target = weekCapacity ? Math.max(1, Math.round(allowance.topics * elapsed / weekCapacity)) : 0
    // Allow a whole short lesson on a short day; the weekly budget still
    // reserves practice time. Never strand a chapter on a 15-minute schedule.
    let room = Math.max(30, Math.floor(caps[d] * 0.7 / 5) * 5) - sum(readings.map(e => e.task.minutes))
    while (remaining(d) > 14 && unread.length && open >= 15) {
      const chapter = unread[0]
      const key = chapter.key
      if (covered.has(key) || moves.some(m => m.key === key)) {
        unread.shift()
        continue
      }
      const part = partKey(key)
      if (used.has(part) || moves.some(m => m.key === part &&
        !entries.some(e => e.task.id === m.id && e.day < d))) break
      const intro = chapter.hasSets === false
      if (!intro && !started.has(key) && started.size >= target) break
      const full = chapter.studyMinutes ?? (intro ? 15 : 60)
      const needed = Math.max(15, Math.min(chapter.remainingMinutes ?? full, full - (partial.get(key) ?? 0)))
      let minutes = Math.min(needed, room, allowance.minutes, 120, open)
      if (minutes < needed && needed >= 30) minutes = Math.min(minutes, needed - 15)
      if (minutes < 15) break
      const recap = open - minutes < 15 ? open - minutes : 0
      if (recap && (open > room || open > allowance.minutes || minutes < needed)) {
        minutes = open - 15
        if (minutes < 15) break
      }
      const block = task(minutes === needed ? chapter : lookup.get(part)!, nextId(), minutes)
      if (recap && minutes === needed) {
        minutes = open
        block.minutes = minutes
        block.steps.push("Use the last " + recap + " minutes to recall the main idea without notes.")
      }
      put(block, d)
      accountReading(block)
      room -= minutes
      open -= minutes
      if (chapter.section !== "General") load[chapter.section] += minutes
      if (minutes < needed) {
        unfinished = part
        break
      }
      unread.shift()
      // A lesson introduced by this schedule is ready for practice.
      ahead.delete(key)
      covered.set(key, d)
      topics.push(key)
    }
    const topic = topics.find(key => practice.has(key))

    const focusTopics = [...covered.keys()]
      .filter(key => practice.has(key) && !ahead.has(key))
      .sort((a, b) => {
        const last = (key: string) => practiced.get(practice.get(key)!.key) ?? -Infinity
        const tier = (key: string) =>
          topics.includes(key) ? 0 : d - last(key) < 2 ? 4 : revisit.has(key) ? 1 :
            weakChapters.has(key) || officialNeeds.has(key) ? 2 : 3
        return tier(a) - tier(b) || last(a) - last(b) || covered.get(b)! - covered.get(a)!
      })
      .map(key => practice.get(key)!)
      .filter(item => !used.has(item.key) && !moves.some(m => m.key === item.key && m.day === fresh))

    // Allow a gap between solving and reworking the same topic on long days.
    const correction = topic && open >= 135 && focusTopics.includes(practice.get(topic)!)
      ? corrections.get(topic) : undefined
    const redo = correction && !used.has(correction.key) &&
      !moves.some(m => m.key === correction.key && m.day === fresh)
    if (redo) open -= 20
    let newSets = topics.filter(key => focusTopics.includes(practice.get(key)!)).length
    const example = unfinished && lookup.get(unfinished.replace(/^part-/, "examples-"))
    if (example && !used.has(example.key) && !moves.some(m => m.key === example.key && m.day === fresh)) {
      focusTopics.splice(newSets, 0, example)
      newSets++
    }
    const n = Math.max(Math.ceil(open / 65), Math.min(newSets, Math.floor(open / 15)))
    for (let i = 0; open >= 15 && i < n; i++) {
      const minutes = Math.floor(open / (n - i) / 5) * 5
      const section = [...allSections].sort(
        (a, b) => load[a] / weight[a] - load[b] / weight[b]
      )[0]
      const drill = drills
        .filter((t) => !used.has(t.key))
        .sort((a, b) => {
          const rank = (x: Lesson) =>
            (x.section === section ? 0 : 10) + (usage.get(x.key) ?? 0)
          return rank(a) - rank(b)
        })[0]
      let item: Lesson | undefined
      if (i < newSets || i % 2 === 0) item = focusTopics.shift()
      if (item) practiced.set(item.key, d)
      if (!item && i <= 1 && focus.length && (d === today || d % 2 === 0))
        item = focus[Math.floor((d - today + 1) / 2) % focus.length]
      if (!item && index % 5 === 4) item = mixed
      if (!item || used.has(item.key)) item = drill ?? mixed
      used.add(item.key)
      usage.set(item.key, (usage.get(item.key) ?? 0) + 1)
      if (item.section !== "General") load[item.section] += minutes
      put(task(item, nextId(), minutes), d)
      open -= minutes
      index++
    }
    if (redo) put(task(correction, nextId(), 20), d)
  }
  entries.sort((a, b) => a.day - b.day || Number(b.done) - Number(a.done))
  // Match a saved run only once, and only to its exact drill on that day.
  const runs = [...input.practice]
  for (const e of entries) {
    if (e.day > today || !e.task.key.startsWith("drill-")) continue
    const match = runs.findIndex(
      (run) =>
        run.day === iso(e.day) &&
        run.count > 0 &&
        "drill-" + run.slug === e.task.key
    )
    if (match !== -1) {
      runs.splice(match, 1)
      e.confirmed = true
      e.done = true
    }
  }
  function phase(w: number) {
    const left = remaining(w === 0 ? today : 7 * w)
    if (!w) return title
    if (left <= 7) return "Final review and rest"
    if (entries.some((e) => e.task.mock && Math.floor(e.day / 7) === w))
      return "Full mock and review"
    if (left <= 14) return "Timed sections and error review"
    if (!official.length && w === 1)
      return "Review your baseline and set priorities"
    return w % 2
      ? "Timed practice and error review"
      : "Mixed practice across sections"
  }
  return { ...cal, caps, entries, waiting, warnings, roadmap, phase, reason }
}

export function checkIn(
  prefs: Preferences,
  entries: Entry[],
  day: string,
  status: CheckIn["status"],
  skipDay = false
): Preferences {
  const changes = entries.map(
    ({ task: t }): CheckIn => ({
      id: t.id,
      key: t.key,
      day,
      minutes: t.minutes,
      status,
    })
  )
  const cutoff = new Date(Date.parse(day) - 35 * MS_PER_DAY)
    .toISOString()
    .slice(0, 10)
  return {
    ...prefs,
    off: [
      ...prefs.off.filter((d) => d >= day && d !== day),
      ...(skipDay ? [day] : []),
    ],
    records: [
      ...prefs.records.filter(
        (r) =>
          (r.day >= cutoff || r.status === "move") &&
          !changes.some((c) => c.id === r.id)
      ),
      ...changes,
    ],
  }
}

const drillTips: Record<string, [string, string]> = {
  "drill-rates-work": [
    "Watch for adding times instead of rates.",
    "Start with the fraction of one job each person completes in an hour.",
  ],
  "drill-graphics-interpretation": [
    "Watch for a mismatch between the scale and the requested units.",
    "Note the units and scale on both axes. Estimate the result before calculating it.",
  ],
  "drill-reading-comprehension": [
    "Watch for a plausible claim the text never establishes.",
    "Locate a sentence that supports the answer, then check how strong the claim is.",
  ],
  "drill-ratios-percents": [
    "Watch for reusing the original base after a change.",
    "Identify what represents 100 percent at each step.",
  ],
  "drill-multi-source-reasoning": [
    "Watch for comparing two different groups or periods.",
    "Write down the date and population in each source before comparing figures.",
  ],
  "drill-critical-reasoning": [
    "Watch for a choice that repeats the conclusion without new evidence.",
    "Name another explanation that could produce the same observation.",
  ],
  "drill-statistics-probability": [
    "Watch for giving two unequal groups the same weight.",
    "Convert each group’s average to a total and check the combined group size.",
  ],
  "drill-data-sufficiency": [
    "Watch for carrying a fact from the first statement into the second.",
    "Look for different possible answers before solving for the exact value.",
  ],
  "drill-number-properties": [
    "Watch for forgetting a repeated factor.",
    "Write the relevant prime factors before choosing a method.",
  ],
}
