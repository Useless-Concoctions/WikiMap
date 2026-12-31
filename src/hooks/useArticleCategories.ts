'use client'

import { useState, useEffect, useMemo } from 'react'
import { WikiGeoResult } from '@/types'
import { fetchCategoriesForPages } from '@/lib/wikipedia'
import { EMOJI_FILTERS, articleMatchesFilter } from '@/lib/emojiFilters'

// Persistent cache outside the hook to survive re-renders and unmounts
const globalCategoryCache = new Map<number, string[]>()
const globalLengthCache = new Map<number, number>()

export function useArticleCategories(articles: WikiGeoResult[]) {
  const [fetchedCount, setFetchedCount] = useState(0)

  // Ingest articles that arrived with categories/length from the unified endpoint
  for (const a of articles) {
    if (a.categories && a.categories.length > 0 && !globalCategoryCache.has(a.pageid)) {
      globalCategoryCache.set(a.pageid, a.categories)
    }
    if (typeof a.length === 'number' && !globalLengthCache.has(a.pageid)) {
      globalLengthCache.set(a.pageid, a.length)
    }
  }

  const missingIds = useMemo(() => {
    void fetchedCount
    return articles.filter((a) => !globalCategoryCache.has(a.pageid)).map((a) => a.pageid)
  }, [articles, fetchedCount])

  const loading = missingIds.length > 0

  useEffect(() => {
    if (missingIds.length === 0) return

    let cancelled = false

    fetchCategoriesForPages(missingIds)
      .then(({ categories, lengths }) => {
        if (!cancelled) {
          categories.forEach((cats, id) => globalCategoryCache.set(id, cats))
          lengths.forEach((len, id) => globalLengthCache.set(id, len))
          setFetchedCount((c) => c + 1)
        }
      })
      .catch((err) => {
        console.error('Failed to fetch categories:', err)
      })

    return () => {
      cancelled = true
    }
  }, [missingIds])

  const categoriesByPageId = useMemo(() => {
    void fetchedCount
    const map = new Map<number, string[]>()
    for (const a of articles) {
      const cats = globalCategoryCache.get(a.pageid) ?? a.categories
      if (cats) map.set(a.pageid, cats)
    }
    return map
  }, [articles, fetchedCount])

  const lengthByPageId = useMemo(() => {
    void fetchedCount
    const map = new Map<number, number>()
    for (const a of articles) {
      const len = globalLengthCache.get(a.pageid) ?? a.length
      if (typeof len === 'number') map.set(a.pageid, len)
    }
    return map
  }, [articles, fetchedCount])

  // derive emojis for each article based on its categories
  const emojiByPageId = new Map<number, string>()
  categoriesByPageId.forEach((cats, id) => {
    const match = EMOJI_FILTERS.find((f) => articleMatchesFilter(cats, f))
    if (match) emojiByPageId.set(id, match.emoji)
  })

  return { categoriesByPageId, lengthByPageId, emojiByPageId, loading }
}
