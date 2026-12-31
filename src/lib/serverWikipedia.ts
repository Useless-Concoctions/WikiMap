import { WikiGeoResult, WikiSummary } from '@/types'

export const WIKIMEDIA_USER_AGENT =
  'WikiMap/1.0 (https://github.com/Useless-Concoctions/WikiMap; educational map app; contact: ryan@ryanisnota.pro)'

export const SERVER_WIKI_HEADERS: HeadersInit = {
  'User-Agent': WIKIMEDIA_USER_AGENT,
  Accept: 'application/json',
}

interface RawMediaWikiPage {
  pageid: number
  title: string
  coordinates?: Array<{ lat: number; lon: number }>
  length?: number
  categories?: Array<{ title: string }>
  extract?: string
  thumbnail?: {
    source: string
    width: number
    height: number
  }
}

interface RawMediaWikiResponse {
  error?: {
    code: string
    info: string
  }
  query?: {
    pages?: Record<string, RawMediaWikiPage>
  }
  continue?: {
    clcontinue?: string
  }
}

const CATEGORY_PREFIX = /^Category:/

function parseMediaWikiPages(
  pagesRecord?: Record<string, RawMediaWikiPage>,
  centerLat?: number,
  centerLon?: number
): WikiGeoResult[] {
  if (!pagesRecord) return []

  const results: WikiGeoResult[] = []

  for (const page of Object.values(pagesRecord)) {
    const coords = page.coordinates?.[0]
    if (!coords || typeof coords.lat !== 'number' || typeof coords.lon !== 'number') {
      continue
    }

    let dist = 0
    if (typeof centerLat === 'number' && typeof centerLon === 'number') {
      dist = ((coords.lat - centerLat) ** 2 + (coords.lon - centerLon) ** 2) * 1e10
    }

    const categories = Array.isArray(page.categories)
      ? page.categories.map((c) => c.title.replace(CATEGORY_PREFIX, ''))
      : []

    results.push({
      pageid: page.pageid,
      title: page.title,
      lat: coords.lat,
      lon: coords.lon,
      dist,
      length: typeof page.length === 'number' ? page.length : 1000,
      categories,
      extract: page.extract,
      thumbnail: page.thumbnail,
    })
  }

  return results
}

/** Run a MediaWiki generator query that returns pages with everything the map needs. */
async function queryPages(
  label: string,
  generatorParams: Record<string, string>,
  { withExtracts = true, retryIfBusy = true } = {}
): Promise<RawMediaWikiResponse> {
  const url = new URL('https://en.wikipedia.org/w/api.php')
  url.search = new URLSearchParams({
    action: 'query',
    ...generatorParams,
    prop: `coordinates|categories|info|pageimages${withExtracts ? '|extracts' : ''}`,
    ...(withExtracts && { exintro: '1', explaintext: '1', exchars: '400' }),
    piprop: 'thumbnail',
    pithumbsize: '400',
    // Without these, Wikipedia only fills in coordinates for the first 10 pages.
    colimit: 'max',
    cllimit: 'max',
    clshow: '!hidden',
    pilimit: 'max',
    format: 'json',
  }).toString()

  const res = await fetch(url.toString(), {
    headers: SERVER_WIKI_HEADERS,
    // A retry must skip the cache, which may hold the "busy" response
    ...(retryIfBusy ? { next: { revalidate: 3600 } } : { cache: 'no-store' as const }),
  })

  if (!res.ok) {
    throw new Error(`Wikipedia ${label} query failed with status ${res.status}`)
  }

  const data: RawMediaWikiResponse = await res.json()
  if (data.error?.code === 'cirrussearch-too-busy-error' && retryIfBusy) {
    await new Promise((resolve) => setTimeout(resolve, 1000))
    return queryPages(label, generatorParams, { withExtracts, retryIfBusy: false })
  }
  if (data.error && data.error.code !== 'toobig') {
    throw new Error(`Wikipedia ${label} query failed: ${data.error.info}`)
  }

  // The page where the category limit ran out has a partial list. Drop it so the client fetches it in full.
  const cutOffPageId = data.continue?.clcontinue?.split('|')[0]
  const cutOffPage = cutOffPageId ? data.query?.pages?.[cutOffPageId] : undefined
  if (cutOffPage) delete cutOffPage.categories

  return data
}

