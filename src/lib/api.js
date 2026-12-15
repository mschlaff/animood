// Anime data layer.
//
// The original public Jikan API (api.jikan.moe) was discontinued on 1 Oct 2026, so
// animood tries a chain of providers and sticks with the first one that answers:
//
//   1. Tenrai  — successor recommended by the Jikan maintainers; serves the Jikan v4
//                schema (MyAnimeList data) under /v1.
//   2. AniList — public GraphQL API with CORS; every entry carries its MyAnimeList id,
//                so routes and "MyAnimeList" links keep working.
//
// Every request goes through one queue (spacing + retries + session cache) to stay
// well inside each API's rate limits.

import { MOOD_BY_ID } from './moods.js';

const MIN_GAP_MS = 450;
const CACHE_PREFIX = 'animood:api:';
const PROVIDER_KEY = 'animood:provider';
const PAGE_SIZE = 12;

// ---------------------------------------------------------------------------
// Shared request plumbing
// ---------------------------------------------------------------------------

const memoryCache = new Map();
let queue = Promise.resolve();
let lastRequestAt = 0;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const abortError = () => new DOMException('Aborted', 'AbortError');

function readCache(key, ttl) {
  const now = Date.now();
  const mem = memoryCache.get(key);
  if (mem && now - mem.at < ttl) return mem.data;
  try {
    const raw = sessionStorage.getItem(CACHE_PREFIX + key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (now - parsed.at < ttl) {
        memoryCache.set(key, parsed);
        return parsed.data;
      }
    }
  } catch {
    /* storage unavailable or corrupted */
  }
  return null;
}

function writeCache(key, data) {
  const entry = { at: Date.now(), data };
  memoryCache.set(key, entry);
  try {
    sessionStorage.setItem(CACHE_PREFIX + key, JSON.stringify(entry));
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

/** fetch + JSON with retry on 429/5xx. Network failures throw immediately (provider is unreachable). */
async function fetchJson(url, init, signal) {
  let lastError;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const res = await fetch(url, { ...init, signal });
    if (res.ok) return res.json();
    lastError = new Error(`${new URL(url).host} responded with ${res.status}`);
    lastError.status = res.status;
    if (!(res.status === 429 || res.status >= 500) || attempt === 2) break;
    await sleep(1200 * (attempt + 1));
  }
  throw lastError;
}

function cachedRequest(key, ttl, doFetch, signal) {
  const cached = readCache(key, ttl);
  if (cached) return Promise.resolve(cached);
  return enqueue(doFetch, signal).then((data) => {
    writeCache(key, data);
    return data;
  });
}

function dedupe(list) {
  const seen = new Set();
  return list.filter((a) => {
    if (seen.has(a.id)) return false;
    seen.add(a.id);
    return true;
  });
}

const byScore = (a, b) => (b.score ?? 0) - (a.score ?? 0);

function moodsFor(moodIds) {
  return moodIds.map((id) => MOOD_BY_ID[id]).filter(Boolean).slice(0, 2);
}

// ---------------------------------------------------------------------------
// Provider 1: Jikan-v4-compatible API (Tenrai)
// ---------------------------------------------------------------------------

function jikanCompatible(name, base) {
  function get(path, params = {}, { signal, ttl = 10 * 60 * 1000 } = {}) {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
    });
    const query = qs.toString();
    const url = `${base}${path}${query ? `?${query}` : ''}`;
    return cachedRequest(url, ttl, () => fetchJson(url, {}, signal), signal);
  }

  function normalize(a) {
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
      url: a.url ?? (a.mal_id ? `https://myanimelist.net/anime/${a.mal_id}` : null),
    };
  }

  let genreMapPromise = null;
  function genreMap(signal) {
    if (!genreMapPromise) {
      const opts = { signal, ttl: 24 * 60 * 60 * 1000 };
      genreMapPromise = Promise.all([
        get('/genres/anime', { filter: 'genres' }, opts),
        get('/genres/anime', { filter: 'themes' }, opts),
      ])
        .then((lists) => {
          const map = {};
          lists.forEach((res) => (res.data ?? []).forEach((g) => (map[g.name] = g.mal_id)));
          if (!Object.keys(map).length) throw new Error(`${name} returned no genres`);
          return map;
        })
        .catch((err) => {
          genreMapPromise = null;
          throw err;
        });
    }
    return genreMapPromise;
  }

  const ids = async (names, signal) => {
    const map = await genreMap(signal);
    return names.map((n) => map[n]).filter(Boolean);
  };

  return {
    name,
    async top(page, signal) {
      const res = await get('/top/anime', { sfw: true, limit: PAGE_SIZE, page }, { signal });
      return dedupe((res.data ?? []).map(normalize));
    },
    async byMoods(moods, page, signal) {
      const perMood = moods.length === 1 ? 2 : 1;
      const all = [];
      for (const mood of moods) {
        const exclude = await ids(mood.exclude, signal);
        for (const set of mood.queries.slice(0, perMood)) {
          const include = await ids(set, signal);
          if (!include.length) continue;
          const res = await get(
            '/anime',
            {
              genres: include.join(','),
              genres_exclude: exclude.join(','),
              order_by: 'score',
              sort: 'desc',
              min_score: 7,
              sfw: true,
              limit: PAGE_SIZE,
              page,
            },
            { signal },
          );
          all.push(...(res.data ?? []).map(normalize));
        }
      }
      return dedupe(all.sort(byScore)).slice(0, PAGE_SIZE);
    },
    async anime(id, signal) {
      const res = await get(`/anime/${id}/full`, {}, { signal, ttl: 60 * 60 * 1000 });
      if (!res?.data) throw Object.assign(new Error('not found'), { status: 404 });
      return normalize(res.data);
    },
  };
}

