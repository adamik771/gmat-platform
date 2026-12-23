import { getUserTz } from "@/lib/tz"
import Link from "next/link"
import { redirect, notFound } from "next/navigation"
import { ArrowLeft } from "lucide-react"
import { getAllChapters, getChapterBySlug } from "@/lib/content"
import { deckPlan, dueCards } from "@/lib/chapter-recall"
import { getUserStateForWrite } from "@/lib/user-state"
import { createSupabaseServer } from "@/lib/supabase/server"
import { DeckList, ReviewDeck } from "./Flashcards"
import s from "./cards.module.css"

export default async function FlashcardsPage({
  searchParams,
}: {
  searchParams: Promise<{ chapter?: string; today?: string; view?: string }>
}) {
  const { chapter: slug, today, view } = await searchParams
  const supabase = await createSupabaseServer()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect("/login?next=%2Fstudy-plan%2Fflashcards")
  const { state, errored } = await getUserStateForWrite(supabase, user)
  if (errored)
    return (
      <div role="alert">
        Couldn’t load your cards. <a href="/study-plan/flashcards">Retry</a>
      </div>
    )
  const now = new Date().getTime()
  const chapter = slug ? getChapterBySlug(slug) : null
  if (slug && !chapter) notFound()
  const round = today === "1" && !chapter
  const browse = !chapter && !round
  const { decks, count } = deckPlan(state, now, await getUserTz())
  // Keep the full question text out of the deck directory and review sessions.
  if (browse) {
    const library = view === "cards" ? getAllChapters().flatMap(ch =>
      dueCards(ch, state, now).map(({ id, front, back, sectionId, ready }) => ({
        id, front, back, sectionId, ready, slug: ch.slug, title: ch.title, section: ch.section,
      }))
    ) : undefined
    return (
      <div className={s.root}>
        <h1>Flashcards</h1>
        <DeckList decks={decks} due={count} library={library} />
      </div>
    )
  }
  const cards = (chapter ? [chapter] : getAllChapters())
    .flatMap((ch) =>
      dueCards(ch, state, now)
        .filter((c) => !round || c.ready)
        .map((card) => ({ ...card, slug: ch.slug, title: ch.title }))
    )
    .sort((a, b) => (a.due ?? Infinity) - (b.due ?? Infinity))
  const batch = round ? cards.slice(0, count) : cards
  return (
    <div className={s.root}>
      <nav>
        <Link href="/study-plan/flashcards">
          <ArrowLeft size={16} />
          Flashcards
        </Link>
        {chapter && (
          <Link href={"/chapters/" + chapter.slug}>Open chapter</Link>
        )}
      </nav>
      <h1>{chapter?.title ?? "Today’s flashcards"}</h1>
      <ReviewDeck
        key={user.id + ":" + (slug ?? "today")}
        initial={batch}
        owner={user.id}
      />
    </div>
  )
}