const MAX_WIDE_RADIUS_KM = 5000

/** Distance from the center of the bounds to a corner, in kilometres. */
function boundsRadiusKm(north: number, south: number, east: number, west: number): number {
  const kmPerDegree = 111.32
  const centerLat = (north + south) / 2
  const heightKm = (north - south) * kmPerDegree
  const widthKm = (east - west) * kmPerDegree * Math.cos((centerLat * Math.PI) / 180)
  return Math.min(MAX_WIDE_RADIUS_KM, Math.max(1, Math.ceil(Math.hypot(heightKm, widthKm) / 2)))
}

/** For areas too big for geosearch: well-known articles first, from anywhere inside the bounds. */
async function fetchWideAreaArticles(
  north: number,
  south: number,
  east: number,
  west: number
): Promise<WikiGeoResult[]> {
  const centerLat = (north + south) / 2
  const centerLon = (east + west) / 2
  const radiusKm = boundsRadiusKm(north, south, east, west)

  const data = await queryPages('wide area', {
    generator: 'search',
    gsrsearch: `nearcoord:${radiusKm}km,${centerLat.toFixed(4)},${centerLon.toFixed(4)}`,
    gsrlimit: '150',
  }, { withExtracts: false })
  return parseMediaWikiPages(data.query?.pages, centerLat, centerLon).filter(
    (a) => a.lat <= north && a.lat >= south && a.lon <= east && a.lon >= west
  )
}

export async function fetchServerBoundsArticles(
  requestedNorth: number,
  requestedSouth: number,
  requestedEast: number,
  requestedWest: number
): Promise<WikiGeoResult[]> {
  // Zoomed far out, the map can extend past the edges of the world.
  const north = Math.min(90, requestedNorth)
  const south = Math.max(-90, requestedSouth)
  const east = Math.min(180, requestedEast)
  const west = Math.max(-180, requestedWest)
  if (north <= south || east <= west) return []

  const centerLat = (north + south) / 2
  const centerLon = (east + west) / 2

  const data = await queryPages('bounds', {
    generator: 'geosearch',
    ggsbbox: `${north}|${west}|${south}|${east}`,
    ggslimit: '150',
  }, { withExtracts: false })

  if (data.error?.code === 'toobig') {
    return fetchWideAreaArticles(north, south, east, west)
  }

  return parseMediaWikiPages(data.query?.pages, centerLat, centerLon)
}

export async function fetchServerRadiusArticles(
  lat: number,
  lng: number,
  radiusMeters: number
): Promise<WikiGeoResult[]> {
  const data = await queryPages('radius', {
    generator: 'geosearch',
    ggscoord: `${lat}|${lng}`,
    ggsradius: String(radiusMeters),
    ggslimit: '150',
  })
  return parseMediaWikiPages(data.query?.pages, lat, lng)
}

export async function fetchServerSearchArticles(query: string): Promise<WikiGeoResult[]> {
  const trimmed = query.trim()
  if (!trimmed) return []

  const data = await queryPages('search', {
    generator: 'search',
    gsrsearch: trimmed,
    gsrlimit: '20',
  })
  return parseMediaWikiPages(data.query?.pages)
}

