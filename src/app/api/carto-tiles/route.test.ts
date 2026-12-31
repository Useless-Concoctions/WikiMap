import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { GET } from './route'

const fetchMock = vi.fn<(url: string) => Promise<Response>>()
const get = (query: string) => GET(new NextRequest(`http://localhost/api/carto-tiles?${query}`))

beforeEach(() => {
  fetchMock.mockReset().mockImplementation(async () => new Response('tile', { headers: { 'content-type': 'image/png' } }))
  vi.stubGlobal('fetch', fetchMock)
  vi.stubEnv('CARTO_BASEMAP_API_KEY', 'test-key')
})

describe('map tiles', () => {
  it('fetches the tile from Carto with the key from the environment', async () => {
    const response = await get('style=dark_all&z=12&x=1144&y=1494')
    expect(response.status).toBe(200)
    expect(fetchMock.mock.calls[0][0]).toBe('https://c.basemaps.cartocdn.com/dark_all/12/1144/1494.png?key=test-key')
  })

  it.each([
    ['unknown style', 'style=other&z=1&x=0&y=0'],
    ['path in a coordinate', 'z=1&x=../0&y=0'],
    ['zoom too high', 'z=21&x=0&y=0'],
    ['tile outside the map', 'z=2&x=4&y=0'],
    ['missing zoom', 'x=0&y=0'],
  ])('rejects %s', async (_name, query) => {
    expect((await get(query)).status).toBe(400)
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
