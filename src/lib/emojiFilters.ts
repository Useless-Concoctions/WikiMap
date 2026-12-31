export interface EmojiFilter {
  id: string
  emoji: string
  label: string
  /**
   * Whole words matched against an article's Wikipedia category names (case-insensitive).
   * Use the plural where the singular is common in place names: "squares", not "square" (Trafalgar Square).
   */
  keywords: string[]
}

export const EMOJI_FILTERS: EmojiFilter[] = [
  {
    id: 'education',
    emoji: '🎓',
    label: 'Education',
    keywords: ['university', 'college', 'school', 'education', 'educational', 'academic', 'institute', 'faculty', 'library'],
  },
  {
    id: 'arts-culture',
    emoji: '🏛️',
    label: 'Arts & Culture',
    keywords: ['museum', 'gallery', 'heritage', 'historic', 'historical', 'monument', 'memorial', 'landmark', 'theatre', 'theater', 'amphitheatre', 'amphitheater', 'cinema', 'concert hall', 'opera', 'performing arts', 'art center', 'art centre', 'sculpture', 'statue', 'fountain', 'obelisk', 'palace', 'basilica', 'ruins', 'archaeological site', 'ancient roman building', 'triumphal arch', 'roman forum', 'rijksmonument', 'listed building', 'festival', 'artwork', 'mural', 'music venue', 'cultural center', 'cultural centre', 'cultural organization', 'cultural organisation'],
  },
  {
    id: 'nature',
    emoji: '🌳',
    label: 'Nature',
    keywords: ['park', 'skatepark', 'garden', 'nature', 'forest', 'conservation', 'wildlife', 'mountain', 'river', 'lake', 'beach', 'island', 'valley', 'ravine', 'reservoir', 'hills', 'bays', 'creeks', 'waterfall', 'peaks', 'ponds', 'glacier', 'hot spring', 'protected area', 'individual tree'],
  },
  {
    id: 'religion',
    emoji: '⛪',
    label: 'Religion',
    keywords: ['church', 'mosque', 'temple', 'synagogue', 'cathedral', 'chapel', 'shrine', 'religious', 'abbey', 'monastery', 'convent', 'religion', 'cemetery', 'judaism', 'rabbinical', 'buddhist', 'pagoda', 'mausoleum'],
  },
  {
    id: 'health',
    emoji: '🏥',
    label: 'Health',
    keywords: ['hospital', 'clinic', 'medical', 'health', 'healthcare'],
  },
  {
    id: 'sports',
    emoji: '🏟️',
    label: 'Sports',
    keywords: ['stadium', 'arena', 'sports', 'athletic', 'racecourse', 'golf course', 'velodrome', 'sport', 'football club', 'ice hockey', 'swimming pool', 'olympic'],
  },
  {
    id: 'neighborhoods',
    emoji: '🏘️',
    label: 'Neighborhoods',
    keywords: ['neighborhood', 'neighbourhood', 'district', 'borough', 'suburb', 'quarter', 'ward', 'community', 'township', 'streets', 'squares', 'rione', 'rioni', 'populated place', 'villages', 'towns'],
  },
  {
    id: 'infrastructure',
    emoji: '🏗️',
    label: 'Infrastructure',
    keywords: ['bridge', 'tower', 'dam', 'tunnel', 'canal', 'lighthouse', 'skyscraper', 'power station', 'pipeline', 'office building', 'high-rise', 'power plant', 'piers', 'docks'],
  },
  {
    id: 'transport',
    emoji: '🚉',
    label: 'Transport',
    keywords: ['airport', 'port', 'seaport', 'heliport', 'metro', 'railway', 'harbor', 'harbour', 'bus terminal', 'transit', 'transport', 'transportation', 'subway', 'underground', 'tram', 'tramway', 'railroad', 'highway', 'roads', 'airline', 'ferry', 'railway station', 'metro station', 'bus station', 'train station'],
  },
  {
    id: 'government',
    emoji: '⚖️',
    label: 'Government',
    keywords: ['city hall', 'courthouse', 'embassy', 'parliament', 'parliamentary', 'government', 'administrative', 'municipal', 'municipality', 'diplomatic mission', 'consulate', 'high commission', 'prison', 'police', 'ministry', 'fire station'],
  },
  {
    id: 'military',
    emoji: '⚔️',
    label: 'Military',
    keywords: ['fort', 'fortification', 'castle', 'fortress', 'battlefield', 'military', 'barracks', 'citadel', 'war memorial', 'army', 'navy', 'naval', 'air force'],
  },
  {
    id: 'entertainment',
    emoji: '🎪',
    label: 'Entertainment',
    keywords: ['zoo', 'aquarium', 'theme park', 'amusement', 'fairground', 'nightclub', 'casino', 'parade', 'tourist attraction', 'amusement park', 'entertainment'],
  },
]

/** Matches a keyword as a whole word, singular or plural, so "dam" matches "Dams" but not "Amsterdam". */
function keywordPattern(keyword: string): string {
  return /[^aeiou]y$/.test(keyword) ? `${keyword.slice(0, -1)}(?:y|ies)` : `${keyword}(?:s|es)?`
}

const FILTER_PATTERNS = new Map(
  EMOJI_FILTERS.map((f) => [f.id, new RegExp(`\\b(?:${f.keywords.map(keywordPattern).join('|')})\\b`, 'i')])
)

/** Drops the place from a category name, so "Hotels in the London Borough of Camden" isn't a neighborhood. */
function withoutLocation(category: string): string {
  return category.replace(/ in .*$/, '')
}

function countMatches(categories: string[], filter: EmojiFilter): number {
  const pattern = FILTER_PATTERNS.get(filter.id)
  return pattern === undefined ? 0 : categories.filter((cat) => pattern.test(withoutLocation(cat))).length
}

/** Returns true if any of the article's categories match the filter's keywords. */
export function articleMatchesFilter(categories: string[], filter: EmojiFilter): boolean {
  return countMatches(categories, filter) > 0
}

/** The filter most of the article's categories point to. Ties go to the one listed first. */
export function findMainFilter(categories: string[]): EmojiFilter | null {
  let best: EmojiFilter | null = null
  let bestCount = 0
  for (const filter of EMOJI_FILTERS) {
    const count = countMatches(categories, filter)
    if (count > bestCount) {
      best = filter
      bestCount = count
    }
  }
  return best
}
