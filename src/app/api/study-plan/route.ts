import { createSupabaseServer } from "@/lib/supabase/server"
import { getUserStateForWrite, patchUserState } from "@/lib/user-state"
import {
  defaultPreferences,
  parsePreferences,
  validSlots,
  readSavedPlan,
  validDay,
} from "@/lib/planner-preferences"
import { availability, planThisWeek } from "@/lib/weekly-planner"
import { normalizeWeeklyHoursTarget } from "@/lib/study-hours"
import { getUserTz } from "@/lib/tz"
import { localDayIso } from "@/lib/utils"

function fail(error: string, status: number) {
  return Response.json({ error }, { status })
}

function usualSchedule(hours: unknown) {
  return defaultPreferences(normalizeWeeklyHoursTarget(hours))
}

export async function GET() {
  const supabase = await createSupabaseServer()
  const { data: { user }, error } = await supabase.auth.getUser()
  if (!user || error) return fail("Sign in to edit this plan.", 401)
  const { state, errored } = await getUserStateForWrite(supabase, user)
  const saved = readSavedPlan(state.weekly_planner)
  if (errored || (state.weekly_planner != null && !saved))
    return fail("Could not read your plan.", 503)
  const prefs = saved ?? usualSchedule(user.user_metadata?.onboarding?.weeklyHours)
  const date = user.user_metadata?.exam_date
  const today = localDayIso(new Date(), await getUserTz())
  const week = availability(prefs, today, validDay(date) ? date : null)
  return Response.json(
    { ...week, today, owner: user.id, revision: saved?.revision ?? null, usual: prefs.slots },
    { headers: { "Cache-Control": "private, no-store" } }
  )
}

export async function POST(request: Request) {
  if (
    !request.headers.get("content-type")?.includes("application/json") ||
    request.headers.get("sec-fetch-site") === "cross-site"
  )
    return fail("Invalid request", 403)
  const supabase = await createSupabaseServer()
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()
  if (!user || error) return fail("Sign in to edit this plan.", 401)

  const raw = await request.text()
  if (raw.length > 150000) return fail("Plan too large.", 413)
  let body
  try {
    body = JSON.parse(raw)
  } catch {
    return fail("Invalid request", 400)
  }
  const weekly = body?.weekSlots !== undefined
  if (weekly && (!validSlots(body.weekSlots) || body.examDate !== undefined || body.plan !== undefined))
    return fail("Invalid weekly hours.", 400)
  const edited = weekly ? null : parsePreferences(body?.plan)
  if (!weekly && !edited) return fail("Invalid schedule.", 400)
  const today = localDayIso(new Date(), await getUserTz())
  if (body.owner !== user.id || body.today !== today)
    return fail(
      "Your session or study day changed. Reload before editing.",
      409
    )
  const date = body.examDate
  if (date !== undefined && date !== null && (!validDay(date) || date < today))
    return fail("Choose a valid exam date.", 400)

  const { state, errored } = await getUserStateForWrite(supabase, user)
  if (errored) return fail("Could not read your plan. Nothing was saved.", 503)
  const saved = readSavedPlan(state.weekly_planner)
  if (
    (state.weekly_planner != null && !saved) ||
    (saved?.revision ?? null) !== body.revision ||
    (date !== undefined &&
      (user.user_metadata?.exam_date ?? null) !== body.previousDate)
  )
    return fail("Your plan changed elsewhere. Reload before editing.", 409)

  // Never accept a client's copy of existing work when only hours change.
  const currentExam = user.user_metadata?.exam_date
  const plan = edited ?? planThisWeek(
    saved ?? usualSchedule(user.user_metadata?.onboarding?.weeklyHours),
    today,
    validDay(currentExam) ? currentExam : null,
    body.weekSlots
  )
  // An older tab editing the recurring template must not clear this week's hours.
  if (edited) {
    if (saved?.week) plan.week = saved.week
    else delete plan.week
  }

  // The seeded database merge patches just this one top-level key. Never
  // round-trip the student's full state, even when editing a single day.
  const revision = crypto.randomUUID()
  const result = await patchUserState(
    supabase,
    user,
    { weekly_planner: { ...plan, revision } },
    { preserveLegacy: true }
  )
  if (result.error) return fail("Could not save the schedule. Try again.", 503)
  if (date !== undefined) {
    const { error: dateError } = await supabase.auth.updateUser({
      data: { exam_date: date },
    })
    if (dateError) return Response.json({ revision, dateError: true })
  }
  return Response.json({ revision })
}
