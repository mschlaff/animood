// Thin client for the Jikan v4 API (unofficial MyAnimeList API): https://docs.api.jikan.moe
//
// Jikan allows ~3 requests/second and ~60/minute, so every request goes through a
// single queue with spacing, retries on 429/5xx, and a session cache.

import { MOOD_BY_ID } from './moods.js';

const BASE = 'https://api.jikan.moe/v4';
const MIN_GAP_MS = 450;
const CACHE_PREFIX = 'animood:jikan:';

const memoryCache = new Map();
let queue = Promise.resolve();
let lastRequestAt = 0;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function abortError() {
  return new DOMException('Aborted', 'AbortError');
}

function readCache(url, ttl) {
  const now = Date.now();
  const mem = memoryCache.get(url);
  if (mem && now - mem.at < ttl) return mem.data;
  try {
    const raw = sessionStorage.getItem(CACHE_PREFIX + url);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (now - parsed.at < ttl) {
        memoryCache.set(url, parsed);
        return parsed.data;
      }
    }
  } catch {
    /* storage unavailable or corrupted — ignore */
  }
  return null;
}

function writeCache(url, data) {
  const entry = { at: Date.now(), data };
  memoryCache.set(url, entry);
  try {
    sessionStorage.setItem(CACHE_PREFIX + url, JSON.stringify(entry));
  } catch {
    /* quota exceeded — memory cache still works */
  }
}

function enqueue(task, signal) {
  const run = queue.then(async () => {
    if (signal?.aborted) throw abortError();
    const wait = Math.max(0, lastRequestAt + MIN_GAP_MS - Date.now());
    if (wait) await sleep(wait);
    if (signal?.aborted) throw abortError();
    try {
      return await task();
    } finally {
      lastRequestAt = Date.now();
    }
  });
  queue = run.catch(() => {});
  return run;
}

async function fetchWithRetry(url, signal) {
  let lastError;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const res = await fetch(url, { signal });
    if (res.ok) return res.json();
    lastError = new Error(`Jikan responded with ${res.status}`);
    lastError.status = res.status;
    const retryable = res.status === 429 || res.status >= 500;
    if (!retryable || attempt === 3) break;
    await sleep(1200 * (attempt + 1));
  }
  throw lastError;
}

/** GET a Jikan endpoint (rate-limited, cached). */
export function jikan(path, params = {}, { signal, ttl = 10 * 60 * 1000 } = {}) {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') qs.set(key, String(value));
  });
  const query = qs.toString();
  const url = `${BASE}${path}${query ? `?${query}` : ''}`;

  const cached = readCache(url, ttl);
  if (cached) return Promise.resolve(cached);

  return enqueue(() => fetchWithRetry(url, signal), signal).then((data) => {
    writeCache(url, data);
    return data;
  });
}

/** Flatten a Jikan anime object into the shape the UI needs. */
export function normalize(a) {
  const images = a.images ?? {};
  return {
    id: a.mal_id,
    title: a.title_english || a.title,
    japaneseTitle: a.title_japanese || null,
    image: images.webp?.large_image_url || images.jpg?.large_image_url || images.jpg?.image_url || null,
    score: a.score ?? null,
    episodes: a.episodes ?? null,
    year: a.year ?? a.aired?.prop?.from?.year ?? null,
    status: a.status ?? null,
    type: a.type ?? null,
    synopsis: a.synopsis ?? '',
    genres: [...(a.genres ?? []), ...(a.themes ?? [])].map((g) => g.name),
    studios: (a.studios ?? []).map((s) => s.name),
    url: a.url ?? null,
  };
}

// --- Genre id resolution -------------------------------------------------------

// Used only if /genres/anime can't be reached.
const STATIC_GENRE_IDS = {
  Action: 1,
  Adventure: 2,
  Comedy: 4,
  'Avant Garde': 5,
  Mystery: 7,
  Drama: 8,
  Horror: 14,
  Fantasy: 10,
  Music: 19,
  Romance: 22,
  'Sci-Fi': 24,
  Sports: 30,
  'Slice of Life': 36,
  Supernatural: 37,
  Psychological: 40,
  Suspense: 41,
  Iyashikei: 63,
};

let genreMapPromise = null;

function getGenreMap(signal) {
  if (!genreMapPromise) {
    const opts = { signal, ttl: 24 * 60 * 60 * 1000 };
    // Genres and themes (e.g. Iyashikei) are separate lists in Jikan, but both are valid `genres` filters.
    genreMapPromise = Promise.all([
      jikan('/genres/anime', { filter: 'genres' }, opts),
      jikan('/genres/anime', { filter: 'themes' }, opts),
    ])
      .then((lists) => {
        const map = { ...STATIC_GENRE_IDS };
        lists.forEach((res) =>
          (res.data ?? []).forEach((g) => {
            map[g.name] = g.mal_id;
          }),
        );
        return map;
      })
      .catch((err) => {
        genreMapPromise = null; // let a later call retry
        if (err.name === 'AbortError') throw err;
        return { ...STATIC_GENRE_IDS };
      });
  }
  return genreMapPromise;
}

async function genreIds(names, signal) {
  const map = await getGenreMap(signal);
  return names.map((n) => map[n]).filter(Boolean);
}

// --- High-level queries --------------------------------------------------------

const PAGE_SIZE = 12;

function dedupe(list) {
  const seen = new Set();
  return list.filter((a) => {
    if (seen.has(a.id)) return false;
    seen.add(a.id);
    return true;
  });
}

/** Overall highly rated anime — used before a mood is chosen. */
export async function getTopAnime(page = 1, signal) {
  const res = await jikan('/top/anime', { sfw: true, limit: PAGE_SIZE, page }, { signal });
  return dedupe((res.data ?? []).map(normalize));
}

/** Search a single mood's genre queries, merged and sorted by score. */
async function searchMood(mood, { page, queryLimit }, signal) {
  const excludeIds = await genreIds(mood.exclude, signal);
  const sets = mood.queries.slice(0, queryLimit);
  const results = [];

  // Sequential on purpose: the shared queue spaces requests to respect Jikan's limits.
  for (const names of sets) {
    const ids = await genreIds(names, signal);
    if (!ids.length) continue;
    const res = await jikan(
      '/anime',
      {
        genres: ids.join(','),
        genres_exclude: excludeIds.join(','),
        order_by: 'score',
        sort: 'desc',
        min_score: 7,
        sfw: true,
        limit: PAGE_SIZE,
        page,
      },
      { signal },
    );
    results.push(...(res.data ?? []).map(normalize));
  }
  return results;
}

/**
 * Recommend anime for one or more moods. One mood uses all of its queries;
 * two moods use the first query of each so the result blends both feelings.
 */
export async function recommendForMoods(moodIds, page = 1, signal) {
  const moods = moodIds.map((id) => MOOD_BY_ID[id]).filter(Boolean).slice(0, 2);
  if (!moods.length) return getTopAnime(page, signal);

  const queryLimit = moods.length === 1 ? 2 : 1;
  const all = [];
  for (const mood of moods) {
    all.push(...(await searchMood(mood, { page, queryLimit }, signal)));
  }
  return dedupe(all.sort((a, b) => (b.score ?? 0) - (a.score ?? 0))).slice(0, PAGE_SIZE);
}

/** Full details for a single anime. */
export async function getAnime(id, signal) {
  const res = await jikan(`/anime/${id}/full`, {}, { signal, ttl: 60 * 60 * 1000 });
  return normalize(res.data);
}
