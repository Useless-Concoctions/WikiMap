import { NextRequest, NextResponse } from 'next/server'

const CARTO_HOSTS = ['a', 'b', 'c', 'd'] as const
const CARTO_STYLES = ['light_all', 'dark_all'] as const
const MAX_ZOOM = 20

// Returns the value as an integer within [0, max], or null if it isn't one.
function parseTilePart(value: string | null, max: number): number | null {
  if (!value || !/^\d{1,7}$/.test(value)) return null
  const parsed = Number(value)
  return parsed <= max ? parsed : null
}

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const requestedStyle = searchParams.get('style') ?? 'dark_all'
  const style = CARTO_STYLES.find((allowed) => allowed === requestedStyle)
  const z = parseTilePart(searchParams.get('z'), MAX_ZOOM)
  const maxIndex = 2 ** (z ?? 0) - 1
  const x = parseTilePart(searchParams.get('x'), maxIndex)
  const y = parseTilePart(searchParams.get('y'), maxIndex)
  const key = process.env.CARTO_BASEMAP_API_KEY || 'cb1_28ir_1_3f30bcf0a7156a6ee258c8be'

  if (!style || z === null || x === null || y === null) {
    return new NextResponse('Invalid tile request', { status: 400 })
  }

  const host = CARTO_HOSTS[(x + y) % CARTO_HOSTS.length]
  const keyParam = key ? `?key=${encodeURIComponent(key)}` : ''
  const upstreamUrl = `https://${host}.basemaps.cartocdn.com/${style}/${z}/${x}/${y}.png${keyParam}`

  try {
    const upstream = await fetch(upstreamUrl, {
      next: { revalidate: 86400 },
    })

    const headers = new Headers()
    const contentType = upstream.headers.get('content-type')
    if (contentType) headers.set('Content-Type', contentType)
    headers.set('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=604800')

    return new NextResponse(upstream.body, {
      status: upstream.status,
      headers,
    })
  } catch (error) {
    console.error('Tile fetch failed:', error)
    return new NextResponse('Failed to fetch tile', { status: 502 })
  }
}
