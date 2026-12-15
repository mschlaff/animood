// Moods are the heart of animood. Each mood maps onto MyAnimeList genres/themes
// (resolved to Jikan genre ids at runtime) plus a few words people might type.
//
// `queries` is a list of genre-name sets. Genres inside one set are ANDed
// together by Jikan; results of separate sets are merged for variety.

export const MOODS = [
  {
    id: 'calm',
    label: 'Calm',
    color: '#BFE3F8',
    queries: [['Iyashikei'], ['Slice of Life']],
    exclude: ['Horror', 'Suspense', 'Action'],
    keywords: ['calm', 'relax', 'quiet', 'tired', 'peace', 'slow', 'chill', 'sleepy', 'unwind', 'gentle'],
  },
  {
    id: 'energetic',
    label: 'Energetic',
    color: '#7EB8E0',
    queries: [['Action', 'Comedy'], ['Sports']],
    exclude: ['Horror'],
    keywords: ['energetic', 'energy', 'hyped', 'excited', 'pumped', 'restless', 'fired up', 'motivated'],
  },
  {
    id: 'nostalgic',
    label: 'Nostalgic',
    color: '#C9B8F0',
    queries: [['Slice of Life', 'Drama'], ['Slice of Life', 'Romance']],
    exclude: ['Horror'],
    keywords: ['nostalgic', 'nostalgia', 'childhood', 'miss', 'memories', 'remember', 'old days', 'homesick'],
  },
  {
    id: 'melancholy',
    label: 'Melancholy',
    color: '#6FA8DC',
    queries: [['Drama', 'Music'], ['Drama', 'Slice of Life']],
    exclude: ['Comedy', 'Action'],
    keywords: ['melancholy', 'sad', 'blue', 'down', 'lonely', 'cry', 'bittersweet', 'heartbroken', 'grief', 'low'],
  },
  {
    id: 'hopeful',
    label: 'Hopeful',
    color: '#F0C9DC',
    queries: [['Adventure', 'Fantasy'], ['Sports', 'Drama']],
    exclude: ['Horror', 'Suspense'],
    keywords: ['hopeful', 'hope', 'happy', 'optimistic', 'inspired', 'uplifted', 'bright', 'good day', 'positive'],
  },
  {
    id: 'intense',
    label: 'Intense',
    color: '#2E6DA4',
    queries: [['Action', 'Suspense'], ['Psychological']],
    exclude: ['Comedy'],
    keywords: ['intense', 'thrill', 'edge', 'tense', 'adrenaline', 'gripping', 'dark', 'angry', 'mad'],
  },
  {
    id: 'cozy',
    label: 'Cozy',
    color: '#D9C8F5',
    queries: [['Iyashikei', 'Comedy'], ['Slice of Life', 'Comedy']],
    exclude: ['Horror', 'Suspense'],
    keywords: ['cozy', 'cosy', 'warm', 'comfort', 'comfy', 'rainy', 'blanket', 'tea', 'soft', 'wholesome'],
  },
  {
    id: 'dreamy',
    label: 'Dreamy',
    color: '#A9B8F0',
    queries: [['Fantasy', 'Romance'], ['Avant Garde']],
    exclude: ['Horror'],
    keywords: ['dreamy', 'dream', 'whimsical', 'magical', 'surreal', 'floaty', 'ethereal', 'wonder'],
  },
];

export const MOOD_BY_ID = Object.fromEntries(MOODS.map((m) => [m.id, m]));

export const FALLBACK_MOOD_COLOR = '#9FD0EE';

export function moodColor(idOrLabel) {
  if (!idOrLabel) return FALLBACK_MOOD_COLOR;
  const key = String(idOrLabel).toLowerCase();
  return MOOD_BY_ID[key]?.color ?? FALLBACK_MOOD_COLOR;
}

export function moodLabel(idOrLabel) {
  if (!idOrLabel) return '';
  const key = String(idOrLabel).toLowerCase();
  return MOOD_BY_ID[key]?.label ?? String(idOrLabel);
}

/** Pull known moods out of a free-text description, best matches first. */
export function matchMoodsFromText(text) {
  const lower = ` ${String(text).toLowerCase()} `;
  const scored = [];
  for (const mood of MOODS) {
    let score = 0;
    if (lower.includes(` ${mood.id} `) || lower.includes(mood.label.toLowerCase())) score += 3;
    for (const word of mood.keywords) {
      if (lower.includes(word)) score += 1;
    }
    if (score > 0) scored.push({ mood, score });
  }
  return scored.sort((a, b) => b.score - a.score).map((s) => s.mood);
}

/** Which moods does a set of MAL genre/theme names suggest? (for Details page) */
export function moodsForGenres(names, limit = 3) {
  const set = new Set(names);
  const scored = MOODS.map((mood) => {
    const unique = new Set(mood.queries.flat());
    let overlap = 0;
    unique.forEach((g) => {
      if (set.has(g)) overlap += 1;
    });
    const blocked = mood.exclude.some((g) => set.has(g));
    return { mood, score: blocked ? overlap - 1 : overlap };
  });
  return scored
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((s) => s.mood);
}
