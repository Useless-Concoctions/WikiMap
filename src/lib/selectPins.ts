import { MapBounds, WikiGeoResult } from '@/types'
import { CLOSE_UP_ZOOM } from '@/lib/zoom'

const MAX_CLOSE_UP_PINS = 100
const GRID = 7

interface PinOptions {
  articles: WikiGeoResult[]
  bounds: MapBounds
  zoom: number
  lengthByPageId: Map<number, number>
  selectedArticle: WikiGeoResult | null
}

/** Choose which articles get a pin, so they cover the screen without piling up. */
export function selectPins({ articles, bounds, zoom, lengthByPageId, selectedArticle }: PinOptions): WikiGeoResult[] {
  const centerLat = (bounds.north + bounds.south) / 2
  const centerLon = (bounds.east + bounds.west) / 2
  const importanceWeight = Math.max(0, (15 - zoom) / 10)

  // Lower is better: close to the center and, when zoomed out, a long article
  const score = (a: WikiGeoResult) => {
    const dist = ((a.lat - centerLat) ** 2 + (a.lon - centerLon) ** 2) * 1e10
    const len = lengthByPageId.get(a.pageid) ?? 1000
    return dist / Math.pow(len, importanceWeight)
  }

  // Articles from earlier views stay in memory, so only rank the ones on screen now
  const inView = articles.filter(
    (a) => a.lat <= bounds.north && a.lat >= bounds.south && a.lon <= bounds.east && a.lon >= bounds.west
  )

  let selected: WikiGeoResult[]

  if (zoom < CLOSE_UP_ZOOM) {
    // Divide the view into cells and pick the best article in each
    const latStep = (bounds.north - bounds.south) / GRID
    const lonStep = (bounds.east - bounds.west) / GRID
    const grid = new Map<string, WikiGeoResult>()

    for (const a of inView) {
      const row = Math.min(GRID - 1, Math.floor((bounds.north - a.lat) / latStep))
      const col = Math.min(GRID - 1, Math.floor((a.lon - bounds.west) / lonStep))
      const cellKey = `${row},${col}`
      const existing = grid.get(cellKey)
      if (!existing || score(a) < score(existing)) grid.set(cellKey, a)
    }

    selected = [...grid.values()]
  } else {
    selected = inView.sort((a, b) => score(a) - score(b)).slice(0, MAX_CLOSE_UP_PINS)
  }

  // Keep the open article's pin, unless a category filter hides it
  if (
    selectedArticle &&
    !selected.some((a) => a.pageid === selectedArticle.pageid) &&
    articles.some((a) => a.pageid === selectedArticle.pageid)
  ) {
    selected.push(selectedArticle)
  }

  return selected
}
