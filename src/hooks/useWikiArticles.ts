'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { MapBounds, WikiGeoResult } from '@/types'
import { fetchArticlesInBounds } from '@/lib/wikipedia'
import { CLOSE_UP_ZOOM } from '@/lib/zoom'

const DEBOUNCE_MS = 300
const CACHE_TTL_MS = 24 * 60 * 60 * 1000 // 24 hours — skip re-fetch if data is fresh
const CACHE_MAX_ENTRIES = 50
const MAX_ARTICLES_IN_MEMORY = 1000

interface CacheEntry {
  articles: WikiGeoResult[]
  cachedAt: number
}

const CACHE_VERSION = 'v9'

/**
 * Snap the viewport to a grid that gets finer as you zoom in, so small pans share
 * a cache entry but moving to a new area doesn't reuse the old area's articles.
 */
function boundsKey(b: MapBounds, zoom: number): string {
  const step = 0.05 / 2 ** (zoom - 12)
  const edges = [b.south, b.west, b.north, b.east].map((n) => Math.round(n / step))
  return `wiki_cache_${CACHE_VERSION}_${zoom}|${edges.join('|')}`
}

function readCache(key: string): CacheEntry | null {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return null
    return JSON.parse(raw) as CacheEntry
  } catch {
    return null
  }
}

function writeCache(key: string, articles: WikiGeoResult[]) {
  try {
    const cacheKeys = Object.keys(localStorage).filter((k) => k.startsWith('wiki_cache_'))
    const isCurrent = (k: string) => k.startsWith(`wiki_cache_${CACHE_VERSION}_`)
    cacheKeys.filter((k) => !isCurrent(k)).forEach((k) => localStorage.removeItem(k))

    const oldestFirst = cacheKeys
      .filter((k) => isCurrent(k) && k !== key)
      .map((k) => ({ key: k, cachedAt: readCache(k)?.cachedAt ?? 0 }))
      .sort((a, b) => a.cachedAt - b.cachedAt)
      .map((e) => e.key)
    while (oldestFirst.length >= CACHE_MAX_ENTRIES) localStorage.removeItem(oldestFirst.shift()!)

    const value = JSON.stringify({ articles, cachedAt: Date.now() } satisfies CacheEntry)
    for (;;) {
      try {
        localStorage.setItem(key, value)
        return
      } catch {
        // Storage is full: make room by dropping the oldest entry, then try again
        const oldest = oldestFirst.shift()
        if (!oldest) return
        localStorage.removeItem(oldest)
      }
    }
  } catch {
    // Storage unavailable — not critical
  }
}

// Wikipedia rejects nearby-article lookups on areas much wider than this
const MAX_QUADRANT_DEGREES = 0.18

async function fetchSpread(bounds: MapBounds, zoom: number): Promise<WikiGeoResult[]> {
  const quadrantDegrees = Math.max(bounds.north - bounds.south, bounds.east - bounds.west) / 2
  // Close-up views hold few enough articles for one request. Wide views get a single
  // search for well-known places, which is already spread out.
  if (zoom >= CLOSE_UP_ZOOM || quadrantDegrees > MAX_QUADRANT_DEGREES) {
    return fetchArticlesInBounds(bounds.north, bounds.south, bounds.east, bounds.west)
  }

  // In between: split into quadrants and fetch each independently so we get
  // geographic spread instead of 150 articles all clustered around the center.
  const midLat = (bounds.north + bounds.south) / 2
  const midLon = (bounds.east + bounds.west) / 2
  const quadrants: MapBounds[] = [
    { north: bounds.north, south: midLat, east: midLon, west: bounds.west },
    { north: bounds.north, south: midLat, east: bounds.east, west: midLon },
    { north: midLat, south: bounds.south, east: midLon, west: bounds.west },
    { north: midLat, south: bounds.south, east: bounds.east, west: midLon },
  ]
  const results = await Promise.all(
    quadrants.map((q) => fetchArticlesInBounds(q.north, q.south, q.east, q.west))
  )
  const seen = new Set<number>()
  return results.flat().filter((a) => {
    if (seen.has(a.pageid)) return false
    seen.add(a.pageid)
    return true
  })
}

export function useWikiArticles(bounds: MapBounds | null, zoom: number) {
  const [articles, setArticles] = useState<WikiGeoResult[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const mergeArticles = useCallback((newArticles: WikiGeoResult[]) => {
    setArticles((prev) => {
      const combined = [...newArticles, ...prev]
      const seen = new Set<number>()
      const unique = combined.filter((a) => {
        if (seen.has(a.pageid)) return false
        seen.add(a.pageid)
        return true
      })
      // Keep only the most recent set of articles within memory limit
      return unique.slice(0, MAX_ARTICLES_IN_MEMORY)
    })
  }, [])

  const north = bounds?.north
  const south = bounds?.south
  const east = bounds?.east
  const west = bounds?.west

  useEffect(() => {
    if (
      north === undefined ||
      south === undefined ||
      east === undefined ||
      west === undefined
    ) {
      return
    }

    const currentBounds: MapBounds = { north, south, east, west }
    const key = boundsKey(currentBounds, zoom)
    const cached = readCache(key)

    // Always show cached data immediately so the map isn't blank
    if (cached) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage can only be read after mount
      mergeArticles(cached.articles)

      // If the cache is still fresh, skip the network fetch entirely
      if (Date.now() - cached.cachedAt < CACHE_TTL_MS) return
    }

    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(async () => {
      setLoading(true)
      setError(null)
      try {
        const results = await fetchSpread(currentBounds, zoom)
        mergeArticles(results)
        writeCache(key, results)
      } catch (e) {
        console.error('Wiki fetch error:', e)
        setError(e instanceof Error ? e.message : 'Failed to fetch articles')
      } finally {
        setLoading(false)
      }
    }, DEBOUNCE_MS)

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
  }, [north, south, east, west, zoom, mergeArticles])

  return { articles, loading, error }
}
