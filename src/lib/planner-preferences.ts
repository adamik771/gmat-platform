// Only calendar preferences and self-reported work belong here. These entries
// are never grades, activity measurements, exam results or chapter completions.
export type CheckIn = {
  id: string
  key: string
  day: string
  minutes: number
  status: "done" | "retry" | "short" | "move"
}
export type Preferences = {
  slots: number[]
  week?: { monday: string; slots: number[] }
  reserve: boolean
  off: string[]
  records: CheckIn[]
}
export type SavedPlan = Preferences & { revision: string }

export function validDay(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    return false
  const ms = Date.parse(value)
  return (
    Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === value
  )
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === "object" && !Array.isArray(v)
}

export function validSlots(slots: unknown): slots is number[] {
  return (
    Array.isArray(slots) &&
    slots.length === 7 &&
    slots.every(
      (m) =>
        Number.isInteger(m) && m >= 0 && m <= 600 && (m % 15 === 0 || m === 145)
    )
  )
}

function validWeek(value: unknown): value is NonNullable<Preferences["week"]> {
  return isRecord(value) && validDay(value.monday) &&
    new Date(value.monday).getUTCDay() === 1 && validSlots(value.slots)
}

export function parsePreferences(value: unknown): Preferences | null {
  if (!isRecord(value)) return null
  const { slots, reserve, off, records, week } = value
  if (
    !validSlots(slots) ||
    (week !== undefined && !validWeek(week)) ||
    typeof reserve !== "boolean" ||
    !Array.isArray(off) ||
    off.length > 100 ||
    !off.every(validDay) ||
    !Array.isArray(records) ||
    records.length > 600
  )
    return null
  const ids = new Set<string>()
  const safe: CheckIn[] = []
  for (const entry of records) {
    if (!isRecord(entry)) return null
    const { id, key, day, minutes, status } = entry
    if (
      typeof id !== "string" ||
      !/^\d{4}-\d{2}-\d{2}:\d{1,3}r?$/.test(id) ||
      !validDay(id.slice(0, 10)) ||
      ids.has(id) ||
      !validDay(day) ||
      typeof key !== "string" ||
      !/^[a-z0-9-]{1,96}$/.test(key) ||
      typeof minutes !== "number" ||
      !Number.isInteger(minutes) ||
      minutes < 1 ||
      minutes > 145 ||
      !(
        status === "done" ||
        status === "retry" ||
        status === "short" ||
        status === "move"
      )
    )
      return null
    ids.add(id)
    safe.push({ id, key, day, minutes, status })
  }
  return {
    slots: [...slots], reserve, off: [...new Set(off)], records: safe,
    ...(week ? { week: { monday: week.monday, slots: [...week.slots] } } : {}),
  }
}

export function readSavedPlan(value: unknown): SavedPlan | null {
  const prefs = parsePreferences(value)
  if (!prefs || !isRecord(value) || typeof value.revision !== "string")
    return null
  return { ...prefs, revision: value.revision }
}

// Scale only active days. Fifteen-minute steps give exact weekly totals,
// including weeks with uneven weekday and weekend availability.
export function resizeWeek(slots: number[], hours: number) {
  const result = slots.map(() => 0)
  if (hours * 60 > slots.filter(Boolean).length * 600) return null
  for (let step = 0; step < hours * 4; step++) {
    const i = slots.reduce((best, weight, j) => {
      if (!weight || result[j] >= 600) return best
      return best < 0 ||
        (result[j] + 7.5) / weight < (result[best] + 7.5) / slots[best]
        ? j
        : best
    }, -1)
    if (i < 0) return null
    result[i] += 15
  }
  return result
}

export function defaultPreferences(hours: number | null): Preferences {
  const goal = Math.round(hours ?? 12)
  const weights = goal >= 15 ? [2, 2, 2, 2, 2, 4, 0] : [2, 2, 2, 2, 2, 4, 2]
  return {
    slots: resizeWeek(weights, goal)!,
    reserve: false,
    off: [],
    records: [],
  }
}