// ---------------------------------------------------------------------------
// Provider 2: AniList GraphQL
// ---------------------------------------------------------------------------

const ANILIST_URL = 'https://graphql.anilist.co';

// AniList genres are a fixed list; MAL-only names become AniList tags or close genres.
const ANILIST_GENRES = new Set([
  'Action', 'Adventure', 'Comedy', 'Drama', 'Ecchi', 'Fantasy', 'Horror', 'Mahou Shoujo', 'Mecha',
  'Music', 'Mystery', 'Psychological', 'Romance', 'Sci-Fi', 'Slice of Life', 'Sports', 'Supernatural', 'Thriller',
]);
const MAL_TO_ANILIST = { Suspense: 'Thriller' };
const ANILIST_TAGS = new Set(['Iyashikei', 'Avant Garde']);

function toAniList(names) {
  const genres = [];
  const tags = [];
  names.forEach((raw) => {
    const n = MAL_TO_ANILIST[raw] ?? raw;
    if (ANILIST_GENRES.has(n)) genres.push(n);
    else if (ANILIST_TAGS.has(n)) tags.push(n);
  });
  return { genres, tags };
}

const MEDIA_FIELDS = `
  id idMal title { romaji english native } coverImage { extraLarge large }
  averageScore episodes seasonYear status format description(asHtml: false)
  genres tags { name rank isMediaSpoiler } studios(isMain: true) { nodes { name } } siteUrl`;

const LIST_QUERY = `
query ($page: Int, $perPage: Int, $sort: [MediaSort], $genres: [String], $genresNot: [String],
       $tags: [String], $minScore: Int) {
  Page(page: $page, perPage: $perPage) {
    media(type: ANIME, isAdult: false, sort: $sort, genre_in: $genres, genre_not_in: $genresNot,
          tag_in: $tags, averageScore_greater: $minScore, popularity_greater: 3000) {${MEDIA_FIELDS} }
  }
}`;

const ONE_QUERY = `
query ($id: Int, $idMal: Int) {
  Media(id: $id, idMal: $idMal, type: ANIME) {${MEDIA_FIELDS} }
}`;

const STATUS_LABEL = {
  FINISHED: 'Finished Airing',
  RELEASING: 'Currently Airing',
  NOT_YET_RELEASED: 'Not yet aired',
  CANCELLED: 'Cancelled',
  HIATUS: 'On hiatus',
};
const FORMAT_LABEL = { TV: 'TV', TV_SHORT: 'TV Short', MOVIE: 'Movie', SPECIAL: 'Special', OVA: 'OVA', ONA: 'ONA', MUSIC: 'Music' };