export async function fetchServerArticleSummary(title: string): Promise<WikiSummary> {
  const encoded = encodeURIComponent(title)
  const res = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encoded}`, {
    headers: SERVER_WIKI_HEADERS,
    next: { revalidate: 86400 },
  })

  if (!res.ok) {
    throw new Error(`Wikipedia summary failed with status ${res.status}`)
  }

  return res.json()
}

const SURPRISE_ANCHORS: Array<{ name: string; lat: number; lng: number }> = [
  { name: 'Colosseum, Rome', lat: 41.8902, lng: 12.4922 },
  { name: 'Eiffel Tower, Paris', lat: 48.8584, lng: 2.2945 },
  { name: 'Taj Mahal, India', lat: 27.1751, lng: 78.0421 },
  { name: 'Machu Picchu, Peru', lat: -13.1631, lng: -72.545 },
  { name: 'Great Pyramid of Giza, Egypt', lat: 29.9792, lng: 31.1342 },
  { name: 'Petra, Jordan', lat: 30.3285, lng: 35.4444 },
  { name: 'Acropolis of Athens, Greece', lat: 37.9715, lng: 23.7257 },
  { name: 'Kyoto Historic Monuments, Japan', lat: 35.0394, lng: 135.7292 },
  { name: 'Angkor Wat, Cambodia', lat: 13.4125, lng: 103.867 },
  { name: 'Stonehenge, England', lat: 51.1789, lng: -1.8262 },
  { name: 'Grand Canyon, USA', lat: 36.1069, lng: -112.1129 },
  { name: 'Statue of Liberty, New York', lat: 40.6892, lng: -74.0445 },
  { name: 'Sydney Opera House, Australia', lat: -33.8568, lng: 151.2153 },
  { name: 'Alhambra, Granada, Spain', lat: 37.1773, lng: -3.5986 },
  { name: 'Chichen Itza, Mexico', lat: 20.6843, lng: -88.5678 },
  { name: 'Venice Grand Canal, Italy', lat: 45.4371, lng: 12.3326 },
  { name: 'Serengeti National Park, Tanzania', lat: -2.3333, lng: 34.8333 },
  { name: 'Table Mountain, Cape Town', lat: -33.9628, lng: 18.4098 },
  { name: 'Hagia Sophia, Istanbul', lat: 41.0086, lng: 28.9802 },
  { name: 'Banff National Park, Canada', lat: 51.4968, lng: -115.9281 },
  { name: 'Easter Island (Rapa Nui), Chile', lat: -27.1127, lng: -109.3497 },
  { name: 'Galapagos Islands, Ecuador', lat: -0.9538, lng: -90.9656 },
  { name: 'Dubrovnik Old Town, Croatia', lat: 42.6413, lng: 18.1084 },
  { name: 'Mount Fuji, Japan', lat: 35.3606, lng: 138.7274 },
  { name: 'Christ the Redeemer, Rio de Janeiro', lat: -22.9519, lng: -43.2105 },
  { name: 'Mont Saint-Michel, France', lat: 48.636, lng: -1.5115 },
  { name: 'Neuschwanstein Castle, Germany', lat: 47.5576, lng: 10.7498 },
  { name: 'Victoria Falls, Zambia/Zimbabwe', lat: -17.9243, lng: 25.8572 },
  { name: 'Forbidden City, Beijing', lat: 39.9163, lng: 116.3972 },
]

export async function fetchServerRandomArticle(): Promise<WikiGeoResult> {
  const shuffled = [...SURPRISE_ANCHORS].sort(() => Math.random() - 0.5)

  for (const anchor of shuffled.slice(0, 5)) {
    try {
      const articles = await fetchServerRadiusArticles(anchor.lat, anchor.lng, 8000)
      const notable = articles.filter(
        (a) => (a.length ?? 0) >= 3000 && !!a.extract && a.title.length > 2
      )
      const candidates = notable.length > 0 ? notable : articles
      if (candidates.length > 0) {
        const picked = candidates[Math.floor(Math.random() * candidates.length)]
        return picked
      }
    } catch {
      continue
    }
  }

  // Absolute fallback
  return {
    pageid: 6112,
    title: 'CN Tower',
    lat: 43.64255556,
    lon: -79.38708333,
    dist: 0,
    length: 72000,
    extract:
      'The CN Tower is a 553.3-metre-high communications and observation tower in Toronto, Ontario, Canada.',
  }
}
