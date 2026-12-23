"use client"

import Link from "next/link"
import { useMemo, useState, useSyncExternalStore } from "react"
import {
  ArrowRight,
  BookOpen,
  Lock,
  Target,
  Check,
  RotateCcw,
  AlertTriangle,
  History,
  ListFilter,
  Search,
} from "lucide-react"
import type { PracticeChapterGroup, PracticeTest } from "@/lib/content"
import type { ChapterAttempt } from "@/lib/practice-history"
import { practiceContinuation, practiceResumeStorageKey, type PracticeContinuation } from "@/lib/practice-resume"

type Section = "Quant" | "Verbal" | "DI"

export interface PracticeRecommendation {
  slug: string
  topic: string
  subskill: string
  section: Section
  misses: number
}

const EYEBROW = "text-xs font-semibold text-[#C9A84C]"

const SECTION_ACCENT: Record<Section, string> = {
  Quant: "#5FA8FF",
  Verbal: "#B088FF",
  DI: "#3ECF8E",
}

function watchCheckpoint(notify: () => void) {
  window.addEventListener("storage", notify)
  window.addEventListener("pageshow", notify)
  return () => {
    window.removeEventListener("storage", notify)
    window.removeEventListener("pageshow", notify)
  }
}

function readCheckpoint(userId: string) {
  try {
    return userId ? window.localStorage.getItem(practiceResumeStorageKey(userId)) : null
  } catch {
    return null
  }
}

function continuationTitle(
  active: PracticeContinuation | null,
  chapterGroups: PracticeChapterGroup[],
  topics: { slug: string; topic: string }[],
  lockTestsBeyond: number | null,
) {
  if (!active) return null
  if (active.slug === "custom") return active.title
  for (const chapter of chapterGroups) {
    const index = chapter.tests.findIndex(test => test.id === active.slug)
    if (index === -1) continue
    if (lockTestsBeyond !== null && index >= lockTestsBeyond) return null
    return `${chapter.chapterTitle} · ${chapter.tests[index].label}`
  }
  return topics.find(topic => topic.slug === active.slug)?.topic ?? null
}

