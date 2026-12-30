import { useEffect, useRef } from "react"
import type { SectionTime } from "@/lib/study-signals"

// Approximate attention from the reader's visible content. No text, pointer
// locations or event history are stored, and an open background tab is idle.
export function useChapterPace(owner: string | null | undefined, slug: string) {
  const samples = useRef(new Map<string, SectionTime>())
  useEffect(() => {
    const times = samples.current
    times.clear()
    if (!owner) return
    let last = performance.now()
    let active = last
    const wake = () => { active = performance.now() }
    const events = ["scroll", "keydown", "pointerdown", "focus"]
    events.forEach(event => window.addEventListener(event, wake, { passive: true }))
    const timer = window.setInterval(() => {
      const now = performance.now()
      const seconds = Math.round((now - last) / 1000)
      last = now
      if (document.hidden || !document.hasFocus() || seconds > 4 || now - active > 240000) return
      const column = document.querySelector("[data-pace-section]")?.getBoundingClientRect()
      if (!column) return
      const point = document.elementFromPoint(column.left + column.width / 2, window.innerHeight * 0.45)
      const part = point?.closest<HTMLElement>("[data-pace-section]")
      if (!part?.id) return
      const sample = times.get(part.id) ?? { reading: 0, example: 0, exercise: 0, explanation: 0, solved: 0 }
      const kind = point?.closest<HTMLElement>("[data-pace-part]")?.dataset.pacePart
      if (kind === "exercise" || kind === "example" || kind === "explanation") sample[kind] += seconds
      else sample.reading += seconds
      times.set(part.id, sample)
    }, 2000)
    return () => {
      window.clearInterval(timer)
      events.forEach(event => window.removeEventListener(event, wake))
    }
  }, [owner, slug])

  return (id: string, solved: number) => {
    const sample = samples.current.get(id)
    if (!owner || !sample || sample.reading + sample.example + sample.exercise + sample.explanation < 30) return
    samples.current.delete(id)
    // Optional calibration must never block the normal progress write.
    void fetch("/api/study-signals", {
      method: "POST", keepalive: true, headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ owner, slug, id, kind: "pace", data: { ...sample, solved } }),
    }).catch(() => {})
  }
}
