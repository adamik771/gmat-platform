import { sum, type Entry, type Task, type buildSchedule } from "./weekly-planner"
import type { Preferences } from "./planner-preferences"
import type { PracticeTarget } from "./practice-resume"

export interface StudyDay {
  owner: string
  date: string
  prefs: Preferences
  revision: string | null
  entries: Entry[]
  unfinished: PracticeTarget
  partial?: string
}

export function studyDay(
  owner: string,
  prefs: Preferences,
  revision: string | null,
  schedule: ReturnType<typeof buildSchedule>,
  unfinished: PracticeTarget = null
): StudyDay {
  const { today, iso, entries } = schedule
  return { owner, date: iso(today), prefs, revision, unfinished, entries: entries.filter(e => e.day === today) }
}

// There is one resume slot. Don't automatically start a different drill over it.
export function needsResume(task: Task, unfinished: string | null) {
  if (!unfinished || task.href === unfinished) return false
  return task.href.startsWith("/practice/session/") || task.href === "/test-builder" || task.href === "/review"
}

export function sessionStatus(entries: Entry[]) {
  const remaining = entries.filter(e => !e.done)
  return {
    remaining,
    completed: entries.length - remaining.length,
    minutes: sum(remaining.map(e => e.task.minutes)),
    finished: entries.length > 0 && !remaining.length,
  }
}

// Preserve dependencies: don't skip a reading block to squeeze in its test.
// The shorter last block is for navigation only, never a weekly check-in.
export function fitSession(day: StudyDay, budget: number): StudyDay {
  let left = Number.isInteger(budget) && budget >= 5 && budget <= 240 ? budget : 0
  const entries: Entry[] = []
  const open = day.entries.filter(e => !e.done)
  // A due recall check is independent of today's cards. Keep it whole when
  // doing cards first would leave too little time for the check.
  if (open[0]?.task.key === "cards" && open[1]?.task.key.startsWith("retention-") &&
      left >= open[1].task.minutes && left < open[0].task.minutes + open[1].task.minutes) {
    open.shift()
  }
  for (const entry of open) {
    const t = entry.task
    if (left >= t.minutes) {
      entries.push(entry)
      left -= t.minutes
      if (t.mock) break
    } else if (left >= 5 && !t.mock && /^(chapter-|part-|review$|examples-)/.test(t.key)) {
      entries.push({ ...entry, task: { ...t, minutes: left, mode: "Partial block",
        topicPractice: false, steps: ["Stop at a natural break. Leave the full block open for later."] } })
      return { ...day, entries, partial: t.id }
    } else if (t.key.startsWith("retention-") && left >= 5) {
      continue
    } else break
  }
  return { ...day, entries }
}

// A session may continue from the queue to a drill, but should never
// follow the learner to unrelated chapters or into a live mock exam.
export function sessionMatches(task: Task, path: string, results: boolean) {
  const target = task.href.split(/[?#]/)[0]
  if (path.startsWith("/practice/session/")) {
    return results && (["/practice", "/test-builder", "/error-log", "/review"].includes(target) || path === target)
  }
  if (path.startsWith("/review/")) return results && target === "/review"
  return target === path
}
