import { createSupabaseServer } from "@/lib/supabase/server"
import { blockIfNoAccess } from "@/lib/entitlements"
import { getUserStateForWrite, patchUserState } from "@/lib/user-state"
import { getChapterBySlug } from "@/lib/content"
import { cardsFor, chapterPool } from "@/lib/chapter-recall"
import { sameQuestionOrder } from "@/lib/chapter-set-version"
import {
  parseRecord,
  readRating,
  reviewKey,
  reviewKinds,
  nextRating,
  recallKey,
} from "@/lib/study-review"

export async function POST(request: Request) {
  const supabase = await createSupabaseServer()
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()
  if (error || !user)
    return Response.json({ error: "Sign in again." }, { status: 401 })
  const blocked = await blockIfNoAccess(supabase, user)
  if (blocked) return blocked
  const body = await request.json().catch(() => null)
  const invalid = () =>
    Response.json({ error: "Invalid chapter activity." }, { status: 400 })
  if (!body || typeof body.slug !== "string" || body.owner !== user.id)
    return invalid()
  const chapter = getChapterBySlug(body.slug)
  if (!chapter) return invalid()
  const { state, errored } = await getUserStateForWrite(supabase, user)
  const unavailable = () =>
    Response.json({ error: "Could not sync. Please retry." }, { status: 503 })
  if (errored) return unavailable()

  if (body.kind === "card") {
    if (
      typeof body.known !== "boolean" ||
      !cardsFor(chapter).some((card) => card.id === body.id)
    )
      return invalid()
    const key = recallKey(chapter.slug, body.id)
    const rating = nextRating(readRating(state[key]), body.known, Date.now())
    const saved = await patchUserState(
      supabase,
      user,
      { [key]: rating },
      { preserveLegacy: true }
    )
    return saved.error ? unavailable() : Response.json({ ok: true, rating })
  }
  const kind = reviewKinds.find((k) => k === body.kind)
  const record = parseRecord(body.record)
  if (!kind || !record) return invalid()
  const key = reviewKey(chapter.slug, kind)
  const previous = parseRecord(state[key])
  if (kind === "full" || kind === "later") {
    if (kind === "full" ? record.ids.length !== 8 : record.ids.length > 3)
      return invalid()
    const bank = chapterPool(chapter)
    const other = parseRecord(
      state[reviewKey(chapter.slug, kind === "full" ? "later" : "full")]
    )
    if (record.ids.some((id) => !bank.includes(id) || other?.ids.includes(id)))
      return invalid()
    if (previous) {
      const same = sameQuestionOrder(previous.ids, record.ids)
      if (
        !same ||
        previous.answers.length > record.answers.length ||
        !previous.answers.every((v, i) => v === record.answers[i])
      )
        return Response.json(
          { error: "Reload this chapter for your latest attempt." },
          { status: 409 }
        )
      if (previous.answers.length === record.answers.length)
        return Response.json({ ok: true })
    }
  } else {
    const set = chapter.problemSets.find((s) => s.difficulty === kind)
    if (
      !record.done ||
      !set ||
      ![set.questionIds, set.previousQuestionIds].some(
        (ids) => ids && sameQuestionOrder(ids, record.ids)
      )
    )
      return invalid()
  }
  const saved = await patchUserState(
    supabase,
    user,
    { [key]: { ...record, at: Date.now() } },
    { preserveLegacy: true }
  )
  return saved.error ? unavailable() : Response.json({ ok: true })
}
