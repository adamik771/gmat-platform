"use client"

import { useRef, useState } from "react"
import Link from "next/link"
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronRight,
  RotateCcw,
  Search,
  Layers,
} from "lucide-react"
import ReactMarkdown from "react-markdown"
import remarkGfm from "remark-gfm"
import rehypeCaretSup from "@/lib/rehype-caret-sup"
import type { Deck, RecallCard } from "@/lib/study-review"
import s from "./cards.module.css"

export function DeckList({ decks, due }: { decks: Deck[]; due: number }) {
  const [filter, choose] = useState("All")
  const [search, find] = useState("")
  const visible = decks.filter(
    (d) =>
      (filter === "All" || d.section === filter) &&
      d.title.toLowerCase().includes(search.trim().toLowerCase())
  )
  return (
    <>
      {due > 0 && (
        <Link
          href="/study-plan/flashcards?today=1"
          prefetch={false}
          className={s.today}
        >
          <Layers />
          <span>
            Today’s review<small>From chapters you’ve studied</small>
          </span>
          <b>Review {due}</b>
          <ArrowRight />
        </Link>
      )}
      <div className={s.filters}>
        <div>
          {["All", "Quant", "Verbal", "DI", "General"].map((section) => (
            <button
              key={section}
              onClick={() => choose(section)}
              aria-pressed={filter === section}
            >
              {section}
            </button>
          ))}
        </div>
        <label>
          <Search size={16} />
          <input
            aria-label="Find a chapter"
            type="search"
            placeholder="Find a chapter"
            value={search}
            onChange={(e) => find(e.target.value)}
          />
        </label>
      </div>
      {visible.map((deck) => (
        <Link
          key={deck.slug}
          className={s.row}
          prefetch={false}
          href={"/study-plan/flashcards?chapter=" + deck.slug}
        >
          <small>{deck.section}</small>
          <span>{deck.title}</span>
          <small>
            {deck.count} {deck.count === 1 ? "card" : "cards"}
          </small>
          <b>
            {deck.due
              ? deck.due + " due"
              : deck.started
                ? "Up to date"
                : "Study"}
          </b>
          <ChevronRight size={16} />
        </Link>
      ))}
      {!visible.length && <p>No matching chapters.</p>}
    </>
  )
}

type Card = RecallCard & { slug: string; title: string }
export function ReviewDeck({
  initial,
  owner,
}: {
  initial: Card[]
  owner: string
}) {
  const [cards, queue] = useState(initial)
  const [face, reveal] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, fail] = useState(false)
  const lock = useRef(false)
  const card = cards[0]
  if (!card)
    return (
      <section className={s.complete}>
        <Check size={28} />
        <h2>
          {initial.length ? "Review complete" : "Today’s review is complete"}
        </h2>
        <Link href="/study-plan">
          Back to study plan <ArrowRight size={16} />
        </Link>
      </section>
    )
  async function rate(known: boolean) {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    fail(false)
    try {
      const res = await fetch("/api/study-review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "card",
          slug: card.slug,
          id: card.id,
          owner,
          known,
        }),
        keepalive: true,
      })
      if (!res.ok || !(await res.json()).ok) throw Error()
      queue((previous) =>
        known ? previous.slice(1) : [...previous.slice(1), card]
      )
      reveal(false)
    } catch {
      fail(true)
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  const current = initial.length - cards.length
  return (
    <div className={s.study}>
      <div className={s.source}>
        <span>{card.source}</span>
        <span>
          {current} of {initial.length} recalled
        </span>
      </div>
      <progress value={current} max={initial.length} />
      <section key={card.id} className={s.card} aria-live="polite">
        <div className={s.front}>
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            rehypePlugins={[rehypeCaretSup]}
          >
            {card.front}
          </ReactMarkdown>
        </div>
        {face && (
          <div className={s.back}>
            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              rehypePlugins={[rehypeCaretSup]}
            >
              {card.back}
            </ReactMarkdown>
          </div>
        )}
      </section>
      {error && (
        <p role="alert">
          Couldn’t save this card. Check your connection and try again.
        </p>
      )}
      <div className={s.actions}>
        <Link href={"/chapters/" + card.slug + "#" + card.sectionId}>
          <BookOpen size={16} />
          Read section
        </Link>
        {face ? (
          <>
            <button disabled={busy} onClick={() => rate(false)}>
              <RotateCcw size={16} />
              Again
            </button>
            <button disabled={busy} onClick={() => rate(true)}>
              <Check size={16} />
              Got it
            </button>
          </>
        ) : (
          <button onClick={() => reveal(true)}>
            Reveal answer <ArrowRight size={16} />
          </button>
        )}
      </div>
    </div>
  )
}