function cleanDescription(text) {
  if (!text) return '';
  return text
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function normalizeAniList(m) {
  return {
    // Prefer the MyAnimeList id so routes stay stable across providers.
    id: m.idMal ?? `al-${m.id}`,
    title: m.title?.english || m.title?.romaji,
    japaneseTitle: m.title?.native || null,
    image: m.coverImage?.extraLarge || m.coverImage?.large || null,
    score: m.averageScore != null ? m.averageScore / 10 : null,
    episodes: m.episodes ?? null,
    year: m.seasonYear ?? null,
    status: STATUS_LABEL[m.status] ?? null,
    type: FORMAT_LABEL[m.format] ?? m.format ?? null,
    synopsis: cleanDescription(m.description),
    genres: [
      ...(m.genres ?? []),
      ...(m.tags ?? []).filter((t) => !t.isMediaSpoiler && t.rank >= 60).slice(0, 3).map((t) => t.name),
    ],
    studios: (m.studios?.nodes ?? []).map((s) => s.name),
    url: m.idMal ? `https://myanimelist.net/anime/${m.idMal}` : m.siteUrl,
  };
}

function anilist() {
  function gql(query, variables, { signal, ttl = 10 * 60 * 1000 } = {}) {
    const key = `anilist:${JSON.stringify(variables)}:${query.length}`;
    return cachedRequest(
      key,
      ttl,
      () =>
        fetchJson(
          ANILIST_URL,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify({ query, variables }),
          },
          signal,
        ).then((json) => {
          if (json.errors?.length && !json.data) throw new Error(json.errors[0].message);
          return json.data;
        }),
      signal,
    );
  }

  return {
    name: 'AniList',
    async top(page, signal) {
      const data = await gql(LIST_QUERY, { page, perPage: PAGE_SIZE, sort: ['SCORE_DESC'], minScore: 80 }, { signal });
      return dedupe((data?.Page?.media ?? []).map(normalizeAniList));
    },
    async byMoods(moods, page, signal) {
      const perMood = moods.length === 1 ? 2 : 1;
      const all = [];
      for (const mood of moods) {
        const { genres: genresNot } = toAniList(mood.exclude);
        for (const set of mood.queries.slice(0, perMood)) {
          const { genres, tags } = toAniList(set);
          if (!genres.length && !tags.length) continue;
          const data = await gql(
            LIST_QUERY,
            {
              page,
              perPage: PAGE_SIZE,
              sort: ['SCORE_DESC'],
              minScore: 70,
              genres: genres.length ? genres : undefined,
              tags: tags.length ? tags : undefined,
              genresNot: genresNot.length ? genresNot : undefined,
            },
            { signal },
          );
          all.push(...(data?.Page?.media ?? []).map(normalizeAniList));
        }
      }
      return dedupe(all.sort(byScore)).slice(0, PAGE_SIZE);
    },
    async anime(id, signal) {
      const str = String(id);
      const variables = str.startsWith('al-') ? { id: Number(str.slice(3)) } : { idMal: Number(str) };
      const data = await gql(ONE_QUERY, variables, { signal, ttl: 60 * 60 * 1000 });
      if (!data?.Media) throw Object.assign(new Error('not found'), { status: 404 });
      return normalizeAniList(data.Media);
    },
  };
}

// ---------------------------------------------------------------------------
// Provider chain
// ---------------------------------------------------------------------------

const PROVIDERS = [jikanCompatible('Tenrai', 'https://api.tenrai.org/v1'), anilist()];

let current = 0;
try {
  const saved = Number(sessionStorage.getItem(PROVIDER_KEY));
  if (saved > 0 && saved < PROVIDERS.length) current = saved;
} catch {
  /* ignore */
}

function remember(index) {
  current = index;
  try {
    sessionStorage.setItem(PROVIDER_KEY, String(index));
  } catch {
    /* ignore */
  }
}

/** Run `call` against providers in order, moving on when one is unreachable or broken. */
async function withFallback(call, signal) {
  let lastError;
  for (let i = current; i < PROVIDERS.length; i += 1) {
    try {
      const result = await call(PROVIDERS[i]);
      if (i !== current) remember(i);
      return result;
    } catch (err) {
      if (err.name === 'AbortError' || signal?.aborted) throw err;
      lastError = err;
      // A 404 on a single title may be genuine, but another provider may still have it — keep going.
      console.warn(`[animood] ${PROVIDERS[i].name} failed: ${err.message}`);
    }
  }
  throw lastError;
}

export function getTopAnime(page = 1, signal) {
  return withFallback((p) => p.top(page, signal), signal);
}

export function recommendForMoods(moodIds, page = 1, signal) {
  const moods = moodsFor(moodIds);
  if (!moods.length) return getTopAnime(page, signal);
  return withFallback((p) => p.byMoods(moods, page, signal), signal);
}

export function getAnime(id, signal) {
  return withFallback((p) => p.anime(id, signal), signal);
}

/** Name of the data source currently in use (for the footer). */
export function currentProviderName() {
  return PROVIDERS[current].name;
}
