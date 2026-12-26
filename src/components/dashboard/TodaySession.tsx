"use client"

import { createContext, useContext, useRef, useState, type ReactNode } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { ArrowRight, Check, ChevronDown, Clock, ExternalLink, Pause } from "lucide-react"
import { checkIn, time } from "@/lib/weekly-planner"
import { fitSession, needsResume, sessionMatches, sessionStatus, type StudyDay } from "@/lib/study-day"
import s from "./session.module.css"
import { OfficialPractice } from "./OfficialPractice"
import { usePracticeTarget, targetAfterCheckIn } from "@/components/shared/usePracticeCheckpoint"

const Session = createContext<{
  active: StudyDay | null
  begin: (day: StudyDay | null) => void
} | null>(null)

// Keep the running order in this tab, never in a second progress store.
// A fresh visit always derives the next task from the saved weekly plan.
export function StudySessionProvider({ owner, children }: { owner: string; children: ReactNode }) {
  const [running, begin] = useState<StudyDay | null>(null)
  const active = running?.owner === owner ? running : null
  return (
    <Session.Provider value={{ active, begin }}>
      <SessionControls />
      {children}
    </Session.Provider>
  )
}

export function TodaySession({ day, compact = false, goal }: {
  day: StudyDay
  compact?: boolean
  goal?: { answered: number; goal: number }
}) {
  const session = useContext(Session)
  const { completed, minutes, remaining, finished } = sessionStatus(day.entries)
  const Heading = compact ? "h1" : "h2"
  const first = remaining[0]?.task
  const unfinished = usePracticeTarget(day.owner, day.unfinished)
  const resume = first && unfinished && needsResume(first, unfinished.href) ? unfinished.href : null
  return (
    <section className={s.today} data-compact={compact || undefined} aria-label="Today's study session">
      <div className={s.intro} data-tour={compact && !first ? "rest" : undefined}>
        <div>
          <div className={s.meta}>
            <strong>Today’s session</strong>
            {first && <span><Clock size={14} />{time(minutes)} left</span>}
            {!!day.entries.length && <span>{completed} of {day.entries.length} blocks done</span>}
          </div>
          <Heading>{first?.title ?? (finished ? "Today’s plan is complete" : "No study blocks scheduled today")}</Heading>
          {first && <p>{first.mode} · {time(first.minutes)}. {first.why}</p>}
          {resume && <p>Finish your saved practice before starting this block.</p>}
          {goal && <small>{goal.answered} questions answered · Daily target: {goal.goal}</small>}
        </div>
        {resume ? (
          <Link className={s.primary} prefetch={false} href={resume} onNavigate={() => session?.begin(null)}
            data-tour={compact ? "resume" : undefined}>
            Resume practice <ArrowRight size={17} />
          </Link>
        ) : first && (
          <Link className={s.primary} prefetch={false} href={first.href}
            data-tour={compact ? (first.mock ? "exam" : completed ? "continue" : "start") : undefined}
            onNavigate={() => session?.begin(first.mock ? null : { ...day, unfinished })}>
            {first.mock ? "Open Exams" : completed ? "Continue studying" : "Start studying"} <ArrowRight size={17} />
          </Link>
        )}
        {!first && !compact && <Link className={s.link} href="/study-plan">Weekly plan <ArrowRight size={16} /></Link>}
      </div>
      {first && <TimeBox day={{ ...day, unfinished }} />}
      {!compact && !!day.entries.length && (
        <details className={s.list} open={day.entries.length <= 5 && !finished}>
          <summary>Session outline <ChevronDown size={16} /></summary>
          <ol>
            {day.entries.map(({ task, done }, i) => (
              <li key={task.id} aria-current={task === first ? "step" : undefined}>
                <span>{done ? <Check size={16} aria-label="Done" /> : i+1}</span>
                <span>{task.mode} · {task.title}</span>
                <span>{time(task.minutes)}</span>
              </li>
            ))}
          </ol>
          <Link className={s.link} href="/study-plan">Adjust in Study Plan <ArrowRight size={14} /></Link>
        </details>
      )}
    </section>
  )
}

function TimeBox({ day }: { day: StudyDay }) {
  const session = useContext(Session)
  const [choice, choose] = useState(30)
  const [custom, setCustom] = useState("")
  const budget = choice || Number(custom)
  const valid = Number.isInteger(budget) && budget >= 5 && budget <= 240
  const short = fitSession(day, budget)
  const { minutes, remaining } = sessionStatus(short.entries)
  const first = remaining[0]?.task
  const resume = first && day.unfinished && needsResume(first, day.unfinished.href) ? day.unfinished.href : null
  return (
    <details className={s.list}>
      <summary data-tour="time"><Clock size={15} />{valid ? "I have " + budget + " minutes" : "Set a time limit"} <ChevronDown size={16} /></summary>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
        {[15, 30, 45, 60, 0].map(n => (
          <button key={n} aria-pressed={n === choice} onClick={() => choose(n)}
            className="rounded-md border border-white/15 px-3 py-2 aria-pressed:border-[#e8c97a] aria-pressed:text-[#e8c97a]">
            {n ? n + " min" : "Custom"}
          </button>
        ))}
        {!choice && <input aria-label="Minutes available" className="w-32 rounded border border-white/20 bg-transparent p-2"
          type="number" min={5} max={240} placeholder="5 to 240" value={custom} onChange={e => setCustom(e.target.value)} />}
      </div>
      <ol>{remaining.map(({ task }, i) => (
        <li key={task.id}><span>{i + 1}</span><span>{task.mode} · {task.title}</span><span>{time(task.minutes)}</span></li>
      ))}</ol>
      {short.partial && <small>The partial block stays open in your weekly plan.</small>}
      {!valid ? <small>Enter 5 to 240 whole minutes.</small> : !first ?
        <small>The next block needs {time(day.entries.find(e => !e.done)!.task.minutes)} uninterrupted.</small>
        : <Link className={s.link} prefetch={false} href={resume ?? first.href}
            onNavigate={() => session?.begin(resume || first.mock ? null : short)}>
            {resume ? "Resume saved practice first" : first.mock ? "Open Exams" : "Start " + minutes + "-minute session"} <ArrowRight size={15} />
          </Link>}
    </details>
  )
}

