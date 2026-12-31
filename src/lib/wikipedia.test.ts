import { expect, it, vi } from 'vitest'
import { fetchCategoriesForPages } from './wikipedia'

it('follows the continuation until every category is loaded', async () => {
  const responses = [
    { query: { pages: { 1: { length: 10, categories: [{ title: 'Category:Museums' }] } } }, continue: { clcontinue: '1|P' } },
    { query: { pages: { 1: { length: 10, categories: [{ title: 'Category:Parks' }] }, 2: { length: 20 } } } },
  ]
  const fetchMock = vi.fn(async (url: string) => {
    expect(new URL(url).hostname).toBe('en.wikipedia.org')
    return Response.json(responses.shift())
  })
  vi.stubGlobal('fetch', fetchMock)

  const { categories, lengths } = await fetchCategoriesForPages([1, 2])
  expect(categories).toEqual(new Map([[1, ['Museums', 'Parks']], [2, []]]))
  expect(lengths).toEqual(new Map([[1, 10], [2, 20]]))
  expect(fetchMock.mock.calls[1][0]).toContain('clcontinue=1%7CP')
})
