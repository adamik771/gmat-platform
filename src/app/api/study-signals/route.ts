import { createSupabaseServer } from "@/lib/supabase/server"
import { blockIfNoAccess } from "@/lib/entitlements"
import { getUserStateForWrite, patchUserState, type UserState } from "@/lib/user-state"
import { getChapterBySlug } from "@/lib/content"
import { readSet, readTime, paceKey, officialKey } from "@/lib/study-signals"

export async function POST(request: Request) {
  const invalid = () => Response.json({ error: "Check the chapter and values." }, { status: 400 })
  const unavailable = () => Response.json({ error: "Save not confirmed. Please try again." }, { status: 503 })
  if (request.headers.get("sec-fetch-site") === "cross-site" ||
      request.headers.get("content-type")?.split(";")[0] !== "application/json") return invalid()
  const supabase = await createSupabaseServer()
  const { data: { user }, error } = await supabase.auth.getUser()
  if (error || !user) return Response.json({ error: "Sign in again." }, { status: 401 })
  const blocked = await blockIfNoAccess(supabase, user)
  if (blocked) return blocked
  const body = await request.json().catch(() => null)
  if (!body || body.owner !== user.id || typeof body.slug !== "string") return invalid()
  const chapter = getChapterBySlug(body.slug)
  if (!chapter || chapter.section === "General") return invalid()
  const patch: UserState = {}
  const at = Date.now()
  if (body.kind === "pace") {
    const section = chapter.sections.find(s => s.id === body.id)
    if (!section) return invalid()
    const time = readTime(body.data, new Set([...section.pretestQuestionIds, ...section.checkQuestionIds]).size)
    if (!time) return invalid()
    patch[paceKey(chapter.slug, section.id)] = time
  } else if (body.kind === "official") {
    const set = readSet(body.data)
    if (!set || !chapter.problemSets.some(s => s.questionIds.length)) return invalid()
    patch[officialKey(chapter.slug)] = { ...set, at }
  } else return invalid()

  const { errored } = await getUserStateForWrite(supabase, user)
  if (errored) return unavailable()
  const saved = await patchUserState(supabase, user, patch, { preserveLegacy: true })
  return saved.error ? unavailable() : Response.json({ ok: true, at })
}
