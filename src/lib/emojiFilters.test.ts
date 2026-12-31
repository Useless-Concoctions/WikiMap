import { describe, expect, it } from 'vitest'
import { EMOJI_FILTERS, articleMatchesFilter, findMainFilter } from './emojiFilters'

const matches = (category: string) =>
  EMOJI_FILTERS.filter((f) => articleMatchesFilter([category], f)).map((f) => f.id)

describe('articleMatchesFilter', () => {
  it('ignores keywords inside longer words', () => {
    expect(matches('Restaurants in Amsterdam')).toEqual([])
    expect(matches('Amsterdam Ordnance Datum')).toEqual([])
    expect(matches('Award ceremonies')).toEqual([])
    expect(matches('Parking garages')).toEqual([])
    expect(matches('Sports in Toronto')).toEqual(['sports'])
  })

  it('matches plurals', () => {
    expect(matches('Universities in Ontario')).toEqual(['education'])
    expect(matches('Churches in Rome')).toEqual(['religion'])
    expect(matches('Dams in Ontario')).toEqual(['infrastructure'])
  })

  it('ignores the location part of a category', () => {
    expect(matches('Hotels in the London Borough of Camden')).toEqual([])
    expect(matches('Museums in the London Borough of Camden')).toEqual(['arts-culture'])
  })

  it('does not treat place names or radio stations as a category', () => {
    expect(matches('Trafalgar Square')).toEqual([])
    expect(matches('Radio stations in Toronto')).toEqual([])
    expect(matches('Squares in Amsterdam')).toEqual(['neighborhoods'])
    expect(matches('Railway stations in Mumbai')).toEqual(['transport'])
  })
})

describe('findMainFilter', () => {
  it('picks what most categories point to, not the first match', () => {
    const osgoodeStation = ['Line 1 subway stations', 'Railway stations in Toronto', 'University Avenue']
    expect(findMainFilter(osgoodeStation)?.id).toBe('transport')
  })

  it('gives ties to the filter listed first', () => {
    expect(findMainFilter(['Hospitals in Toronto', 'Universities in Toronto'])?.id).toBe('education')
  })

  it('returns null when nothing matches', () => {
    expect(findMainFilter(['Companies based in Toronto'])).toBeNull()
    expect(findMainFilter([])).toBeNull()
  })
})