export function OutsidePractice({ includeStarter = true }: { includeStarter?: boolean }) {
  return (
    <>
      {includeStarter && <a href="https://www.mba.com/exam-prep/gmat-official-starter-kit" target="_blank" rel="noopener noreferrer">
        Official Starter Kit <ExternalLink size={14} />
      </a>}
      <a href="https://gmatclub.com/forum/search.php?view=search_tags" target="_blank" rel="noopener noreferrer">
        GMAT Club filters <ExternalLink size={14} />
      </a>
    </>
  )
}

export function SessionControls({ results = false, anchor }: {
  results?: boolean
  anchor?: string
}) {
  const session = useContext(Session)
  const pathname = usePathname()
  const day = session?.active
  const current = day?.entries.find(e => !e.done)
  if (!session || !day || !current || !sessionMatches(current.task, pathname, results)) return null
  const targetAnchor = pathname.startsWith("/chapters/") ? current.task.href.split("#")[1] : undefined
  if (targetAnchor !== anchor) return null
  return <RunningBlock key={day.date + current.task.id} day={day} begin={session.begin} />
}

function RunningBlock({ day, begin }: { day: StudyDay; begin: (day: StudyDay | null) => void }) {
  const router = useRouter()
  const { remaining, completed } = sessionStatus(day.entries)
  const [entry, next] = remaining
  const t = entry.task
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const saving = useRef(false)
  async function finish() {
    if (day.partial === t.id) {
      begin(null)
      router.push("/study-plan")
      return
    }
    if (saving.current) return
    saving.current = true
    setBusy(true)
    setError("")
    const prefs = checkIn(day.prefs, [entry], day.date, "done")
    try {
      const response = await fetch("/api/study-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ owner: day.owner, today: day.date, revision: day.revision, plan: prefs }),
      })
      const result = await response.json()
      if (!response.ok || !result.revision) {
        setError(result.error || "Could not save this block. Check your plan before continuing.")
        return
      }
      const entries = day.entries.map(e => e === entry ? { ...e, done: true } : e)
      const prior = t.href === day.unfinished?.href ? null : day.unfinished
      const unfinished = targetAfterCheckIn(day.owner, prior)
      const proceed = next && !needsResume(next.task, unfinished?.href ?? null)
      begin(proceed ? { ...day, entries, prefs, unfinished, revision: result.revision } : null)
      router.push(proceed ? next.task.href : "/study-plan")
    } catch {
      setError("Save not confirmed. Check your plan before continuing.")
    } finally {
      saving.current = false
      setBusy(false)
    }
  }

  return (
    <section aria-label="Active study block" className={s.bar}
      data-embedded={t.href.startsWith("/chapters/") && t.href.includes("#")}>
      <div className={s.intro}>
        <div>
          <div className={s.meta}>
            <strong>Block {completed + 1} of {day.entries.length}</strong>
            <span>{t.mode} · {time(t.minutes)}</span>
          </div>
          <details>
            <summary>{t.title} <ChevronDown size={16} /></summary>
            <ol>{t.steps.map(step => <li key={step}>{step}</li>)}</ol>
          </details>
          {t.topicPractice && <div className={s.sources}><OutsidePractice includeStarter={!t.officialTopic} /></div>}
          {t.topicPractice && t.officialTopic && <details>
            <summary>Official set & log <ChevronDown size={16} /></summary>
            <OfficialPractice owner={day.owner} topic={t.officialTopic} minutes={t.minutes} />
          </details>}
          {next && <small>Next: {next.task.mode} · {next.task.title}</small>}
        </div>
        <div className={s.actions}>
          <button disabled={busy} title="Pause session" aria-label="Pause session" onClick={() => begin(null)}>
            <Pause size={16} />
          </button>
          <button disabled={busy} className={s.primary} onClick={finish}
            title={day.partial === t.id ? "Keep full block open" : "Check off this block in Study Plan only"}>
            {day.partial === t.id ? "Return to plan" : busy ? "Saving..." : next ? "Finish block & continue" : "Finish session"} <ArrowRight size={16} />
          </button>
        </div>
      </div>
      {error && <p role="alert">{error} <Link href="/study-plan">View plan</Link></p>}
    </section>
  )
}