export default function PracticeClient({
  userId = "",
  active = null,
  topics = [],
  historyIncomplete = false,
  stateUnavailable = false,
  chapterGroups,
  recommendations = [],
  targetScore = null,
  lockTestsBeyond = null,
  attemptsBySlug = {},
}: {
  userId?: string
  active?: PracticeContinuation | null
  topics?: { slug: string; topic: string }[]
  historyIncomplete?: boolean
  stateUnavailable?: boolean
  chapterGroups: PracticeChapterGroup[]
  recommendations?: PracticeRecommendation[]
  targetScore?: number | null
  /** Lock per-chapter tests whose 1-based index exceeds this number (free
   *  accounts when the paywall is on). null = no locking. */
  lockTestsBeyond?: number | null
  /** test.id -> latest attempt summary; drives the "Review" state + last score. */
  attemptsBySlug?: Record<string, ChapterAttempt>
}) {
  const raw = useSyncExternalStore(watchCheckpoint, () => readCheckpoint(userId), () => null)
  const local = useMemo(() => practiceContinuation(raw, userId), [raw, userId])
  const latest = local && (!active || local.updatedAt >= active.updatedAt) ? local : active
  const title = continuationTitle(latest, chapterGroups, topics, lockTestsBeyond)
  const resume = title ? latest : null
  const topRec = recommendations[0] ?? null
  const primaryHref = resume?.href ?? (topRec ? `/practice/session/${topRec.slug}` : "/test-builder")
  const [section, setSection] = useState<Section | "All">("All")
  const [query, setQuery] = useState("")
  const words = query.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)
  const groups = chapterGroups.filter(group => {
    if (section !== "All" && section !== group.section) return false
    const search = `${group.chapterTitle} ${group.chapterSlug} ${group.section === "DI" ? "Data Insights" : group.section}`.toLowerCase().replaceAll("&", "and")
    return words.every(word => search.includes(word))
  })
  const tests = groups.flatMap(group => group.tests)
  const totalQuestions = tests.reduce((sum, test) => sum + test.count, 0)

  return (
    <div className="max-w-6xl mx-auto space-y-8">
      <section className="space-y-4 border-b border-white/10 pb-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0 flex-1 basis-80">
            {(resume || topRec) && (
              <p className={EYEBROW + " mb-2"}>
                {resume ? (resume.isReplay ? "Redo missed · In progress" : "Practice · In progress") : "Recommended practice"}
              </p>
            )}
            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#F0F0F0] leading-tight break-words">
              {title ?? topRec?.subskill ?? "Practice"}
            </h1>
            {resume && (
              <p className="mt-2 text-sm text-[#C0C0C0] tabular-nums">
                Question {resume.position} of {resume.total} · {resume.answered} answered
              </p>
            )}
          </div>
          <Link href={primaryHref} prefetch={false}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-[#C9A84C] px-5 text-sm font-semibold text-[#0A0A0A] hover:bg-[#DFBD60] max-sm:w-full">
            {resume ? "Resume practice" : topRec ? "Start drill" : "Build a custom set"}
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        </div>
        <nav aria-label="Practice tools" className="flex flex-wrap gap-x-6 gap-y-1 text-[13px] font-medium text-[#D5D3CF]">
          {(resume || topRec) && (
            <Link href="/test-builder" className="inline-flex items-center gap-2 min-h-10 hover:text-[#C9A84C]">
              <ListFilter className="size-4" aria-hidden /> Build a custom set
            </Link>
          )}
          <Link href="/review" className="inline-flex items-center gap-2 min-h-10 hover:text-[#C9A84C]">
            <BookOpen className="size-4" aria-hidden /> Review queue
          </Link>
          <Link href="/practice/history" className="inline-flex items-center gap-2 min-h-10 hover:text-[#C9A84C]">
            <History className="size-4" aria-hidden /> Session history
          </Link>
        </nav>
        <div className="flex items-start gap-2 text-[13px] leading-5 text-[#A6A299]">
          <Target className="mt-0.5 size-4 shrink-0 text-[#C9A84C]" aria-hidden />
          <p>
            {targetScore !== null ? (
              <><span className="font-semibold text-[#C9A84C]">Goal {targetScore}</span> · Track your score with official practice exams.</>
            ) : (
              <><Link href="/dashboard" className="underline underline-offset-2 hover:text-[#C9A84C]">Set a score goal</Link> on your dashboard.</>
            )}{" "}
            Chapter test accuracy is not a GMAT score prediction.
          </p>
        </div>
      </section>

      {(historyIncomplete || stateUnavailable) && (
        <div role="status" className="flex items-center flex-wrap gap-3 text-sm text-[#E8C97A]">
          <AlertTriangle className="size-4" aria-hidden />
          <p className="flex-1 min-w-40">
            {historyIncomplete && "Some previous test results could not be loaded. "}
            {stateUnavailable && "We couldn't check for a saved set on your account."}
          </p>
          <button type="button" onClick={() => window.location.reload()} className="inline-flex items-center gap-2 py-2 underline underline-offset-4">
            <RotateCcw className="size-4" aria-hidden /> Retry
          </button>
        </div>
      )}

      <section className="space-y-6" aria-labelledby="tests-heading">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="tests-heading" className="text-lg font-semibold text-[#F0F0F0]">Practice by chapter</h2>
          <p className="text-xs tabular-nums text-[#A6A299]" role="status">
            {groups.length} chapter{groups.length === 1 ? "" : "s"} · {tests.length} test{tests.length === 1 ? "" : "s"} · {totalQuestions} questions
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div role="group" aria-label="Filter by section" className="flex items-center gap-1 max-sm:w-full">
            {(["All", "Quant", "Verbal", "DI"] as const).map(value => (
              <button key={value} type="button" aria-pressed={section === value}
                onClick={() => setSection(value)}
                className="min-h-11 flex-1 whitespace-nowrap border-b-2 border-transparent px-2 sm:px-4 text-[13px] font-medium text-[#B5B2AC] hover:text-white aria-pressed:border-[#C9A84C] aria-pressed:text-[#E2C66F]">
                {value === "DI" ? "Data Insights" : value}
              </button>
            ))}
          </div>
          <label className="flex min-h-11 w-full sm:w-72 gap-2 items-center rounded-md border border-white/15 bg-[#101010] px-3 focus-within:border-[#C9A84C]">
            <Search className="size-4 shrink-0 text-[#A6A299]" aria-hidden />
            <input type="search" aria-label="Search chapters" placeholder="Search chapters" value={query}
              onChange={event => setQuery(event.target.value)}
              className="w-full min-w-0 bg-transparent text-base sm:text-sm text-[#F0F0F0] placeholder:text-[#A6A299] outline-none" />
          </label>
        </div>
        {groups.length === 0 && (
          <p className="py-6 text-sm text-[#C0C0C0]">
            {chapterGroups.length === 0 ? "No practice tests published yet." : (
              <>No matching chapters.{" "}
                <button type="button" className="text-[#E2C66F] underline underline-offset-4"
                  onClick={() => { setQuery(""); setSection("All") }}>Clear filters</button>
              </>
            )}
          </p>
        )}
        {/* Keep the guided reading order, including chapters with in-reader practice only. */}
        <div className="space-y-7">
          {groups.map(group => (
            <ChapterBlock
              key={group.chapterSlug}
              group={group}
              lockTestsBeyond={lockTestsBeyond}
              attemptsBySlug={attemptsBySlug}
              historyIncomplete={historyIncomplete}
              activeSlug={resume?.slug}
            />
          ))}
        </div>
      </section>
    </div>
  )
}

