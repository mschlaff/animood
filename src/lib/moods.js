// Moods are the heart of animood. Each mood maps onto MyAnimeList genres/themes
// (resolved to genre ids at runtime). The words people might type for each mood
// live in moodWords.js.
//
// `queries` is a list of genre-name sets. Genres inside one set are ANDed
// together by Jikan; results of separate sets are merged for variety.

import { scoreMoodText } from './moodWords.js';

export const MOODS = [
  {
    id: 'calm',
    label: 'Calm',
    color: '#BFE3F8',
    queries: [['Iyashikei'], ['Slice of Life']],
    exclude: ['Horror', 'Suspense', 'Action'],
  },
  {
    id: 'energetic',
    label: 'Energetic',
    color: '#7EB8E0',
    queries: [['Action', 'Comedy'], ['Sports']],
    exclude: ['Horror'],
  },
  {
    id: 'nostalgic',
    label: 'Nostalgic',
    color: '#C9B8F0',
    queries: [['Slice of Life', 'Drama'], ['Slice of Life', 'Romance']],
    exclude: ['Horror'],
  },
  {
    id: 'melancholy',
    label: 'Melancholy',
    color: '#6FA8DC',
    queries: [['Drama', 'Music'], ['Drama', 'Slice of Life']],
    exclude: ['Comedy', 'Action'],
  },
  {
    id: 'hopeful',
    label: 'Hopeful',
    color: '#F0C9DC',
    queries: [['Adventure', 'Fantasy'], ['Sports', 'Drama']],
    exclude: ['Horror', 'Suspense'],
  },
  {
    id: 'intense',
    label: 'Intense',
    color: '#2E6DA4',
    queries: [['Action', 'Suspense'], ['Psychological']],
    exclude: ['Comedy'],
  },
  {
    id: 'cozy',
    label: 'Cozy',
    color: '#D9C8F5',
    queries: [['Iyashikei', 'Comedy'], ['Slice of Life', 'Comedy']],
    exclude: ['Horror', 'Suspense'],
  },
  {
    id: 'dreamy',
    label: 'Dreamy',
    color: '#A9B8F0',
    queries: [['Fantasy', 'Romance'], ['Avant Garde']],
    exclude: ['Horror'],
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
  const scores = scoreMoodText(text, MOODS.map((m) => m.id));
  return MOODS.filter((m) => scores[m.id]).sort((a, b) => scores[b.id] - scores[a.id]);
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
