import { describe, expect, it } from 'vitest'
import { WikiGeoResult } from '@/types'
import { selectPins } from './selectPins'

const bounds = { north: 7, south: 0, east: 7, west: 0 }
const article = (pageid: number, lat: number, lon: number): WikiGeoResult => ({
  pageid,
  title: String(pageid),
  lat,
  lon,
  dist: 0,
})
const pick = (articles: WikiGeoResult[], zoom: number, extra = {}) =>
  selectPins({ articles, bounds, zoom, lengthByPageId: new Map(), selectedArticle: null, ...extra })
    .map((a) => a.pageid)
    .sort((a, b) => a - b)

describe('selectPins', () => {
  it('shows one pin per area of the screen', () => {
    const crowd = Array.from({ length: 50 }, (_, i) => article(i, 3.5 + i / 1000, 3.5))
    expect(pick([...crowd, article(100, 0.5, 0.5), article(101, 6.5, 6.5)], 15)).toEqual([0, 100, 101])
  })

  it('shows everything close up, up to 100 pins', () => {
    const crowd = Array.from({ length: 120 }, (_, i) => article(i, 3.5 + i / 1000, 3.5))
    expect(pick(crowd.slice(0, 50), 17)).toHaveLength(50)
    expect(pick(crowd, 17)).toHaveLength(100)
  })

  it('leaves out articles from earlier views', () => {
    const articles = [article(1, 3, 3), article(2, 30, 30)]
    expect(pick(articles, 15)).toEqual([1])
    expect(pick(articles, 18)).toEqual([1])
  })

  it('prefers longer articles when zoomed out', () => {
    const articles = [article(1, 3.5, 3.4), article(2, 3.5, 3.2)]
    const lengthByPageId = new Map([[1, 500], [2, 200000]])
    expect(pick(articles, 15, { lengthByPageId })).toEqual([1])
    expect(pick(articles, 5, { lengthByPageId })).toEqual([2])
  })

  it('keeps the open article unless a filter hides it', () => {
    const open = article(2, 3.6, 3.6)
    const articles = [article(1, 3.5, 3.5), open]
    expect(pick(articles, 15, { selectedArticle: open })).toEqual([1, 2])
    expect(pick([articles[0]], 15, { selectedArticle: open })).toEqual([1])
  })
})
