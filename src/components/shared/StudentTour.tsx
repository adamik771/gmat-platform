"use client"

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"
import { ArrowLeft, ArrowRight, ChevronDown, CircleHelp, X } from "lucide-react"
import { stepsFor, type Step, type TourPage } from "./student-tour-steps"
import s from "./student-tour.module.css"

const seenInTab = new Set<string>()

export default function StudentTour({ owner, page }: { owner: string; page: TourPage }) {
  const trigger = useRef<HTMLButtonElement>(null)
  const [steps, setSteps] = useState<Step[] | null>(null)
  const key = page.toLowerCase().replace(" ", "-") + "-tour:v1:" + owner
  const start = useCallback(() => {
    const main = trigger.current?.closest("main")
    const available = main ? stepsFor(main, page) : []
    if (available.length) {
      seenInTab.add(key)
      try { localStorage.setItem(key, "seen") } catch { /* Tab memory is enough if storage is blocked. */ }
    }
    setSteps(available)
  }, [key, page])

  useEffect(() => {
    if (steps !== null) return
    let seen = seenInTab.has(key)
    try { seen ||= localStorage.getItem(key) === "seen" } catch { /* storage unavailable */ }
    // Don't interrupt a deep link or cover a consent prompt. The weekly
    // check-in waits for the first visit tour, then follows its usual rules.
    const observer = new MutationObserver(check)
    function check() {
      if (seen || location.hash || !trigger.current) {
        setSteps([])
        return
      }
      if (document.hidden) return
      const blocker = document.querySelector('dialog[open], [role="dialog"]')
      if (blocker) {
        observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["open"] })
        return
      }
      observer.disconnect()
      start()
    }
    document.addEventListener("visibilitychange", check)
    const frame = requestAnimationFrame(check)
    return () => {
      document.removeEventListener("visibilitychange", check)
      cancelAnimationFrame(frame)
      observer.disconnect()
    }
  }, [key, start, steps])

  return (
    <>
      <button ref={trigger} type="button" className={s.replay} aria-haspopup="dialog" title="Replay tour"
        disabled={steps === null} data-tour-pending={steps?.length === 0 ? undefined : ""} onClick={start}>
        <CircleHelp aria-hidden /> Replay tour
      </button>
      {steps && steps.length > 0 && <TourDialog page={page} steps={steps} close={() => setSteps([])} />}
    </>
  )
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max))

function position(dialog: HTMLDialogElement, target: HTMLElement, card: HTMLElement, ring: HTMLElement) {
  const main = target.closest("main")
  if (!main) return
  const width = dialog.clientWidth
  const height = dialog.clientHeight
  const edge = 12
  const gap = 16
  const pad = 6
  const ceiling = Math.max(edge, main.getBoundingClientRect().top + pad)
  const floor = height - edge
  const cardWidth = card.offsetWidth
  const cardHeight = card.offsetHeight
  const room = cardHeight + gap
  // On short screens, point to the key part of a tall summary instead of
  // letting its frame run underneath the note.
  const available = floor - ceiling - room - 2 * pad
  const anchor = target.offsetHeight > available
    ? target.querySelector<HTMLElement>("[data-tour-focus]") ?? target.querySelector<HTMLElement>("h3") ?? target
    : target
  const rect = anchor.getBoundingClientRect()
  const top = rect.top - pad
  const bottom = rect.bottom + pad

  // Prefer a position that keeps the page still. If necessary, scroll
  // just far enough to make space above or below the control.
  // Near the top of the page we may not be able to scroll the target down
  // far enough to fit the popup above it, even when that side looks larger.
  const below = bottom + room <= floor || top + main.scrollTop < edge + room ||
    (top - room < edge && top + bottom < height)
  const minTop = below ? ceiling : Math.max(ceiling, edge + room)
  const maxTop = Math.max(minTop, floor - (bottom - top) - (below ? room : 0))
  const inset = Math.min(58, (maxTop - minTop) / 4)
  const desired = clamp(top, minTop, maxTop - inset)
  if (Math.abs(desired - top) > 1) main.scrollTop += top - desired

  const box = anchor.getBoundingClientRect()
  const x = box.left - pad
  const y = Math.max(ceiling, box.top - pad)
  const end = Math.min(floor, box.bottom + pad)
  const center = box.left + box.width / 2
  const left = clamp(center - cardWidth / 2, edge, width - edge - cardWidth)
  const up = y - edge >= room || (floor - end < room && y - edge > floor - end)
  const cardTop = up ? y - room : end + gap
  Object.assign(ring.style, {
    left: x + "px", top: y + "px", width: box.width + 2 * pad + "px", height: end - y + "px",
  })
  Object.assign(card.style, {
    left: left + "px", top: clamp(cardTop, edge, floor - cardHeight) + "px",
  })
  card.dataset.side = up ? "above" : "below"
  card.style.setProperty("--tip", clamp(center - left, 20, cardWidth - 20) + "px")
}

