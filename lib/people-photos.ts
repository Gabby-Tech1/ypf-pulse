"use client"
/**
 * Profile photos for people shown by name anywhere in the app.
 *
 *   usePersonPhoto(id)   photo URL for a constituent id (or null / undefined while loading)
 *   prefetchPhotos(ids)  warm the cache for a list you are about to render
 *
 * Ids asked for in the same moment are sent as ONE call to
 * GET /core/people/photos?ids=a,b,c (max 100 per call). Answers are cached in
 * memory for the session. Only people who have a photo come back; everyone
 * else is remembered as "no photo" so we never ask twice. In demo mode nothing
 * is fetched (initials only). Never throws.
 * Keep this file identical in every YPF app.
 */
import { useEffect, useSyncExternalStore } from "react"
import { apiFetch } from "@/lib/platform/api-auth"
import { DATA_SOURCE } from "@/lib/data"

export const MAX_IDS_PER_CALL = 100
const BATCH_DELAY_MS = 15

/** string = photo URL, null = known to have none. Missing = not asked yet. */
const cache = new Map<string, string | null>()
const queued = new Set<string>()
const listeners = new Set<() => void>()
let timer: ReturnType<typeof setTimeout> | null = null

/** Splits ids into calls of at most `size`. Pure; exported for tests. */
export function chunkIds(ids: string[], size = MAX_IDS_PER_CALL): string[][] {
  const out: string[][] = []
  for (let i = 0; i < ids.length; i += size) out.push(ids.slice(i, i + size))
  return out
}

/** The ids worth asking for: non-empty, unique, not already cached. Pure; exported for tests. */
export function idsToFetch(ids: Array<string | null | undefined>, known: { has(id: string): boolean }): string[] {
  const seen = new Set<string>()
  for (const id of ids) if (id && !known.has(id)) seen.add(id)
  return [...seen]
}

function notify() {
  for (const l of listeners) l()
}

async function sendBatch(ids: string[]) {
  try {
    const found = await apiFetch<Record<string, string> | null>(`/core/people/photos?ids=${ids.map(encodeURIComponent).join(",")}`)
    for (const id of ids) cache.set(id, found?.[id] || null)
  } catch {
    for (const id of ids) cache.set(id, null)
  }
}

function flush() {
  timer = null
  const ids = [...queued]
  queued.clear()
  Promise.all(chunkIds(ids).map(sendBatch)).then(notify, notify)
}

/** Ask for these people's photos (batched with anything else asked for right now). */
export function prefetchPhotos(ids: Array<string | null | undefined>): void {
  if (DATA_SOURCE !== "api" || typeof window === "undefined") return
  let added = false
  for (const id of idsToFetch(ids, cache)) {
    if (queued.has(id)) continue
    cache.set(id, null) // placeholder so nobody asks twice while this is in flight
    queued.add(id)
    added = true
  }
  if (added && !timer) timer = setTimeout(flush, BATCH_DELAY_MS)
}

function subscribe(cb: () => void) {
  listeners.add(cb)
  return () => void listeners.delete(cb)
}

/** The person's photo URL, or null when they have none (or it is still loading). */
export function usePersonPhoto(id?: string | null): string | null {
  const photo = useSyncExternalStore(
    subscribe,
    () => (id ? cache.get(id) ?? null : null),
    () => null,
  )
  useEffect(() => {
    if (id) prefetchPhotos([id])
  }, [id])
  return photo
}
