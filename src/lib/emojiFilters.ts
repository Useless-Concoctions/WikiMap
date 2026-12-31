export interface EmojiFilter {
  id: string
  emoji: string
  label: string
  /** Keywords matched against an article's Wikipedia category names (case-insensitive). */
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
    keywords: ['museum', 'gallery', 'heritage', 'historic', 'historical', 'monument', 'memorial', 'landmark', 'theatre', 'theater', 'amphitheatre', 'amphitheater', 'cinema', 'concert hall', 'opera', 'performing arts', 'art center', 'art centre'],
  },
  {
    id: 'nature',
    emoji: '🌳',
    label: 'Nature',
    keywords: ['park', 'skatepark', 'garden', 'nature', 'forest', 'conservation', 'wildlife', 'mountain', 'river', 'lake', 'beach', 'island', 'valley', 'ravine', 'reservoir'],
  },
  {
    id: 'religion',
    emoji: '⛪',
    label: 'Religion',
    keywords: ['church', 'mosque', 'temple', 'synagogue', 'cathedral', 'chapel', 'shrine', 'religious', 'abbey', 'monastery', 'convent'],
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
    keywords: ['stadium', 'arena', 'sports', 'athletic', 'racecourse', 'golf course', 'velodrome'],
  },
  {
    id: 'neighborhoods',
    emoji: '🏘️',
    label: 'Neighborhoods',
    keywords: ['neighborhood', 'neighbourhood', 'district', 'borough', 'suburb', 'quarter', 'ward', 'community', 'township'],
  },
  {
    id: 'infrastructure',
    emoji: '🏗️',
    label: 'Infrastructure',
    keywords: ['bridge', 'tower', 'dam', 'tunnel', 'canal', 'lighthouse', 'skyscraper', 'power station', 'pipeline'],
  },
  {
    id: 'transport',
    emoji: '🚉',
    label: 'Transport',
    keywords: ['station', 'airport', 'port', 'seaport', 'heliport', 'metro', 'railway', 'harbor', 'harbour', 'bus terminal', 'transit', 'transport', 'transportation'],
  },
  {
    id: 'government',
    emoji: '⚖️',
    label: 'Government',
    keywords: ['city hall', 'courthouse', 'embassy', 'parliament', 'parliamentary', 'government', 'administrative', 'municipal', 'municipality'],
  },
  {
    id: 'military',
    emoji: '⚔️',
    label: 'Military',
    keywords: ['fort', 'fortification', 'castle', 'fortress', 'battlefield', 'military', 'barracks', 'citadel', 'war memorial'],
  },
  {
    id: 'entertainment',
    emoji: '🎪',
    label: 'Entertainment',
    keywords: ['zoo', 'aquarium', 'theme park', 'amusement', 'fairground'],
  },
]

/** Matches a keyword as a whole word, singular or plural, so "dam" matches "Dams" but not "Amsterdam". */
function keywordPattern(keyword: string): string {
  return /[^aeiou]y$/.test(keyword) ? `${keyword.slice(0, -1)}(?:y|ies)` : `${keyword}(?:s|es)?`
}

const FILTER_PATTERNS = new Map(
  EMOJI_FILTERS.map((f) => [f.id, new RegExp(`\\b(?:${f.keywords.map(keywordPattern).join('|')})\\b`, 'i')])
)

/** Returns true if any of the article's categories match the filter's keywords. */
export function articleMatchesFilter(categories: string[], filter: EmojiFilter): boolean {
  const pattern = FILTER_PATTERNS.get(filter.id)
  return pattern !== undefined && categories.some((cat) => pattern.test(cat))
}
