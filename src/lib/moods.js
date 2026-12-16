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

// ---------------------------------------------------------------------------
// Mood fit: how well does a show *feel* like a mood? Genres alone are blunt, so each
// mood also weighs themes and tags (MyAnimeList themes, AniList tags), a few words from
// the synopsis, and for nostalgia the show's age. Weights are hand-tuned: 3 = defining,
// 1 = leans that way, negative = works against the mood.
// ---------------------------------------------------------------------------

const SIGNALS = {
  calm: {
    like: { iyashikei: 3, 'slice of life': 2, nature: 1.5, travel: 1.5, rural: 1.2, 'cute girls doing cute things': 1.2, food: 0.8, gourmet: 0.8 },
    avoid: { horror: -3, gore: -3, violence: -2, suspense: -1.5, thriller: -1.5, psychological: -1.5, war: -1.5, action: -1 },
    words: ['peaceful', 'gentle', 'quiet', 'tranquil', 'relax', 'countryside', 'everyday', 'calm'],
  },
  energetic: {
    like: { sports: 2, action: 1.5, comedy: 1, shounen: 1.5, 'martial arts': 1.5, 'super power': 1, adventure: 1, racing: 1.5, 'team sports': 1 },
    avoid: { iyashikei: -1.5, tragedy: -1, drama: -0.5 },
    words: ['tournament', 'battle', 'race', 'rival', 'team', 'training', 'passion', 'fight'],
  },
  nostalgic: {
    like: { 'coming of age': 2.5, 'slice of life': 1.5, school: 1.5, 'school club': 1.5, romance: 1, drama: 1, iyashikei: 1, rural: 1 },
    avoid: { horror: -2, gore: -2 },
    words: ['memories', 'summer', 'childhood', 'hometown', 'years ago', 'school days', 'reunion', 'remember'],
    classic: 1.5, // aired in 2012 or earlier
  },
  melancholy: {
    like: { tragedy: 2.5, drama: 1.5, 'coming of age': 1, music: 0.8, romance: 0.5, 'slice of life': 0.5 },
    avoid: { comedy: -1.5, ecchi: -2, parody: -2, 'gag humor': -2 },
    words: ['loss', 'grief', 'lonely', 'farewell', 'regret', 'fleeting', 'sorrow', 'tears', 'death'],
  },
  hopeful: {
    like: { 'found family': 2.5, 'coming of age': 2, adventure: 1.5, sports: 1.5, fantasy: 1, shounen: 1, music: 1, workplace: 0.8, drama: 0.5 },
    avoid: { horror: -3, gore: -3, tragedy: -2, suspense: -1.5, psychological: -1 },
    words: ['dream', 'dreams', 'friends', 'together', 'journey', 'new beginning', 'future', 'never give up'],
  },
  intense: {
    like: { psychological: 2.5, suspense: 2.5, thriller: 2.5, 'mind games': 2, survival: 2, action: 1.5, mystery: 1.5, horror: 1.5, dystopian: 1.5, revenge: 1.5, military: 1 },
    avoid: { iyashikei: -3, 'slice of life': -2, comedy: -2, 'cute girls doing cute things': -2 },
    words: ['deadly', 'survive', 'murder', 'conspiracy', 'desperate', 'secret', 'killer', 'war'],
  },
  cozy: {
    like: { iyashikei: 3, 'slice of life': 2, 'cute girls doing cute things': 2, food: 1.5, gourmet: 1.5, 'found family': 1.5, comedy: 1, 'school club': 1, animals: 1 },
    avoid: { horror: -3, gore: -3, suspense: -2, thriller: -2, tragedy: -2, violence: -2 },
    words: ['cozy', 'warm', 'cafe', 'tea', 'cooking', 'everyday', 'small town', 'snow', 'camping'],
  },
  dreamy: {
    like: { 'avant garde': 2.5, surreal: 2.5, fantasy: 1.5, romance: 1.2, 'fairy tale': 1.5, 'magical girl': 1, magic: 1, mythology: 1, iyashikei: 1 },
    avoid: { sports: -2, military: -2, gore: -2, ecchi: -1 },
    words: ['dream', 'dreamlike', 'stars', 'floating', 'ethereal', 'otherworldly', 'moon', 'wonder'],
  },
};

const lower = (x) => String(x).toLowerCase();

/**
 * Score how well `anime` fits the moods and say why.
 * Returns { fit, why } where why is a short phrase like "Calm: Iyashikei, Slice of Life".
 */
export function moodFit(anime, moodIds) {
  const labels = [...new Set([...(anime.genres ?? []), ...(anime.tags ?? [])].map(lower))];
  const text = lower(anime.synopsis ?? '');
  let fit = 0;
  let best = null;
  moodIds.forEach((id) => {
    const sig = SIGNALS[id];
    if (!sig) return;
    let score = 0;
    const hits = [];
    labels.forEach((l) => {
      if (sig.like[l]) {
        score += sig.like[l];
        hits.push([sig.like[l], l]);
      }
      if (sig.avoid[l]) score += sig.avoid[l];
    });
    score += Math.min(sig.words.filter((w) => text.includes(w)).length, 3) * 0.4;
    if (sig.classic && anime.year && anime.year <= 2012) {
      score += sig.classic;
      hits.push([sig.classic, 'a classic']);
    }
    fit += score;
    if (hits.length && (!best || score > best.score)) best = { id, score, hits };
  });
  fit /= Math.max(moodIds.length, 1);
  const why = best
    ? `${MOOD_BY_ID[best.id].label}: ${best.hits
        .sort((a, b) => b[0] - a[0])
        .slice(0, 2)
        .map(([, l]) => l.replace(/\b\w/g, (c) => c.toUpperCase()))
        .join(', ')}`
    : null;
  return { fit, why };
}

/** How much a point of mood fit counts against a point of score (score is 0 to 1 here). */
export const MOOD_FIT_WEIGHT = 0.12;

/** Add fit + why to each show and sort best-feeling first (score breaks ties). */
export function rankByMood(items, moodIds) {
  if (!moodIds.length) return items;
  return items
    .map((a) => ({ a, ...moodFit(a, moodIds) }))
    .sort((x, y) => y.fit * MOOD_FIT_WEIGHT + (y.a.score ?? 7) / 10 - (x.fit * MOOD_FIT_WEIGHT + (x.a.score ?? 7) / 10))
    .map(({ a, fit, why }) => ({ ...a, fit, why }));
}

/** Which moods does a show feel like? (for the details page) */
export function moodsForAnime(anime, limit = 3) {
  return MOODS.map((mood) => ({ mood, fit: moodFit(anime, [mood.id]).fit }))
    .filter((m) => m.fit >= 1.5)
    .sort((a, b) => b.fit - a.fit)
    .slice(0, limit)
    .map((m) => m.mood);
}
