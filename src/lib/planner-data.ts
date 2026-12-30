import { chapterStudyMinutes, getAllChapters, getAllQuestions, getQuestionSets, getPracticeChapterGroups } from "./content"
import type { SupabaseClient, User } from "@supabase/supabase-js"
import { loadPracticeExposure } from "./practice-exposure-data"
import { chapterRetention } from "./retention"
import { studentPace, officialKey, latestSet } from "./study-signals"
import { deckPlan } from "./chapter-recall"
import { practiceTarget } from "./practice-resume"
import { guidedPathFor } from "./guided-path"
import { parseOfficialExamEntries } from "./official-exams"
import { defaultPreferences, readSavedPlan, validDay } from "./planner-preferences"
import { normalizeWeeklyHoursTarget } from "./study-hours"
import { localDayIso } from "./utils"
import type { StudyPlanOutput } from "./study-plan-engine"
import type { UserState } from "./user-state-keys"
import type { Lesson, PlannerInput } from "./weekly-planner"

type PracticeRow = { slug: string; created_at: string; total_questions: number }

// One history scan for both topic accuracy and fresh-question retention.
export async function studyHistory(supabase: SupabaseClient, user: User, state: UserState) {
  const history = await loadPracticeExposure(supabase, user, state, false)
  if (history.errored) return null
  const bank = new Map(getAllQuestions().map(q => [q.id, q]))
  return {
    rows: history.rows.slice(-5000),
    retention: chapterRetention(history.rows, history.outside.keys(), getPracticeChapterGroups(), bank),
  }
}

// Both screens use the same local day, history window and guided prerequisites.
// Reuse the dashboard's existing reads instead of querying a second time.
export function plannerData(
  owner: string,
  state: UserState,
  metadata: { exam_date?: unknown; target_score?: unknown; onboarding?: { weeklyHours?: unknown } },
  signals: StudyPlanOutput,
  sessions: PracticeRow[],
  tz?: string,
  now = Date.now()
) {
  const saved = readSavedPlan(state.weekly_planner)
  if (state.weekly_planner != null && !saved) return null
  const officialEntries = parseOfficialExamEntries(state)
  if (Array.isArray(state.official_exam_scores) && state.official_exam_scores.length && !officialEntries.length) return null
  const officialBaseline = officialEntries.filter(e => (e.attemptNumber ?? 1) === 1)
    .sort((a,b) => b.date.localeCompare(a.date))[0]?.total ?? null
  const { exam_date: examDate, target_score: target } = metadata
  const targetScore = typeof target === "number" && Number.isInteger(target) ? target : null
  const todayIso = localDayIso(new Date(now), tz)
  const pathChapters = getAllChapters()
  const pace = studentPace(state, pathChapters)
  const readProgress = (state.chapter_progress ?? {}) as Record<string, unknown>
  const path = guidedPathFor(pathChapters, readProgress)
  const { count, retention, recalled } = deckPlan(state, now, tz)
  const bank = new Map(getAllQuestions().map(q => [q.id, q]))
  const { readingQueue, read, eligible } = path
  const curriculum: Lesson[] = [...readingQueue, ...pathChapters.filter(ch => read.has(ch.slug))].map(ch => {
    const pretest = ch.sections.flatMap(s => s.pretestQuestionIds)
      .map(id => bank.get(id)).filter(q => q && !q.twoPartColumns && q.options.length)
    const progress = readProgress[ch.slug] as {
      sectionsRead?: Record<string, boolean>
      questions?: Record<string,{submitted?:boolean;selected?:number;skipped?:boolean}>
    } | undefined
    const submitted = pretest.filter(q => q && progress?.questions?.[q.id]?.submitted)
    const passed = pretest.length >= 2 && pretest.every(q => {
      if (!q) return false
      const answer = progress?.questions?.[q.id]
      return answer?.submitted && !answer.skipped && answer.selected === q.correctAnswer
    })
    return {
      key: "chapter-"+ch.slug, title: ch.title, section: ch.section, read: read.has(ch.slug),
      ahead: !eligible.has(ch.slug),
      studyMinutes: chapterStudyMinutes(ch.sections, undefined, pace[ch.section]),
      remainingMinutes: chapterStudyMinutes(ch.sections, progress, pace[ch.section]),
      lastOfficial: latestSet(state[officialKey(ch.slug)], now),
      href: "/chapters/"+ch.slug,
      resumeSection: ch.sections.some(s => progress?.sectionsRead?.[s.id])
        ? ch.sections.find(s => s.type === "reading" && !progress?.sectionsRead?.[s.id])?.id
        : undefined,
      hasSets: ch.problemSets.some(set => set.questionIds.length > 0),
      pretest: pretest.length < 2 ? undefined : passed ? "passed" :
        submitted.length === pretest.length ? "attempted" : "ready",
    }
  })
  const practice = sessions.slice(0, 500).map(r => ({
    day: localDayIso(new Date(r.created_at), tz), count: Number(r.total_questions), slug: String(r.slug),
  }))
  const input: PlannerInput = {
    todayIso, examDate: validDay(examDate) ? examDate : null, target: targetScore, baseline: officialBaseline,
    mockCount: new Set(practice.filter(r=>r.slug.startsWith("mock-")).map(r=>r.day)).size,
    recall: { count, retention, recalled },
    pace, retentionScores: signals.retention,
    official: officialEntries, weak: signals.weakAreas, reviews: signals.reviewDueCount,
    chapters: curriculum, practice: practice.filter(r => r.day >= new Date(Date.parse(todayIso)-7*86400000).toISOString().slice(0,10)),
    drills: getQuestionSets().map(set => ({
      key: "drill-"+set.slug, section: set.section, title: set.topic, href: "/practice/session/"+set.slug,
    })),
  }
  return {
    input,
    initial: saved ?? defaultPreferences(normalizeWeeklyHoursTarget(metadata.onboarding?.weeklyHours)),
    revision: saved?.revision ?? null,
    unfinished: practiceTarget(state.active_practice, owner, now),
  }
}
