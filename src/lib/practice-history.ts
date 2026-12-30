import "server-only"
import type { SupabaseClient } from "@supabase/supabase-js"
import { reportDataFailure } from "@/lib/server-data-observability"

export interface ChapterAttempt {
  sessionId: string
  lastCorrect: number
  lastTotal: number
  attempts: number
}

/** Don't treat a truncated or failed query as evidence that a test is new. */
export async function loadChapterAttempts(supabase: SupabaseClient, userId: string) {
  const attempts: Record<string, ChapterAttempt> = {}
  let offset = 0
  let expected: number | null = null
  try {
    for (let page = 0; page < 100; page++) {
      const { data, error, count } = await supabase
        .from("practice_sessions")
        .select("id, slug, correct_count, total_questions", { count: "exact" })
        .eq("user_id", userId)
        .like("slug", "ch-%")
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .range(offset, offset + 499)
      if (error) throw error
      if (!data || count == null || (expected !== null && expected !== count)) break
      expected = count
      for (const row of data) {
        const previous = attempts[row.slug]
        if (previous) previous.attempts++
        else attempts[row.slug] = {
          sessionId: row.id,
          lastCorrect: row.correct_count ?? 0,
          lastTotal: row.total_questions ?? 0,
          attempts: 1,
        }
      }
      offset += data.length
      if (offset === expected) return { attempts, incomplete: false }
      if (!data.length || offset > expected) break
    }
    throw new Error("Incomplete chapter test history")
  } catch (error) {
    reportDataFailure(error, { surface: "practice", operation: "chapter-history", table: "practice_sessions" })
    return { attempts, incomplete: true }
  }
}