function TourDialog({ page, steps, close }: { page: TourPage; steps: Step[]; close: () => void }) {
  const [index, setIndex] = useState(0)
  const dialog = useRef<HTMLDialogElement>(null)
  const card = useRef<HTMLDivElement>(null)
  const ring = useRef<HTMLDivElement>(null)
  const step = steps[index]
  const essentials = steps.filter(s => !s.extra).length
  const last = index === steps.length - 1
  const offerMore = !last && index + 1 === essentials
  const finish = last || offerMore

  useLayoutEffect(() => {
    const el = dialog.current!
    const main = el.closest("main")!
    const scroll = main.scrollTop
    el.showModal()
    el.focus({ preventScroll: true })
    return () => {
      el.close()
      main.scrollTop = scroll
    }
  }, [])

  useLayoutEffect(() => {
    const place = () => {
      if (dialog.current && card.current && ring.current) position(dialog.current, step.target, card.current, ring.current)
    }
    place()
    const observer = new ResizeObserver(place)
    observer.observe(step.target)
    observer.observe(dialog.current!)
    observer.observe(card.current!)
    observer.observe(dialog.current!.closest("main")!)
    return () => observer.disconnect()
  }, [step])

  return (
    <dialog ref={dialog} className={s.tour} aria-label={page + " tour"} aria-describedby="tour-note"
      onCancel={close} onKeyDown={event => {
        if (event.target instanceof HTMLSelectElement) return
        if (event.key === "ArrowRight" && !last) setIndex(index + 1)
        if (event.key === "ArrowLeft" && index) setIndex(index - 1)
      }}>
      <div className={s.ring} ref={ring} aria-hidden />
      <div className={s.card} ref={card}>
        <div className={s.head}>
          <label className={s.jump}>
            {step.extra ? "More tools" : page} · {index + 1 - (step.extra ? essentials : 0)} of {step.extra ? steps.length - essentials : essentials}
            <ChevronDown aria-hidden />
            <select aria-label="Jump to a tour step" value={index} onChange={event => setIndex(Number(event.target.value))}>
              {(essentials === steps.length ? ["Essentials"] : ["Essentials", "More tools"]).map((group, part) => (
                <optgroup label={group} key={group}>
                  {steps.map(({ title, extra }, i) => Number(extra) === part && (
                    <option key={title} value={i}>{title}</option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
          <button type="button" aria-label="Close tour" title="Close tour" onClick={close}><X /></button>
        </div>
        <div className={s.copy} id="tour-note" aria-live="polite" aria-atomic="true">
          <div key={index}>
            <h2>{step.title}</h2>
            <p>{step.text}</p>
          </div>
        </div>
        <div className={s.actions}>
          {!last && (
            <button type="button" className={s.textButton} onClick={offerMore ? () => setIndex(index + 1) : close}>
              {offerMore ? "More tools" : "Skip tour"}
            </button>
          )}
          {index > 0 && <button type="button" className={s.icon} title="Back" aria-label="Back" onClick={() => setIndex(index - 1)}>
            <ArrowLeft aria-hidden />
          </button>}
          <button type="button" className={s.primary} onClick={finish ? close : () => setIndex(index + 1)}>
            {finish ? "Finish" : "Next"} <ArrowRight aria-hidden />
          </button>
        </div>
      </div>
    </dialog>
  )
}
