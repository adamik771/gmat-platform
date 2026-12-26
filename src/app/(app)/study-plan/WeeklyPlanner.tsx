"use client"

import { useMemo, useState, useRef, useEffect, type ReactNode } from "react"
import {
  ArrowRight,
  CalendarMinus,
  CalendarCheck2,
  Check,
  ChevronDown,
  ChevronRight,
  Clock3,
  Flag,
  SlidersHorizontal,
  Undo2,
  X,
  CircleCheck,
  ChevronLeft,
  CalendarRange,
  BookOpen,
  Timer,
  Layers,
  RefreshCw,
  Target,
  TriangleAlert,
  List,
} from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  buildSchedule,
  checkIn,
  sections,
  days,
  time,
  sum,
  type PlannerInput,
  type Entry,
} from "@/lib/weekly-planner"
import {
  resizeWeek,
  validDay,
  type Preferences,
  type CheckIn,
} from "@/lib/planner-preferences"
import c from "./planner.module.css"
import WeekCheckIn from "./WeekCheckIn"
import { needsResume, studyDay } from "@/lib/study-day"
import type { PracticeTarget } from "@/lib/practice-resume"
import { usePracticeTarget } from "@/components/shared/usePracticeCheckpoint"
import { TodaySession, OutsidePractice } from "@/components/dashboard/TodaySession"
import { OfficialPractice } from "@/components/dashboard/OfficialPractice"
import PlanInsights from "./PlanInsights"
import StudentTour from "@/components/shared/StudentTour"

const palette = ["#dabb6b", "#aea2db", "#85b5d9", "#75c8ab"]
const color = (e: Entry) => palette[sections.indexOf(e.task.section)]
const modes = {
  Flashcards: Layers,
  "Retention check": RefreshCw,
  Recall: RefreshCw,
  Reinforcement: BookOpen,
  "Chapter block": BookOpen,
  "Example practice": Target,
  "Topic practice": Target,
  "Error review": RefreshCw,
  "Timed set": Timer,
  "Full mock": Flag,
  Preparation: CalendarCheck2,
  Orientation: BookOpen,
}
type Panel = "adjust" | "why" | "gap" | Entry | null

function Dialog({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      aria-label={title}
      ref={ref}
      className={c.dialog}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div>
        <header>
          <strong>{title}</strong>
          <button
            aria-label="Close"
            title="Close"
            className={c.icon}
            onClick={close}
          >
            <X />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  )
}

type Props = {
  owner: string
  input: PlannerInput
  initial: Preferences
  revision: string | null
  unfinished: PracticeTarget
}
type Snapshot = { prefs: Preferences; examDate: string | null }