/**
 * One chapter: a heading line (title + test/question counts) followed by its
 * short test rows. Chapters with no question bank yet (RC, MSR) show a muted
 * "coming soon" row so the practice list reads as the full syllabus.
 */
function ChapterBlock({
  group,
  lockTestsBeyond,
  attemptsBySlug,
  historyIncomplete,
  activeSlug,
}: {
  group: PracticeChapterGroup
  lockTestsBeyond: number | null
  attemptsBySlug: Record<string, ChapterAttempt>
  historyIncomplete: boolean
  activeSlug?: string
}) {
  const totalQ = group.tests.reduce((s, t) => s + t.count, 0)
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 pb-2.5 border-b border-white/[0.08]">
        <div className="min-w-0">
          <p
            className="text-[10px] font-semibold uppercase tracking-[0.18em] mb-0.5"
            style={{ color: SECTION_ACCENT[group.section] }}
          >
            {group.section === "DI" ? "Data Insights" : group.section}
          </p>
          <h3 className="font-display text-lg sm:text-xl font-semibold text-[#F0F0F0] tracking-tight">
            {group.chapterTitle}
          </h3>
        </div>
        <span className="text-[12px] text-[#A6A299] tabular-nums flex-shrink-0">
          {group.comingSoon
            ? "No standalone test"
            : `${group.tests.length} test${group.tests.length === 1 ? "" : "s"} · ${totalQ} Q`}
        </span>
      </div>
      {group.comingSoon ? (
        <div
          className="mt-3 flex items-center gap-2 px-4 py-3 rounded-xl border border-dashed text-[12px]"
          style={{ borderColor: "rgba(255,255,255,0.06)", color: "#888888" }}
        >
          <BookOpen className="w-3.5 h-3.5 flex-shrink-0" aria-hidden />
          <Link href={`/chapters/${group.chapterSlug}`} className="underline underline-offset-4 hover:text-[#F0F0F0]">
            Continue in the chapter
          </Link>
        </div>
      ) : (
        <div className="mt-3 space-y-2.5">
          {group.tests.map((test, i) => (
            <ChapterTestRow
              key={test.id}
              test={test}
              accent={SECTION_ACCENT[group.section]}
              locked={lockTestsBeyond !== null && i + 1 > lockTestsBeyond}
              attempt={attemptsBySlug[test.id] ?? null}
              historyIncomplete={historyIncomplete}
              inProgress={activeSlug === test.id}
            />
          ))}
        </div>
      )}
    </div>
  )
}

/**
 * The main link opens the saved result when one exists. Keep retakes
 * separate so looking up an answer never starts an attempt.
 */
