import { useIsFetching } from "@tanstack/react-query"
import { useEffect, useRef } from "react"
import { useLocation } from "react-router"

export const STREAK_KEY = "mito:error-streak"
export const STREAK_RESET_MS = 10_000

export type StreakDeps = { storage: Storage; loadId: number }

type Streak = { url: string; count: number; loadId: number }

/** A storage that keeps nothing, for a tab whose sessionStorage cannot be read */
const noStorage: Storage = {
  length: 0,
  clear: () => undefined,
  getItem: () => null,
  key: () => null,
  removeItem: () => undefined,
  setItem: () => undefined,
}

/** The tab's sessionStorage; reading it throws where storage is blocked */
function tabStorage(): Storage {
  try {
    return window.sessionStorage
  } catch {
    return noStorage
  }
}

function resolveDeps(deps?: StreakDeps): StreakDeps {
  return deps ?? { storage: tabStorage(), loadId: performance.timeOrigin }
}

function read(storage: Storage): Streak | null {
  try {
    const raw = storage.getItem(STREAK_KEY)
    if (raw === null) return null
    const value: unknown = JSON.parse(raw)
    if (typeof value !== "object" || value === null) return null
    const { url, count, loadId } = value as Record<string, unknown>
    if (
      typeof url !== "string" ||
      typeof count !== "number" ||
      typeof loadId !== "number"
    ) {
      return null
    }
    return { url, count, loadId }
  } catch {
    return null
  }
}

function write(storage: Storage, streak: Streak): void {
  try {
    storage.setItem(STREAK_KEY, JSON.stringify(streak))
  } catch {
    // storage unavailable: the count is lost, the page still works
  }
}

function clear(storage: Storage): void {
  try {
    storage.removeItem(STREAK_KEY)
  } catch {
    // storage unavailable
  }
}

/** One failure per load of the document: the same load counts once */
export function recordFailure(url: string, deps?: StreakDeps): number {
  const { storage, loadId } = resolveDeps(deps)
  const current = read(storage)
  if (current?.url !== url) {
    write(storage, { url, count: 1, loadId })
    return 1
  }
  if (current.loadId === loadId) return current.count
  const count = current.count + 1
  write(storage, { url, count, loadId })
  return count
}

export function recordSuccess(url: string, deps?: StreakDeps): void {
  const { storage } = resolveDeps(deps)
  const current = read(storage)
  if (current && current.url !== url) clear(storage)
}

export function useStreakReset(deps?: StreakDeps): void {
  const { pathname, search } = useLocation()
  const url = pathname + search
  const fetching = useIsFetching()
  const depsRef = useRef(deps)
  depsRef.current = deps

  useEffect(() => {
    recordSuccess(url, depsRef.current)
  }, [url])

  const idle = fetching === 0
  useEffect(() => {
    if (!idle) return
    const timer = setTimeout(() => {
      clear(resolveDeps(depsRef.current).storage)
    }, STREAK_RESET_MS)
    return () => clearTimeout(timer)
  }, [idle, url])
}
