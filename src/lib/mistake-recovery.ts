import type { Section } from "@/types"
import { pacingStatus, SECTION_TARGET_SECONDS, formatPacingElapsed } from "./pacing"
import type { ResultItem } from "./practice-results"

export const recoveryKinds = {
  concept: "Concept or setup",
  calculation: "Calculation",
  timing: "Timing",
  misread: "Missed detail",
  verify: "Check my method",
}
export type RecoveryKind = keyof typeof recoveryKinds

export function recoveryKind(value: unknown): RecoveryKind | null {
  return typeof value === "string" && Object.hasOwn(recoveryKinds, value) ? value as RecoveryKind : null
}

export function loggedFocus(tag?: string | null, cause?: string | null): RecoveryKind {
  // A student's explicit root cause is more specific than the question family.
  switch (cause) {
    case "K1": case "K2": case "R1": case "S1": case "S2": return "concept"
    case "R2": case "E2": return "misread"
    case "E1": return "calculation"
    case "P1": case "P2": return "timing"
  }
  switch (tag) {
    case "CALC_SLIP": return "calculation"
    case "TIME_SINK": return "timing"
    case "GI_UNITS": case "TA_FILTER": case "CR_SCOPE": return "misread"
    case "Q_CONCEPT": case "Q_SETUP": case "DS_SUFF": case "RC_STRUCTURE":
    case "MSR_MAP": case "TPA_LINK": return "concept"
    default: return "verify"
  }
}

export function recoveryHref(id: string, focus: RecoveryKind) {
  return "/review/question/" + encodeURIComponent(id) + "?recover=" + focus
}

export type RecoveryAttempt = ResultItem & {
  id: string
  section: Section
  lowConfidence: boolean
  usedHint: boolean
}

export function recoveryQueue(rows: RecoveryAttempt[]) {
  return rows.flatMap((r, index) => {
    const wrong = r.outcome === "incorrect"
    if (!wrong && (r.outcome !== "correct" || !(r.lowConfidence || r.usedHint))) return []
    const slow = wrong && pacingStatus(r.elapsedMs, r.section).state === "long"
    const reason = wrong
      ? r.confident ? "Confident miss" : slow ? "Miss over target time" : "Incorrect"
      : r.lowConfidence ? "Correct, low confidence" : "Correct with a hint"
    return [{
      index, reason, rank: wrong ? r.confident ? 0 : 1 : 2,
      href: recoveryHref(r.id, slow ? "timing" : "verify"),
    }]
  }).sort((a,b) => a.rank - b.rank)
}

export function recoveryDrill(section: Section, topic: string, ids: string[], focus: RecoveryKind) {
  const selected = ids.slice(0, focus === "timing" ? 3 : focus === "calculation" ? 2 : 1)
  if (!selected.length) return null
  const target = focus === "timing" ?
    formatPacingElapsed(SECTION_TARGET_SECONDS[section] * selected.length * 1000) : null
  const label = (target ? "Pacing · " + target + " target" : "Skill check") + " · " + topic
  const params = new URLSearchParams({ ids: selected.join(","), section, topic: label.slice(0,80) })
  if (target) params.set("timed", "1")
  return { href: "/practice/session/custom?" + params, count: selected.length, target }
}
