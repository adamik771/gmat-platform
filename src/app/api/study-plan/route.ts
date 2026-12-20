import { createSupabaseServer } from "@/lib/supabase/server"
import { getUserStateForWrite, patchUserState } from "@/lib/user-state"
import {
  parsePreferences,
  readSavedPlan,
  validDay,
} from "@/lib/planner-preferences"
import { getUserTz } from "@/lib/tz"
import { localDayIso } from "@/lib/utils"

function fail(error: string, status: number) {
  return Response.json({ error }, { status })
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
  const plan = parsePreferences(body?.plan)
  if (!plan) return fail("Invalid schedule.", 400)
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