export default function WeeklyPlanner({
  owner,
  input,
  initial,
  revision,
  unfinished,
}: Props) {
  const router = useRouter()
  const [s, set] = useState<Snapshot>({
    prefs: initial,
    examDate: input.examDate,
  })
  const [version, setVersion] = useState(revision)
  const [undo, setUndo] = useState<Snapshot | null>(null)
  const [note, setNote] = useState("")
  const [error, setError] = useState("")
  const [pending, setPending] = useState(false)
  const posting = useRef(false)
  const [panel, setPanel] = useState<Panel>(null)
  const [week, setWeek] = useState(0)
  const [road, setRoad] = useState(false)
  const [expanded, setExpanded] = useState<number[]>([])
  const [slots, setSlots] = useState(initial.slots)
  const [reserve, setReserve] = useState(initial.reserve)
  const [exam, setExam] = useState("")
  const close = () => setPanel(null)
  const adjust = () => {
    setSlots(s.prefs.slots)
    setExam(s.examDate ?? "")
    setReserve(s.prefs.reserve)
    setPanel("adjust")
  }
  const schedule = useMemo(
    () => buildSchedule({ ...input, examDate: s.examDate }, s.prefs),
    [input, s]
  )
  const {
    entries,
    waiting,
    warnings,
    today,
    iso,
    date,
    caps,
    weekDays,
    phase,
    weeks,
    end,
    reason,
    roadmap,
  } = schedule
  const deadline =
    schedule.exam !== null && schedule.exam >= today ? schedule.exam : null
  const span = (w: number) =>
    date(w * 7) + " – " + date(Math.max(w * 7, Math.min(w * 7 + 6, end - 1)))
  const valid =
    !exam || exam === s.examDate || (validDay(exam) && exam >= input.todayIso)
  const draft =
    valid && panel === "adjust"
      ? buildSchedule(
          { ...input, examDate: exam || null },
          { ...s.prefs, slots, reserve }
        )
      : null
  const confirmed = s.prefs.week?.monday === iso(0)
  const busy = s.prefs.off.includes(input.todayIso)
  const ids = weekDays(week)
  const view = entries.filter((e) => ids.includes(e.day))
  const duration = (list: Entry[]) => sum(list.map((e) => e.task.minutes))
  const byDay = (day: number) => view.filter((e) => e.day === day)
  const load = duration(view)
  const done = view.filter((e) => e.done).length
  const budget = sum(ids.map((d) => caps[d]))
  const upcoming = view.find((e) => !e.done)
  const session = studyDay(owner, s.prefs, version, schedule, unfinished)
  const checkpoint = usePracticeTarget(owner, unfinished)
  const milestone = entries.find((e) => e.task.mock)
  const left = deadline === null ? null : deadline - today
  const openWeek = (w: number) => {
    setRoad(false)
    setWeek(w)
    document.getElementById("main-content")?.scrollTo({ top: 0 })
  }
  async function save(next: Snapshot, message: string, undoing = false) {
    if (posting.current) return
    posting.current = true
    setPending(true)
    setError("")
    setNote("")
    close()
    try {
      const changed = next.examDate !== s.examDate
      const response = await fetch("/api/study-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          owner,
          revision: version,
          today: input.todayIso,
          plan: next.prefs,
          ...(changed
            ? { examDate: next.examDate, previousDate: s.examDate }
            : {}),
        }),
      })
      const result = await response.json()
      if (!response.ok || !result.revision) {
        setError(result.error || "Save failed. Reload and try again.")
        return
      }
      setVersion(result.revision)
      set(result.dateError ? { ...next, examDate: s.examDate } : next)
      setUndo(undoing ? null : s)
      if (result.dateError)
        setError(
          "Availability saved, but the exam date was not updated. Please try again."
        )
      else setNote(message)
      openWeek(0)
      if (changed && !result.dateError) router.refresh()
    } catch {
      setError(
        "Save not confirmed. Reload to check your schedule before trying again."
      )
    } finally {
      posting.current = false
      setPending(false)
      document.getElementById("main-content")?.scrollTo({ top: 0 })
    }
  }
  function record(list: Entry[], status: CheckIn["status"], skip = false) {
    const prefs = checkIn(s.prefs, list, input.todayIso, status, skip)
    const next = buildSchedule({ ...input, examDate: s.examDate }, prefs)
    const later = next.entries.find((e) => e.task.id === list[0]?.task.id + "r")
    const moved = next.entries.find((e) => e.task.id === list[0]?.task.id)
    const msg = skip
      ? "Today cleared. Remaining work has been replanned."
      : status === "move"
        ? moved
          ? "Session moved to " + date(moved.day) + "."
          : "Session saved for rescheduling."
        : (status === "short" ? "Short check recorded." : "Plan updated.") +
          (later ? " " + later.task.mode + " on " + date(later.day) + "." : "")
    void save({ ...s, prefs }, msg)
  }
  function skip() {
    if (busy) {
      void save(
        {
          ...s,
          prefs: {
            ...s.prefs,
            off: s.prefs.off.filter((d) => d !== input.todayIso),
          },
        },
        "Today is available again."
      )
      return
    }
    record(
      view.filter((e) => e.day === today && !e.done && !e.task.mock),
      "move",
      true
    )
  }
  function details(e: Entry) {
    const t = e.task
    const resume = checkpoint && needsResume(t, checkpoint.href) ? checkpoint.href : null
    return (
      <Dialog
        title={date(e.day, { weekday: "long", day: "numeric", month: "long" })}
        close={close}
      >
        <div className={c.body}>
          <div className={c.meta} style={{ color: color(e) }}>
            {t.section} · {t.mode} · {time(t.minutes)} planned
          </div>
          <h2>{t.title}</h2>
          <p>{t.why}</p>
          <ol>
            {t.steps.map((step, i) => (
              <li key={step}>
                <b>{i + 1}</b>
                {step}
              </li>
            ))}
          </ol>
          {t.officialTopic && <OfficialPractice owner={owner} topic={t.officialTopic} minutes={t.minutes} />}
          {t.topicPractice && (
            <div className={c.sources}>
              <OutsidePractice includeStarter={!t.officialTopic} />
            </div>
          )}
          <Link href={resume ?? t.href} prefetch={false} className={c.start}>
            {resume ? "Resume saved practice first" : t.key.startsWith("examples-")
              ? "Open chapter examples"
              : t.topicPractice || t.key.startsWith("correct-")
              ? "Open chapter questions"
              : t.mock
              ? "Open Exams"
              : t.key.startsWith("chapter-") || t.key.startsWith("part-")
                ? "Open chapter"
                : t.key.startsWith("drill-")
                  ? "Start practice"
                  : "Open activity"}{" "}
            <ArrowRight />
          </Link>
          {e.done ? (
            <div className={c.success}>
              <CircleCheck />{" "}
              {e.confirmed
                ? "Practice session recorded"
                : "Completed in your plan"}
            </div>
          ) : e.day === today && !t.mock ? (
            <div className={c.quick}>
              {t.pretest === "ready" && (
                <p>
                  Try the chapter pretest first. Solve it correctly to shorten
                  this study block.
                </p>
              )}
              {t.pretest === "passed" && t.minutes > 10 && (
                <button
                  className={c.textButton}
                  onClick={() => record([e], "short")}
                >
                  Pretest passed · use a 10-minute check <ArrowRight />
                </button>
              )}
              <p className={c.helper}>
                Check in after studying. This updates your schedule only.
              </p>
              <div className={c.actions}>
                <button
                  className={c.primary}
                  onClick={() => record([e], "done")}
                >
                  <Check /> {t.mode === "Chapter block" ? "Finish this block" : "Mark done"}
                </button>
                {!t.id.endsWith("r") && t.section !== "Exam prep" && (
                  <button
                    className={c.soft}
                    onClick={() => record([e], "retry")}
                  >
                    Needs work
                  </button>
                )}
                <button
                  className={c.textButton}
                  onClick={() => record([e], "move")}
                >
                  Move to a later day
                </button>
              </div>
            </div>
          ) : (
            <button className={c.soft} onClick={adjust}>
              <SlidersHorizontal /> Adjust availability
            </button>
          )}
        </div>
      </Dialog>
    )
  }
  function dayRow(d: number) {
    const list = byDay(d)
    const first = d === today ? 2 : 1
    const open = expanded.includes(d)
    const hidden = list.slice(first)
    const complete = list.length > 0 && list.every((e) => e.done)
    const showToday = d === today
    const rest = deadline === d + 1
    const questions = sum(
      input.practice.filter((r) => r.day === iso(d)).map((r) => r.count)
    )
    return (
      <div
        key={d}
        className={[
          c.day,
          showToday ? c.current : "",
          complete ? c.complete : "",
          !list.length ? c.empty : "",
        ].join(" ")}
      >
        <div className={c.dayname}>
          <strong>{showToday ? "Today" : days[d % 7]}</strong>
          <span>{date(d)}</span>
          {list.length > 1 && (
            <span className={c.daily}>{time(duration(list))}</span>
          )}
        </div>
        <div className={c.block}>
          {(open ? list : list.slice(0, first)).map((e) => {
            const t = e.task
            const Icon = modes[t.mode as keyof typeof modes] || Layers
            const highlight = showToday && upcoming?.task.id === e.task.id
            return (
              <button
                type="button"
                className={c.task}
                data-tour={showToday && !e.done ? "block" : "task"}
                key={t.id}
                onClick={() => setPanel(e)}
              >
                <span
                  className={c.sign}
                  style={{ color: e.done ? "#7cc5a4" : color(e) }}
                >
                  {e.done ? <CircleCheck /> : <Icon />}
                </span>
                <span className={c.taskCopy}>
                  <span>{t.title}</span>
                  <small>
                    <span style={{ color: e.done ? "inherit" : color(e) }}>
                      {t.section}
                    </span>
                    <span>{e.done ? "Done" : t.mode}</span>
                    {!e.done && t.chapterTotal && <span>~{time(t.chapterTotal)} full chapter</span>}
                    {e.original !== d && <span>From {date(e.original)}</span>}
                  </small>
                </span>
                <span className={c.length}>{time(t.minutes)}</span>
                {highlight ? (
                  <span className={c.launch}>
                    <ArrowRight />
                  </span>
                ) : (
                  <ChevronRight className={c.chev} />
                )}
              </button>
            )
          })}
          {hidden.length > 0 && (
            <button
              className={c.showMore}
              aria-expanded={open}
              onClick={() =>
                setExpanded(
                  open ? expanded.filter((day) => day !== d) : [...expanded, d]
                )
              }
            >
              <ChevronDown />
              {open
                ? "Show less"
                : hidden.length === 1
                  ? hidden[0].task.title + " · " + time(duration(hidden))
                  : hidden.length +
                    " more sessions · " +
                    time(duration(hidden))}
            </button>
          )}
          {!list.length && (
            <div className={c.rest}>
              {questions
                ? questions + " questions recorded"
                : d < today
                  ? "No activity recorded in the plan"
                  : rest
                    ? "Rest before the exam"
                    : s.prefs.off.includes(iso(d))
                      ? "Unavailable"
                      : !caps[d]
                        ? "Rest day"
                        : "Open for catch-up"}
            </div>
          )}
        </div>
      </div>
    )
  }
  return (
    <div className={c.root}>
      {pending && (
        <div role="status" className={c.note}>
          Saving your plan…
        </div>
      )}
      {error && (
        <div role="alert" className={c.warning}>
          {error}
          <a href="/study-plan">Reload</a>
        </div>
      )}
      <div inert={pending}>
        <header className={c.head}>
          <div>
            <div className={c.meta}>
              <span>
                {input.baseline ? "Baseline " + input.baseline : "Study plan"}
              </span>
              {input.target && <span>Target {input.target}</span>}
              <span>
                {deadline !== null
                  ? "Exam " +
                    date(deadline, {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })
                  : "No upcoming exam date"}
              </span>
            </div>
            {(road || week !== 0) && <h1>{road ? "Your roadmap" : phase(week)}</h1>}
          </div>
          <div className={c.settings}>
            <WeekCheckIn owner={owner} manual />
            <button className={c.soft} data-tour="adjust" onClick={adjust}>
              <SlidersHorizontal /> Adjust plan
            </button>
          </div>
        </header>
        <div className={c.tabs}>
          <div className={c.views}>
            <button aria-pressed={!road} onClick={() => openWeek(0)}>
              <List />
              Weekly plan
            </button>
            <button
              data-tour="roadmap"
              aria-pressed={road}
              onClick={() => {
                setWeek(0)
                setRoad(true)
              }}
            >
              <CalendarRange />
              Roadmap
            </button>
            <Link data-tour="cards" prefetch={false} href="/study-plan/flashcards"><Layers/>Flashcards</Link>
          </div>
          <StudentTour page="Study Plan" owner={owner} />
        </div>
        {!road && week === 0 && <TodaySession day={session} compact />}
        {note && (
          <div role="status" className={c.note}>
            <span>{note}</span>
            {undo && (
              <button onClick={() => save(undo, "Change undone.", true)}>
                <Undo2 /> Undo
              </button>
            )}
          </div>
        )}
        {(warnings.length > 0 || waiting.length > 0) && (
          <button className={c.warning} onClick={() => setPanel("gap")}>
            <TriangleAlert size={17} />
            <span>
              {warnings[0] ??
                waiting.length +
                  " " +
                  (waiting.length === 1 ? "session needs" : "sessions need") +
                  " a new time. Nothing was marked complete."}
            </span>
            <ChevronRight />
          </button>
        )}
        <div className={c.grid}>
          <section>
            {road ? (
              <>
                <div className={c.weekTitle}>
                  <h2>
                    {left === null
                      ? "Next eight weeks"
                      : left === 0
                        ? "Exam day"
                        : left +
                          (left === 1 ? " day" : " days") +
                          " until your exam"}
                  </h2>
                  {input.target && <span>Target {input.target}</span>}
                </div>
                {Array.from({ length: weeks }, (_, w) => {
                  const within = entries.filter(
                    (e) => Math.floor(e.day / 7) === w
                  )
                  const examRow = within.find((e) => e.task.mock)
                  return (
                    <button
                      key={w}
                      className={c.roadRow}
                      data-tour="week"
                      onClick={() => openWeek(w)}
                    >
                      <span>
                        Week {1 + w}
                        <small>{w ? "Projected" : "Current"}</small>
                      </span>
                      <div>
                        <strong>{phase(w)}</strong>
                        <small>
                          {span(w)} · {time(duration(within))} scheduled
                        </small>
                        {examRow && (
                          <small className={c.gold}>
                            {examRow.task.title} · {date(examRow.day)}
                          </small>
                        )}
                      </div>
                      <ChevronRight />
                    </button>
                  )
                })}
                {deadline !== null && (
                  <div className={c.exam}>
                    <Flag /> GMAT exam ·{" "}
                    {date(deadline, {
                      weekday: "long",
                      month: "long",
                      day: "numeric",
                    })}
                  </div>
                )}
              </>
            ) : (
              <>
                <div className={c.weekTitle}>
                  <div>
                    <h2>
                      {week === 0 ? "This week" : "Week " + (1 + week)}{" "}
                      {deadline !== null && deadline <= end && (
                        <span>
                          · {weeks - week}{" "}
                          {weeks - week === 1 ? "week" : "weeks"} left
                        </span>
                      )}
                    </h2>
                    <span>{span(week)}</span>
                  </div>
                  <div className={c.pager} data-tour="pager">
                    {week > 0 && (
                      <button
                        onClick={() => openWeek(0)}
                        className={c.textButton}
                      >
                        Today
                      </button>
                    )}
                    <button
                      aria-label="Previous week"
                      title="Previous week"
                      className={c.icon}
                      disabled={!week}
                      onClick={() => openWeek(week - 1)}
                    >
                      <ChevronLeft />
                    </button>
                    <button
                      aria-label="Next week"
                      title="Next week"
                      className={c.icon}
                      disabled={week >= weeks - 1}
                      onClick={() => openWeek(week + 1)}
                    >
                      <ChevronRight />
                    </button>
                  </div>
                </div>
                {week === 0 && today > 0 && (
                  <details className={c.earlier}>
                    <summary>Earlier this week</summary>
                    {ids.filter((d) => d < today).map(dayRow)}
                  </details>
                )}
                {ids.filter((d) => d >= today).map(dayRow)}
                {week === weeks - 1 && deadline === end && (
                  <div className={c.exam}>
                    <Flag /> Exam day · {date(end)}
                  </div>
                )}
                {!week &&
                  (busy || view.some((e) => e.day === today && !e.done)) && (
                    <button className={c.skip} data-tour={busy ? "available" : "skip"} onClick={skip}>
                      {busy ? <CalendarCheck2 /> : <CalendarMinus />}
                      {busy ? "Make today available" : "I can’t study today"}
                    </button>
                  )}
              </>
            )}
            {!road && week === 0 && <PlanInsights owner={owner} input={input} />}
          </section>

          <aside className={c.side}>
            <div className={c.breakdown} data-tour="hoursSplit">
              <h3>
                <Clock3 />
                Weekly hours
              </h3>
              <div className={c.metric}>
                {time(load)} <span>{confirmed && week === 0 ? "of " + time(budget) + " planned" : "planned"}</span>
              </div>
              {(!confirmed || week !== 0) && (
                <div className={c.meta}>{time(sum(s.prefs.slots))} available per full week</div>
              )}
              <div className={c.bar} data-tour-focus>
                {sections.map((section, i) => (
                  <i
                    key={section}
                    style={{
                      background: palette[i],
                      width:
                        (budget
                          ? (100 *
                              duration(
                                view.filter((e) => e.task.section === section)
                              )) /
                            budget
                          : 0) + "%",
                    }}
                  />
                ))}
              </div>
              <div className={c.spread}>
                {sections.map((section, i) => {
                  const mins = duration(
                    view.filter((e) => e.task.section === section)
                  )
                  return (
                    mins > 0 && (
                      <div key={section}>
                        <i style={{ background: palette[i] }} />
                        {section}
                        <span>{time(mins)}</span>
                      </div>
                    )
                  )
                })}
              </div>
              <div className={c.footerline}>
                {done > 0 && (
                  <span>
                    {done} of {view.length} done
                  </span>
                )}
                <span>
                  {budget > load
                    ? time(budget - load) + " free"
                    : load
                      ? "Fully planned"
                      : "No availability"}
                </span>
              </div>
              {deadline !== null &&
                deadline - (week ? week * 7 : today) <= 7 && (
                  <p className={c.past}>
                    Light review only. Rest the day before your exam.
                  </p>
                )}
            </div>
            <div className={c.insight}>
              <h3>
                <Target />
                {week ? "Next step" : phase(0)}
              </h3>
              <p>
                {week
                  ? upcoming?.task.why ||
                    "Leave space for recovery before the exam."
                  : reason}
              </p>
              <button data-tour="why" className={c.textButton} onClick={() => setPanel("why")}>
                Why this plan? <ArrowRight />
              </button>
            </div>
            <div className={c.milestone} data-tour="milestone">
              <h3>
                <Flag />
                Next milestone
              </h3>
              <strong data-tour-focus>
                {milestone
                  ? milestone.task.title
                  : left !== null && left <= 7
                    ? "GMAT exam"
                    : roadmap.title}
              </strong>
              {milestone ? (
                <>
                  <p>
                    {date(milestone.day, {
                      weekday: "long",
                      day: "numeric",
                      month: "long",
                    })}{" "}
                    · 2h 25m
                  </p>
                  <button
                    className={c.textButton}
                    onClick={() => openWeek(Math.floor(milestone.day / 7))}
                  >
                    View week {1 + Math.floor(milestone.day / 7)} <ArrowRight />
                  </button>
                </>
              ) : (
                <Link href="/mock" className={c.textButton}>
                  Open Exams <ArrowRight />
                </Link>
              )}
            </div>
          </aside>
        </div>
        {panel && typeof panel !== "string" && details(panel)}
        {panel === "gap" && (
          <Dialog title="Scheduling conflict" close={close}>
            <div className={c.body}>
              {warnings.map((w) => (
                <p key={w}>{w}</p>
              ))}
              {waiting.map((t) => (
                <p key={t.id}>
                  {t.title} · {time(t.minutes)}
                </p>
              ))}
              <p>
                Unscheduled work stays separate from completed sessions. The
                final week is reserved for light practice.
              </p>
              {roadmap.kind === "classify" ? (
                <Link href="/mock" className={c.textButton}>
                  Tag scores in Exams
                </Link>
              ) : (
                <button className={c.primary} onClick={adjust}>
                  Adjust plan
                </button>
              )}
            </div>
          </Dialog>
        )}
        {panel === "why" && (
          <Dialog title="Why this plan?" close={close}>
            <div className={c.body}>
              <h2>{phase(0)}</h2>
              <p>{reason}</p>
              <h3>Weekly availability</h3>
              <p>
                {time(sum(s.prefs.slots))} per full week.{" "}
                {s.prefs.reserve ? "About 10% is left open for catch-up. " : ""}
                Past days show recorded work only. Block lengths are estimates,
                not measured activity.
              </p>
              <h3>Practice and recall</h3>
              <p>
                More hours add a few new topics and mainly more practice. Chapter
                estimates include reading, examples and quick checks. Graded sets
                are separate. After a check-in,
                the planner looks for a follow-up at least two days later.
                Marking outside practice done does not change your accuracy.
              </p>
              {left !== null && left <= 7 ? (
                <p>No full mock in the final week.</p>
              ) : (
                <>
                  <h3>{roadmap.title}</h3>
                  <p>{roadmap.reason}</p>
                </>
              )}
              <Link href="/study-plan?view=details" className={c.textButton}>
                See progress and mastery <ArrowRight />
              </Link>
            </div>
          </Dialog>
        )}
        {panel === "adjust" && (
          <Dialog title="Adjust plan" close={close}>
            <div className={c.body}>
              <div className={c.field}>
                <label htmlFor="exam">Exam date</label>
                <input
                  id="exam"
                  type="date"
                  min={iso(today)}
                  value={exam}
                  onChange={(e) => setExam(e.target.value)}
                />
              </div>
              {!valid && <p role="alert">Choose today or a later date.</p>}
              <div className={c.field}>
                <strong>Usual weekly hours</strong>
                <strong className={c.gold}>{time(sum(slots))}</strong>
              </div>
              <div className={c.presets} role="group" aria-label="Weekly hours">
                {[10, 15, 20, 25, 30, 40].map((hours) => {
                  const layout = resizeWeek(slots, hours)
                  return (
                    <button
                      key={hours}
                      disabled={!layout}
                      title={
                        layout
                          ? "Set " + hours + " hours per week"
                          : "Add more study days first"
                      }
                      aria-pressed={sum(slots) === hours * 60}
                      onClick={() => layout && setSlots(layout)}
                    >
                      {hours}h
                    </button>
                  )
                })}
              </div>
              <p className={c.helper}>
                {confirmed
                  ? "Your usual hours resume next Monday. Use This week's hours to change the current week."
                  : "Changes start today. Days off and completed sessions stay unchanged."}
              </p>
              <div className={c.slots}>
                {slots.map((v, i) => (
                  <label key={i}>
                    {days[i]}
                    <select
                      aria-label={days[i] + " availability"}
                      value={v}
                      onChange={(e) =>
                        setSlots(
                          slots.map((m, j) =>
                            j === i ? Number(e.target.value) : m
                          )
                        )
                      }
                    >
                      {Array.from({ length: 41 }, (_, j) => j * 15)
                        .concat(145)
                        .sort((a, b) => a - b)
                        .map((m) => (
                          <option key={m} value={m}>
                            {!m ? "Off" : time(m)}
                          </option>
                        ))}
                    </select>
                  </label>
                ))}
              </div>
              <label className={c.buffer}>
                <input
                  type="checkbox"
                  checked={reserve}
                  onChange={(e) => setReserve(e.target.checked)}
                />
                Leave about 10% open for catch-up
              </label>
              {draft && (
                <p className={c.disclaimer}>
                  {draft.warnings[0] ??
                    (draft.waiting.length
                      ? draft.waiting.length +
                        " unscheduled. They’ll stay visible for replanning."
                      : time(duration(draft.entries.filter((e) => e.day < 7))) +
                        " scheduled this week." +
                        (draft.exam !== null &&
                        draft.exam >= today &&
                        draft.exam - today <= 7
                          ? " Lighter final week."
                          : draft.end >= 14
                            ? " Next week: " +
                              time(
                                duration(
                                  draft.entries.filter(
                                    (e) => e.day >= 7 && e.day < 14
                                  )
                                )
                              ) +
                              "."
                            : ""))}
                </p>
              )}
              <div className={c.actions}>
                <button
                  className={c.primary}
                  disabled={!valid}
                  onClick={() => {
                    void save(
                      {
                        prefs: { ...s.prefs, slots, reserve },
                        examDate: exam || null,
                      },
                      "Schedule updated. Completed work kept."
                    )
                  }}
                >
                  Apply changes
                </button>
                <button className={c.soft} onClick={close}>
                  Cancel
                </button>
              </div>
            </div>
          </Dialog>
        )}
        <footer className={c.foot} data-tour="links">
          <Link href="/study-plan?view=details">Progress and mastery</Link>
          <Link href="/study-plan/adaptive">Detailed study path</Link>
          <Link href="/analytics">Analytics</Link>
        </footer>
      </div>
    </div>
  )
}