function ChapterTestRow({
  test,
  accent,
  locked = false,
  attempt = null,
  historyIncomplete,
  inProgress,
}: {
  test: PracticeTest
  /** The chapter's section accent colour (Quant blue / Verbal purple / DI green). */
  accent: string
  /** Paid test the free account can't run yet — links to /pricing. */
  locked?: boolean
  /** Latest attempt on this test, or null if never run. Drives the "Review"
   *  CTA + last-score badge (beta feedback). */
  attempt?: ChapterAttempt | null
  historyIncomplete: boolean
  inProgress: boolean
}) {
  const { easy, medium, hard } = test.difficultyMix
  const pills: Array<{ label: string; count: number; color: string }> = []
  if (easy > 0) pills.push({ label: "Easy", count: easy, color: "#3ECF8E" })
  if (medium > 0) pills.push({ label: "Med", count: medium, color: "#C9A84C" })
  if (hard > 0) pills.push({ label: "Hard", count: hard, color: "#FF8A65" })
  const testNumber = test.label.replace(/\D+/g, "") || "1"
  // A locked test never counts as "attempted" (it can't have been run).
  const lastAttempt = locked ? null : attempt
  // A stored attempt's total can disagree with the CURRENT test size: content
  // edits recompose the tests under the same positional slugs (the pool is
  // re-dealt), and early exits record only the answered count. Comparing a
  // stale fraction against today's composition produced "6 questions, last
  // 8/8" — so when the totals disagree, show the historical score as a
  // percentage rather than presenting it as a result on today's deck.
  const staleTotal =
    lastAttempt !== null && lastAttempt.lastTotal !== test.count
  const lastScoreLabel = lastAttempt
    ? staleTotal
      ? `${Math.round((100 * lastAttempt.lastCorrect) / Math.max(1, lastAttempt.lastTotal))}%`
      : `${lastAttempt.lastCorrect}/${lastAttempt.lastTotal}`
    : null
  const runHref = `/practice/session/${test.id}`
  const action = inProgress ? "Resume" : historyIncomplete ? "Open" : "Start"
  return (
    <div className="flex flex-wrap items-stretch gap-2">
      <Link
        href={locked ? "/pricing" : lastAttempt ? `/practice/history/${lastAttempt.sessionId}` : runHref}
        aria-label={
          locked
            ? `${test.label} — locked, see plans to unlock`
            : lastAttempt
              ? `Review ${test.label} — last score ${lastScoreLabel}`
              : `${action} ${test.label} · ${test.count} questions`
        }
        className={
          "group flex min-w-0 flex-1 basis-80 items-center justify-between gap-4 px-4 sm:px-5 py-4 rounded-lg border border-white/[0.06] bg-[#0D0D0D] transition-colors hover:border-white/[0.14] hover:bg-[#111111]" +
          (locked ? " opacity-70 hover:opacity-100" : "")
        }
      >
        <div className="flex items-center gap-x-3.5 gap-y-1.5 min-w-0 flex-wrap">
          <span
            className="hidden sm:inline-flex items-center justify-center w-10 h-10 rounded-lg font-display text-[16px] font-semibold flex-shrink-0"
            style={{
              backgroundColor: locked
                ? "rgba(255,255,255,0.04)"
                : lastAttempt
                  ? "rgba(62,207,142,0.12)"
                  : accent + "1A",
              color: locked ? "#888888" : lastAttempt ? "#3ECF8E" : accent,
            }}
            aria-hidden
          >
            {locked ? (
              <Lock className="w-4 h-4" />
            ) : lastAttempt ? (
              <Check className="w-5 h-5" />
            ) : (
              testNumber
            )}
          </span>
          <span className="text-[15px] font-semibold text-[#F0F0F0]">
            {test.label}
          </span>
          <span className="text-[13px] text-[#888888] tabular-nums">
            {test.count} questions
          </span>
          <span className="hidden md:flex items-center gap-1.5">
            {pills.map((p) => (
              <span
                key={p.label}
                className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[11px] font-semibold tabular-nums"
                style={{
                  backgroundColor: "rgba(255,255,255,0.04)",
                  color: "rgba(192,192,192,0.85)",
                }}
              >
                <span
                  className="w-1.5 h-1.5 rounded-full"
                  style={{ backgroundColor: p.color }}
                  aria-hidden
                />
                {p.count} {p.label}
              </span>
            ))}
          </span>
          {lastAttempt ? (
            <span
              className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[12px] font-semibold tabular-nums"
              style={{
                backgroundColor: "rgba(255,255,255,0.05)",
                color: "rgba(192,192,192,0.9)",
              }}
            >
              <Target className="w-3 h-3" aria-hidden />
              last {lastScoreLabel}
            </span>
          ) : null}
        </div>
        <span
          className="inline-flex items-center gap-1.5 text-[12px] uppercase tracking-[0.18em] font-semibold flex-shrink-0 transition-colors"
          style={{ color: locked ? "#A6A299" : accent }}
        >
          {locked ? (
            <>
              Unlock
              <Lock className="w-3.5 h-3.5" />
            </>
          ) : lastAttempt ? (
            <>
              Review
              <History className="w-3.5 h-3.5" aria-hidden />
            </>
          ) : (
            <>
              {action}
              <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
            </>
          )}
        </span>
      </Link>
      {lastAttempt && (
        <Link href={runHref} aria-label={`${inProgress ? "Resume" : "Retake"} ${test.label}`}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-white/10 px-4 text-[13px] font-semibold text-[#D0CCC0] hover:border-white/25 hover:text-white max-sm:w-full">
          {inProgress ? <ArrowRight className="size-4" aria-hidden /> : <RotateCcw className="size-4" aria-hidden />}
          {inProgress ? "Resume" : "Retake"}
        </Link>
      )}
    </div>
  )
}
