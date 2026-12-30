"use client"

import { useMemo, useSyncExternalStore } from "react"
import { newestTarget, practiceResumeStorageKey, type PracticeTarget } from "@/lib/practice-resume"

function watchCheckpoint(notify: () => void) {
  window.addEventListener("storage", notify)
  window.addEventListener("pageshow", notify)
  return () => {
    window.removeEventListener("storage", notify)
    window.removeEventListener("pageshow", notify)
  }
}

function readCheckpoint(userId: string) {
  try {
    return userId ? window.localStorage.getItem(practiceResumeStorageKey(userId)) : null
  } catch {
    return null
  }
}

export function usePracticeCheckpoint(owner: string) {
  return useSyncExternalStore(watchCheckpoint, () => readCheckpoint(owner), () => null)
}

export function usePracticeTarget(owner: string, server: PracticeTarget) {
  const raw = usePracticeCheckpoint(owner)
  return useMemo(() => newestTarget(server, raw, owner), [owner, raw, server])
}

// Another tab can start a drill while a study block is being checked off.
export function targetAfterCheckIn(owner: string, server: PracticeTarget) {
  return newestTarget(server, readCheckpoint(owner), owner)
}
