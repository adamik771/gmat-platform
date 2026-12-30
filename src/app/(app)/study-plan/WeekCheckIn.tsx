"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { CalendarDays, Check, ChevronDown, Minus, Plus, X } from "lucide-react"
import { localDayIso } from "@/lib/utils"
import { calendar, sum, time, type availability } from "@/lib/weekly-planner"
import s from "./week-check-in.module.css"

type Week = ReturnType<typeof availability> & {
  today: string
  usual: number[]
  revision: string | null
  owner: string
}

// Deep links into active drills, mock exams or lessons must never be interrupted.
const landingPages = new Set([
  "/dashboard", "/learn", "/chapters", "/practice", "/review", "/mock",
  "/test-builder", "/analytics", "/score-calculator", "/error-log", "/guides",
])
const options = [...Array.from({ length: 41 }, (_, i) => 15 * i), 145].sort((a, b) => a - b)
const label = (value: number) => value === 0 ? "Off" : time(value)
const mondayKey = (owner: string) => "weekly-check-in:" + owner
function remember(owner: string, monday: string) {
  try { localStorage.setItem(mondayKey(owner), monday) } catch { /* optional */ }
}
function seen(owner: string, monday: string) {
  try { return localStorage.getItem(mondayKey(owner)) === monday } catch { return false }
}

export default function WeekCheckIn({ owner, manual = false, pathname = "" }: {
  owner: string
  manual?: boolean
  pathname?: string
}) {
  const [week, setWeek] = useState<Week | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(false)
  const current = useRef<AbortController | null>(null)
  const shown = useRef("")
  const router = useRouter()
  const load = useCallback(async (requested: boolean) => {
    const monday = calendar(localDayIso(new Date()), null).iso(0)
    if (!requested && (document.hidden || current.current || shown.current === monday ||
      seen(owner, monday) || document.querySelector("dialog[open]"))) return
    current.current?.abort()
    const controller = new AbortController()
    current.current = controller
    if (requested) {
      setLoading(true)
      setError(false)
    }
    try {
      const r = await fetch("/api/study-plan", { cache: "no-store", signal: controller.signal })
      if (!r.ok) throw new Error()
      const data: Week = await r.json()
      if (controller.signal.aborted) return
      if (data.owner !== owner || data.today !== localDayIso(new Date())) throw new Error()
      if (!requested) {
        if (document.hidden || document.querySelector("dialog[open]") || seen(owner, monday)) return
        if (data.confirmed || data.locked.every(Boolean)) {
          remember(owner, monday)
          return
        }
      }
      shown.current = monday
      setWeek(data)
    } catch {
      // A failed background check must never block the student from studying.
      if (!controller.signal.aborted && requested) setError(true)
    } finally {
      if (current.current === controller) {
        current.current = null
        if (requested) setLoading(false)
      }
    }
  }, [owner])

  useEffect(() => {
    if (!manual && !landingPages.has(pathname)) return
    // A tour, including one waiting for consent, has priority over the weekly prompt.
    const observer = new MutationObserver(check)
    function check() {
      observer.disconnect()
      const pending = document.querySelector("[data-tour-pending]")
      if (pending) {
        observer.observe(pending, { attributes: true, attributeFilter: ["data-tour-pending"] })
        return
      }
      void load(false)
    }
    check()
    document.addEventListener("visibilitychange", check)
    window.addEventListener("focus", check)
    return () => {
      observer.disconnect()
      current.current?.abort()
      current.current = null
      document.removeEventListener("visibilitychange", check)
      window.removeEventListener("focus", check)
    }
  }, [load, manual, pathname])

  return <>
    {manual && <button type="button" data-tour="hours" className={s.trigger} disabled={loading}
      onClick={() => void load(true)}>
      <CalendarDays size={16} />{loading ? "Loading…" : "This week’s hours"}
    </button>}
    {error && <span role="alert">Couldn’t load your hours. Try again.</span>}
    {week && week.owner === owner && (manual || landingPages.has(pathname)) &&
      <Editor week={week} close={(saved) => {
        remember(owner, week.monday)
        setWeek(null)
        if (saved) {
          if (manual) router.refresh()
          else router.push("/study-plan")
        }
      }} manual={manual} />}
  </>
}

