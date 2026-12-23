"use client"

import { useRef, useState } from "react"
import Link from "next/link"
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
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

type LibraryCard = Omit<RecallCard, "source"> & Pick<Deck, "slug" | "title" | "section"> & { ready: boolean }

function CardText({ text }: { text: string }) {
  return <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeCaretSup]}>{text}</ReactMarkdown>
}

const pageSize = 20
export function DeckList({ decks, due, library }: { decks: Deck[]; due: number; library?: LibraryCard[] }) {
  const [filter, choose] = useState("All")
  const [search, find] = useState("")
  const [dueOnly, setDueOnly] = useState(false)
  const [limit, setLimit] = useState(pageSize)
  const total = decks.reduce((sum, d) => sum + d.count, 0)
  const query = search.trim().toLowerCase()
  const matches = (section: string, text: string, ready: boolean) =>
    (filter === "All" || section === filter) && (!dueOnly || ready) &&
    text.toLowerCase().includes(query)
  const visible = decks.filter(d => matches(d.section, d.title, d.due > 0))
  const results = library?.filter(c => matches(c.section, c.title + " " + c.front, c.ready))
  const placeholder = library ? "Search cards or chapters" : "Find a chapter"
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
      <nav className={s.views} aria-label="Flashcard library">
        <Link href="/study-plan/flashcards" prefetch={false} aria-current={!library ? "page" : undefined}>
          By chapter <span>{decks.length}</span>
        </Link>
        <Link href="/study-plan/flashcards?view=cards" prefetch={false} aria-current={library ? "page" : undefined}>
          All cards <span>{total}</span>
        </Link>
      </nav>
      <div className={s.filters}>
        <div>
          {["All", "Quant", "Verbal", "DI", "General"].map((section) => (
            <button
              key={section}
              onClick={() => { choose(section); setLimit(pageSize) }}
              aria-pressed={filter === section}
            >
              {section}
            </button>
          ))}
          <label className={s.due}>
            <input type="checkbox" checked={dueOnly} onChange={e => {
              setDueOnly(e.target.checked)
              setLimit(pageSize)
            }} />
            Due now
          </label>
        </div>
        <label className={s.search}>
          <Search size={16} />
          <input
            aria-label={placeholder}
            type="search"
            placeholder={placeholder}
            value={search}
            onChange={(e) => { find(e.target.value); setLimit(pageSize) }}
          />
        </label>
      </div>
      {results ? results.slice(0, limit).map(card => (
        <details key={card.slug + ":" + card.id} className={s.lookup}>
          <summary>
            <small>{card.section} · {card.title}{card.ready && <b>Due</b>}</small>
            <CardText text={card.front} />
            <ChevronDown size={18} aria-hidden />
          </summary>
          <div className={s.back}><CardText text={card.back} /></div>
          <div className={s.links}>
            <Link prefetch={false} href={"/chapters/" + card.slug + "#" + card.sectionId}>
              <BookOpen size={15} /> Read section
            </Link>
            <Link prefetch={false} href={"/study-plan/flashcards?chapter=" + card.slug}>
              Study deck <ArrowRight size={15} />
            </Link>
          </div>
        </details>
      )) : visible.map((deck) => (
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
      {results && results.length > limit && (
        <button className={s.more} onClick={() => setLimit(limit + pageSize)}>
          Show more ({limit} of {results.length}) <ChevronDown size={16} />
        </button>
      )}
      {!(results ?? visible).length && (
        <div className={s.empty} role="status">
          {dueOnly ? "No cards due for this selection." : library ? "No matching flashcards." : "No matching chapters."}
          <button onClick={() => { find(""); choose("All"); setDueOnly(false); setLimit(pageSize) }}>Clear filters</button>
        </div>
      )}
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
        <div className={s.links}>
          <Link href="/study-plan/flashcards"><Layers size={16} /> Flashcards</Link>
          <Link href="/study-plan">Study plan <ArrowRight size={16} /></Link>
        </div>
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
          <CardText text={card.front} />
        </div>
        {face && (
          <div className={s.back}>
            <CardText text={card.back} />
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
