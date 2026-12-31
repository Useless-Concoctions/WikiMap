import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchServerBoundsArticles, fetchServerSearchArticles } from './serverWikipedia'

/** Answer each Wikipedia request with the next response, and record what was asked. */
function mockWikipedia(...responses: object[]) {
  const requests: URLSearchParams[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      requests.push(new URL(url).searchParams)
      const response = responses.shift()
      if (!response) throw new Error('Unexpected request')
      return Response.json(response)
    })
  )
  return requests
}

const page = (pageid: number, lat: number, lon: number, categories?: string[]) => ({
  pageid,
  title: `Page ${pageid}`,
  coordinates: [{ lat, lon }],
  categories: categories?.map((title) => ({ title: `Category:${title}` })),
})
const pages = (...list: ReturnType<typeof page>[]) => ({
  query: { pages: Object.fromEntries(list.map((p) => [p.pageid, p])) },
})
const toobig = { error: { code: 'toobig', info: 'Too big' } }
const busy = { error: { code: 'cirrussearch-too-busy-error', info: 'Busy' } }

afterEach(() => vi.useRealTimers())

describe('fetchServerBoundsArticles', () => {
  it('asks for coordinates for every article, not just the first 10', async () => {
    const requests = mockWikipedia(pages(page(1, 43.65, -79.38, ['Museums in Toronto'])))
    const articles = await fetchServerBoundsArticles(43.66, 43.64, -79.37, -79.4)
    expect(requests[0].get('colimit')).toBe('max')
    expect(requests[0].get('ggslimit')).toBe('150')
    expect(articles).toMatchObject([{ pageid: 1, categories: ['Museums in Toronto'] }])
  })

  it('searches for well-known places when the area is too big', async () => {
    const requests = mockWikipedia(toobig, pages(page(1, 45, -80), page(2, 70, -80)))
    const articles = await fetchServerBoundsArticles(50, 40, -70, -90)
    expect(requests[1].get('gsrsearch')).toMatch(/^nearcoord:\d+km,45\.0000,-80\.0000$/)
    expect(articles.map((a) => a.pageid)).toEqual([1])
  })

  it('stays inside the edges of the world', async () => {
    const requests = mockWikipedia(pages())
    await fetchServerBoundsArticles(95, 80, 200, 170)
    expect(requests[0].get('ggsbbox')).toBe('90|170|80|180')

    const none = mockWikipedia()
    expect(await fetchServerBoundsArticles(50, 40, -190, -200)).toEqual([])
    expect(none).toHaveLength(0)
  })

  it('drops the category list that Wikipedia cut short', async () => {
    mockWikipedia({
      ...pages(page(1, 43.65, -79.38, ['Museums']), page(2, 43.65, -79.38, ['Par'])),
      continue: { clcontinue: '2|Parks' },
    })
    const articles = await fetchServerBoundsArticles(43.66, 43.64, -79.37, -79.4)
    expect(articles.map((a) => a.categories)).toEqual([['Museums'], []])
  })

  it('reports Wikipedia errors instead of returning an empty map', async () => {
    mockWikipedia({ error: { code: 'outofrange', info: 'Bad radius' } })
    await expect(fetchServerBoundsArticles(43.66, 43.64, -79.37, -79.4)).rejects.toThrow('Bad radius')
  })
})

describe('busy responses', () => {
  it('retries once', async () => {
    vi.useFakeTimers()
    const requests = mockWikipedia(busy, pages(page(1, 43.65, -79.38)))
    const result = fetchServerSearchArticles('CN Tower')
    await vi.runAllTimersAsync()
    expect(await result).toHaveLength(1)
    expect(requests).toHaveLength(2)
  })

  it('gives up after the second try', async () => {
    vi.useFakeTimers()
    const requests = mockWikipedia(busy, busy)
    const result = expect(fetchServerSearchArticles('CN Tower')).rejects.toThrow('Busy')
    await vi.runAllTimersAsync()
    await result
    expect(requests).toHaveLength(2)
  })
})