function Editor({ week, close, manual }: {
  week: Week
  close: (saved: boolean) => void
  manual: boolean
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [slots, setSlots] = useState(week.slots)
  const [saving, setSaving] = useState(false)
  const [failure, setFailure] = useState("")
  const { today, date } = calendar(week.today, null)
  const active = slots.map((_, i) => i).slice(today)
  const total = sum(active.map(i => week.locked[i] ? 0 : slots[i]))
  const set = (i: number, value: number) =>
    setSlots(old => old.map((m, j) => i === j ? value : m))
  useEffect(() => {
    const element = dialog.current!
    element.showModal()
    return () => element.close()
  }, [])
  async function apply() {
    if (saving) return
    setFailure("")
    setSaving(true)
    try {
      const response = await fetch("/api/study-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ owner: week.owner, today: week.today, revision: week.revision, weekSlots: slots }),
      })
      const result = await response.json()
      if (!response.ok || !result.revision) {
        setFailure(result.error || "Couldn’t save your hours. Try again.")
        return
      }
      close(true)
    } catch {
      setFailure("Save not confirmed. Reload to check your plan.")
    } finally {
      setSaving(false)
    }
  }

  return <dialog ref={dialog} aria-labelledby="week-title" className={s.sheet}
    onCancel={e => { e.preventDefault(); if (!saving) close(false) }}>
    <div className={s.intro}>
      <div className={s.kicker}>
        <CalendarDays size={17} /> {date(0)} – {date(6)}
        <button type="button" className={s.exit} aria-label="Close" title="Close" disabled={saving} onClick={() => close(false)}><X size={19}/></button>
      </div>
      <h2 id="week-title">{today === 6 ? "How much time do you have today?" : "When can you study this week?"}</h2>
      <p>Include time already studied today. Extra hours go mostly to practice, with room for more chapters. Your usual hours resume Monday.</p>
    </div>
    <div className={s.list}>
      {active.map(i => {
        const day = date(i, { weekday: "long" })
        const value = slots[i]
        const index = options.indexOf(value)
        return <div className={s.row} key={i}>
          <div>
            <strong>{day}</strong>
            <span className={i === today ? s.today : ""}>{i === today ? "Today" : date(i)}</span>
          </div>
          {week.locked[i] ? <span className={s.lock}>{week.locked[i]}</span> :
            <div className={s.controls}>
              <button type="button" aria-label={"Less time on " + day} title="Less time" onClick={() => set(i,options[index - 1])} disabled={saving || !index}><Minus size={16}/></button>
              <label>
                <select aria-label={day + " hours"} value={value} disabled={saving}
                  onChange={e => set(i,Number(e.target.value))}>
                  {options.map(v => <option key={v} value={v}>{label(v)}</option>)}
                </select>
                <ChevronDown size={14}/>
              </label>
              <button type="button" aria-label={"More time on " + day} title="More time" onClick={() => set(i,options[index + 1])} disabled={saving || index === options.length - 1}><Plus size={16}/></button>
            </div>}
        </div>
      })}
    </div>
    <footer>
      <div className={s.summary}>
        <div aria-live="polite"><strong>{time(total)}</strong> {today === 6 ? "today" : "through Sunday"}</div>
        <button className={s.link} disabled={saving} onClick={() => setSlots(week.usual)}>Use usual hours</button>
      </div>
      {failure && <p role="alert">{failure}</p>}
      <div className={s.actions}>
        <button className={s.skip} disabled={saving} onClick={() => close(false)}>{week.confirmed ? "Cancel" : "Keep my plan"}</button>
        <button className={s.save} disabled={saving || week.locked.every(Boolean)} onClick={apply}>
          <Check size={17} />{saving ? "Saving…" : manual ? "Update plan" : "View my plan"}
        </button>
      </div>
    </footer>
  </dialog>
}
