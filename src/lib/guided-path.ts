import { isChapterRead } from "./chapter-progress-merge"
import type { ParsedChapter } from "./content"

/** Reading ahead earns credit for that chapter, never for the ones in between. */
export function pickNextChapters<T extends { slug: string }>(
  chapters: T[],
  isRead: (chapter: T) => boolean,
) {
  const unread = chapters.filter(ch => !isRead(ch))
  // Keep the optional welcome from displacing a student already through
  // the first two lessons. Never defer a teaching chapter.
  const deferWelcome = unread[0]?.slug === "gmat-welcome" &&
    chapters.length >= 3 && isRead(chapters[1]) && isRead(chapters[2])
  const skippedEarlier = deferWelcome ? unread.slice(0, 1) : []
  const forward = unread.slice(skippedEarlier.length)
  const readingQueue = [...forward, ...skippedEarlier]
  return {
    nextUp: readingQueue[0] ?? null,
    upcoming: (forward.length ? forward : skippedEarlier).slice(0, 3),
    readingQueue,
    skippedEarlier,
  }
}

export function guidedPathFor(chapters: ParsedChapter[], progress: unknown) {
  const entries = progress as Record<string, { sectionsRead?: Record<string, boolean> }> | null
  const read = new Set(chapters
    .filter(ch => isChapterRead(ch.sections, entries?.[ch.slug]?.sectionsRead))
    .map(ch => ch.slug))
  const path = pickNextChapters(chapters, ch => read.has(ch.slug))
  // Weakness signals may prioritise review or the current lesson. They
  // cannot pull a later chapter into today's assignment.
  const stop = path.nextUp && !path.skippedEarlier.includes(path.nextUp)
    ? chapters.indexOf(path.nextUp) + 1
    : chapters.length
  const eligible = new Set(chapters.slice(0, stop).map(ch => ch.slug))
  return { ...path, read, eligible }
}
