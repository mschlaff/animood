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
const DEAD_KEY = 'animood:dead-providers';
const PAGE_SIZE = 12;

// ---------------------------------------------------------------------------
// Shared request plumbing
// ---------------------------------------------------------------------------

const memoryCache = new Map();
const lanes = {}; // one queue per provider, so Tenrai and AniList requests run side by side
const GAP = { anilist: 700 }; // AniList allows about 90 requests a minute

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

// Requests start at least GAP apart (rate limit), but they may overlap: a slow response no longer holds up the next request.
function enqueue(task, signal, lane = 'default') {
  const l = (lanes[lane] ??= { next: 0 });
  const startAt = Math.max(Date.now(), l.next);
  l.next = startAt + (GAP[lane] ?? MIN_GAP_MS);
  return (async () => {
    if (signal?.aborted) throw abortError();
    const wait = startAt - Date.now();
    if (wait > 0) await sleep(wait);
    if (signal?.aborted) throw abortError();
    return task();
  })();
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

function cachedRequest(key, ttl, doFetch, signal, lane) {
  const cached = readCache(key, ttl);
  if (cached) return Promise.resolve(cached);
  return enqueue(doFetch, signal, lane).then((data) => {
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

/**
 * Music videos aren't something you watch for a mood, so they never get recommended:
 * anything labelled as a music video, or whose description mentions one, is dropped.
 */
const MUSIC_VIDEO = /music[\s-]*videos?\b/i;
export function isMusicVideo(a) {
  return a.type === 'Music' || MUSIC_VIDEO.test(a.synopsis ?? '');
}
const recommendable = (list) => list.filter((a) => !isMusicVideo(a));

function moodsFor(moodIds) {
  return moodIds.map((id) => MOOD_BY_ID[id]).filter(Boolean).slice(0, 2);
}

/** Compare genre names loosely: "Slice of Life", "slice-of-life" and "SliceOfLife" are the same. */
const genreKey = (name) => String(name).toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * Discovery tiers. `popular` = widely watched, `gem` = well rated but under the radar,
 * `niche` = small audiences. Thresholds are list/member counts.
 */
export const TIERS = [
  { id: 'popular', label: 'Popular', hint: 'Crowd favorites' },
  { id: 'gem', label: 'Hidden gem', hint: 'Loved, but under the radar' },
  { id: 'niche', label: 'Truly niche', hint: 'Small audiences, big hearts' },
];
const TIER_IDS = new Set(TIERS.map((t) => t.id));
const tierOf = (t) => (TIER_IDS.has(t) ? t : 'popular');

/**
 * The search attempts for one mood, strictest first. If the strict genre combinations come
 * back empty, we loosen: single genres with exclusions, then single genres on their own.
 */
function moodAttempts(mood) {
  const attempts = [];
  const seen = new Set();
  const push = (include, exclude, relaxed) => {
    const key = `${include.join('+')}|${exclude.join('+')}`;
    if (!include.length || seen.has(key)) return;
    seen.add(key);
    attempts.push({ include, exclude, relaxed });
  };
  mood.queries.forEach((set) => push(set, mood.exclude, false));
  const singles = [...new Set(mood.queries.flat())];
  singles.forEach((g) => push([g], mood.exclude, true));
  singles.forEach((g) => push([g], [], true));
  return attempts;
}

/**
 * Run attempts until we have enough results. `runAttempt` returns normalized anime.
 * Caps the number of requests so a mood click never floods the API.
 */
async function collect(attempts, runAttempt, { target = PAGE_SIZE, maxRequests = 6 } = {}) {
  // A wider pool is only a bonus for ranking: after two requests a full page is enough, so moods stay quick.
  const found = [];
  const seen = new Set();
  let requests = 0;
  for (const attempt of attempts) {
    // Count unique titles only: loosened searches often return shows we already have.
    if (found.length >= target || requests >= maxRequests || (requests >= 2 && found.length >= PAGE_SIZE)) break;
    requests += 1;
    const items = await runAttempt(attempt);
    items.forEach((a) => {
      if (seen.has(a.id)) return;
      seen.add(a.id);
      found.push(a);
    });
  }
  return found;
}

// ---------------------------------------------------------------------------
// Provider 1: Jikan-v4-compatible API (Tenrai) — MyAnimeList data
// ---------------------------------------------------------------------------

// MyAnimeList genre/theme ids, used when the provider's genre list can't be loaded.
const MAL_GENRE_IDS = {
  action: 1, adventure: 2, comedy: 4, avantgarde: 5, mystery: 7, drama: 8, fantasy: 10, horror: 14,
  music: 19, romance: 22, scifi: 24, sports: 30, sliceoflife: 36, supernatural: 37, psychological: 40,
  suspense: 41, iyashikei: 63,
};

// Where to start looking in the members-sorted list for each tier (25 shows a page), then adjusted by what comes back.
const START_PAGE = { gem: 16, niche: 60 };

// MyAnimeList member-count bands for each tier.
const MAL_MEMBERS = {
  popular: { min: 150000, max: Infinity },
  gem: { min: 15000, max: 250000 },
  niche: { min: 500, max: 30000 },
};

function dedupeLinks(links) {
  const seen = new Set();
  return links.filter((l) => l.url && l.name && !seen.has(l.name) && seen.add(l.name));
}

function jikanCompatible(name, base) {
  function get(path, params = {}, { signal, ttl = 10 * 60 * 1000 } = {}) {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
    });
    const query = qs.toString();
    const url = `${base}${path}${query ? `?${query}` : ''}`;
    return cachedRequest(url, ttl, () => fetchJson(url, {}, signal), signal, 'tenrai');
  }

  function normalize(a) {
    const images = a.images ?? {};
    return {
      id: a.mal_id,
      title: a.title_english || a.title,
      japaneseTitle: a.title_japanese || null,
      image: images.webp?.large_image_url || images.jpg?.large_image_url || images.jpg?.image_url || null,
      score: a.score ?? null,
      fans: a.members ?? null,
      episodes: a.episodes ?? null,
      year: a.year ?? a.aired?.prop?.from?.year ?? null,
      status: a.status ?? null,
      type: a.type ?? null,
      synopsis: a.synopsis ?? '',
      genres: [...(a.genres ?? []), ...(a.themes ?? [])].map((g) => g.name),
      tags: (a.demographics ?? []).map((g) => g.name),
      streaming: dedupeLinks((a.streaming ?? []).map((l) => ({ name: l.name, url: l.url }))),
      studios: (a.studios ?? []).map((s) => s.name),
      url: a.url ?? (a.mal_id ? `https://myanimelist.net/anime/${a.mal_id}` : null),
    };
  }

  let genreMapPromise = null;
  function genreMap(signal) {
    if (!genreMapPromise) {
      const opts = { signal, ttl: 24 * 60 * 60 * 1000 };
      genreMapPromise = Promise.allSettled([
        get('/genres/anime', { filter: 'genres' }, opts),
        get('/genres/anime', { filter: 'themes' }, opts),
      ]).then((results) => {
        const aborted = results.find((r) => r.status === 'rejected' && r.reason?.name === 'AbortError');
        if (aborted) {
          genreMapPromise = null;
          throw aborted.reason;
        }
        const map = { ...MAL_GENRE_IDS };
        results.forEach((r) => {
          if (r.status === 'fulfilled') (r.value?.data ?? []).forEach((g) => (map[genreKey(g.name)] = g.mal_id));
        });
        return map;
      });
    }
    return genreMapPromise;
  }

  const ids = async (names, signal) => {
    const map = await genreMap(signal);
    return names.map((n) => map[genreKey(n)]).filter(Boolean);
  };

  // Popular: sort by audience size. Gem/niche: sort by score and keep titles inside the band.
  async function search(params, tier, page, signal) {
    const band = MAL_MEMBERS[tier];
    const base = { sfw: true, limit: 25, ...params };
    if (tier === 'popular') {
      const res = await get('/anime', { ...base, order_by: 'members', sort: 'desc', page }, { signal });
      return recommendable((res.data ?? []).map(normalize));
    }
    // MyAnimeList can't filter by audience size, so list by members (biggest first) and walk to the page where the band sits:
    // look at who is on the page, then jump deeper if they are all too popular or back if they are all too small.
    let at = START_PAGE[tier] + (page - 1) * 2;
    for (let probe = 0; probe < 4; probe++) {
      const out = [];
      let first = null;
      let last = null;
      for (const p of [at, at + 1]) {
        const res = await get('/anime', { ...base, order_by: 'members', sort: 'desc', page: p }, { signal });
        const items = recommendable((res.data ?? []).map(normalize));
        const fans = (res.data ?? []).map((x) => x.members).filter((n) => n != null);
        if (fans.length) (first ??= fans[0]), (last = fans[fans.length - 1]);
        out.push(...items.filter((a) => a.fans == null || (a.fans >= band.min && a.fans <= band.max)));
        if (!res.pagination?.has_next_page) break;
      }
      if (out.length >= 5 || probe === 3) return out;
      if (first == null) at = Math.max(1, Math.floor(at / 2)); // ran off the end of a genre's list: come back
      else if (last > band.max) at += Math.max(at, 8); // everything still too popular
      else if (first < band.min) at = Math.max(1, Math.floor(at / 2)); // already too small
      else return out;
    }
    return [];
  }

  return {
    name,
    async top(tier, page, signal, size = PAGE_SIZE) {
      if (tier === 'popular') {
        const res = await get('/top/anime', { sfw: true, limit: Math.min(size, 25), page }, { signal });
        return dedupe(recommendable((res.data ?? []).map(normalize)));
      }
      return dedupe(await search({ min_score: 7.5 }, tier, page, signal)).slice(0, size);
    },
    async byMoods(moods, tier, page, signal, size = PAGE_SIZE) {
      const all = [];
      for (const mood of moods) {
        const target = Math.ceil(size / moods.length);
        const items = await collect(
          moodAttempts(mood),
          async ({ include, exclude, relaxed }) => {
            const inc = await ids(include, signal);
            if (!inc.length) return [];
            const exc = (await ids(exclude, signal)).filter((x) => !inc.includes(x));
            return search(
              { genres: inc.join(','), genres_exclude: exc.join(','), min_score: relaxed ? 6.5 : 7 },
              tier,
              page,
              signal,
            );
          },
          { target, maxRequests: tier === 'popular' ? 6 : 4 },
        );
        all.push(...items.slice(0, target + 4));
      }
      return dedupe(all).sort(byScore).slice(0, size);
    },
    async searchTitle(q, page, signal) {
      const res = await get('/anime', { q, sfw: true, limit: SEARCH_SIZE, page }, { signal });
      return (res.data ?? []).map(normalize);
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
const ANILIST_GENRES = new Map(
  [
    'Action', 'Adventure', 'Comedy', 'Drama', 'Ecchi', 'Fantasy', 'Horror', 'Mahou Shoujo', 'Mecha',
    'Music', 'Mystery', 'Psychological', 'Romance', 'Sci-Fi', 'Slice of Life', 'Sports', 'Supernatural', 'Thriller',
  ].map((g) => [genreKey(g), g]),
);
const MAL_TO_ANILIST = { suspense: 'Thriller' };
const ANILIST_TAGS = new Map(['Iyashikei', 'Avant Garde'].map((t) => [genreKey(t), t]));

function toAniList(names) {
  const genres = [];
  const tags = [];
  names.forEach((raw) => {
    const key = genreKey(raw);
    const genre = MAL_TO_ANILIST[key] ?? ANILIST_GENRES.get(key);
    if (genre) genres.push(genre);
    else if (ANILIST_TAGS.has(key)) tags.push(ANILIST_TAGS.get(key));
  });
  return { genres, tags };
}

// AniList "popularity" = number of users with the show on their list.
const ANILIST_TIER = {
  popular: { sort: ['POPULARITY_DESC'], popMin: 60000, popMax: null, minScore: 70, relaxedScore: 65 },
  gem: { sort: ['SCORE_DESC'], popMin: 6000, popMax: 80000, minScore: 72, relaxedScore: 66 },
  niche: { sort: ['SCORE_DESC'], popMin: 300, popMax: 8000, minScore: 66, relaxedScore: 60 },
};

// Small bands often hold too few matches (a mood plus a tight audience size). On the first page, a thin result loosens the
// band a step at a time (bigger audience range, slightly lower score) instead of showing a near-empty page.
const MIN_RESULTS = 8;
const widened = (t, step) => ({
  ...t,
  popMin: Math.floor(t.popMin / (1 + step * 2)),
  popMax: t.popMax == null ? null : Math.round(t.popMax * (1 + step * 1.5)),
  minScore: t.minScore - 4 * step,
  relaxedScore: t.relaxedScore - 4 * step,
});
async function widenUntilEnough(run, tier, page) {
  let best = [];
  for (let step = 0; step <= (tier === 'popular' || page > 1 ? 0 : 2); step++) {
    const items = await run(step);
    if (items.length > best.length) best = items;
    if (items.length >= MIN_RESULTS) break;
  }
  return best;
}

const MEDIA_FIELDS = `
  id idMal title { romaji english native } coverImage { extraLarge large }
  averageScore popularity episodes seasonYear status format description(asHtml: false)
  genres tags { name rank isMediaSpoiler } studios(isMain: true) { nodes { name } } siteUrl
  externalLinks { site url type isDisabled }`;

const LIST_QUERY = `
query ($page: Int, $perPage: Int, $sort: [MediaSort], $genres: [String], $genresNot: [String],
       $tags: [String], $minScore: Int, $popMin: Int, $popMax: Int) {
  Page(page: $page, perPage: $perPage) {
    media(type: ANIME, isAdult: false, format_not_in: [MUSIC], sort: $sort, genre_in: $genres, genre_not_in: $genresNot,
          tag_in: $tags, averageScore_greater: $minScore, popularity_greater: $popMin,
          popularity_lesser: $popMax) {${MEDIA_FIELDS} }
  }
}`;

const SEARCH_QUERY = `
query ($search: String, $page: Int, $perPage: Int) {
  Page(page: $page, perPage: $perPage) {
    media(type: ANIME, isAdult: false, search: $search, sort: SEARCH_MATCH) {${MEDIA_FIELDS} }
  }
}`;

const BASICS_QUERY = `
query ($ids: [Int], $page: Int) {
  Page(page: $page, perPage: 50) {
    media(type: ANIME, idMal_in: $ids) { idMal title { romaji english } coverImage { large } episodes }
  }
}`;

const GENRES_QUERY = `
query ($ids: [Int], $page: Int) {
  Page(page: $page, perPage: 50) {
    media(type: ANIME, idMal_in: $ids) { idMal genres tags { name rank isMediaSpoiler } }
  }
}`;

const FIND_FIELDS = `id idMal title { romaji english native } synonyms coverImage { large } averageScore episodes seasonYear status format genres tags { name rank isMediaSpoiler } siteUrl`;

const RELATIONS_QUERY = `
query ($ids: [Int], $page: Int) {
  Page(page: $page, perPage: 50) {
    media(type: ANIME, idMal_in: $ids) { idMal relations { edges { relationType node { idMal } } } }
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
    fans: m.popularity ?? null,
    episodes: m.episodes ?? null,
    year: m.seasonYear ?? null,
    status: STATUS_LABEL[m.status] ?? null,
    type: FORMAT_LABEL[m.format] ?? m.format ?? null,
    synopsis: cleanDescription(m.description),
    genres: [
      ...(m.genres ?? []),
      ...(m.tags ?? []).filter((t) => !t.isMediaSpoiler && t.rank >= 60).slice(0, 3).map((t) => t.name),
    ],
    tags: (m.tags ?? []).filter((t) => !t.isMediaSpoiler && t.rank >= 50).slice(0, 14).map((t) => t.name),
    streaming: dedupeLinks(
      (m.externalLinks ?? []).filter((l) => l.type === 'STREAMING' && !l.isDisabled && l.url).map((l) => ({ name: l.site, url: l.url })),
    ),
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
      'anilist',
    );
  }

  async function list(vars, signal) {
    const data = await gql(LIST_QUERY, { perPage: PAGE_SIZE, ...vars }, { signal });
    return recommendable((data?.Page?.media ?? []).map(normalizeAniList));
  }

  return {
    name: 'AniList',
    async top(tier, page, signal, size = PAGE_SIZE) {
      return widenUntilEnough(
        async (step) => {
          const t = widened(ANILIST_TIER[tier], step);
          return dedupe(await list({ page, perPage: size, sort: t.sort, minScore: t.minScore + 5, popMin: t.popMin, popMax: t.popMax }, signal));
        },
        tier,
        page,
      );
    },
    async byMoods(moods, tier, page, signal, size = PAGE_SIZE) {
      return widenUntilEnough((step) => this.byMoodsIn(moods, tier, page, signal, size, widened(ANILIST_TIER[tier], step)), tier, page);
    },
    async byMoodsIn(moods, tier, page, signal, size, t) {
      const all = [];
      for (const mood of moods) {
        const target = Math.ceil(size / moods.length);
        const items = await collect(
          moodAttempts(mood),
          async ({ include, exclude, relaxed }) => {
            const { genres, tags } = toAniList(include);
            if (!genres.length && !tags.length) return [];
            const genresNot = toAniList(exclude).genres.filter((g) => !genres.includes(g));
            return list(
              {
                page,
                perPage: size,
                sort: t.sort,
                minScore: relaxed ? t.relaxedScore : t.minScore,
                popMin: t.popMin,
                popMax: t.popMax,
                genres: genres.length ? genres : undefined,
                tags: tags.length ? tags : undefined,
                genresNot: genresNot.length ? genresNot : undefined,
              },
              signal,
            );
          },
          { target },
        );
        all.push(...items.slice(0, target + 4));
      }
      const merged = dedupe(all);
      return (tier === 'popular' ? merged.sort((a, b) => (b.fans ?? 0) - (a.fans ?? 0)) : merged.sort(byScore)).slice(
        0,
        size,
      );
    },
    /** Genres for up to hundreds of MAL ids in batches of 50. Returns Map(malId -> genre names). */
    /** Title, cover and episode count for MAL ids. Returns Map(malId -> {title, image, episodes}). */
    async basicsByMalIds(ids, signal, onProgress) {
      const out = new Map();
      for (let i = 0; i < ids.length; i += 50) {
        const data = await gql(BASICS_QUERY, { ids: ids.slice(i, i + 50), page: 1 }, { signal, ttl: 24 * 60 * 60 * 1000 });
        (data?.Page?.media ?? []).forEach((m) =>
          out.set(m.idMal, {
            title: m.title?.english || m.title?.romaji || null,
            image: m.coverImage?.large ?? null,
            episodes: m.episodes ?? null,
          }),
        );
        onProgress?.(Math.min(ids.length, i + 50), ids.length);
      }
      return out;
    },
    /** How shows connect to each other. Returns Map(malId -> [{ type: 'PREQUEL', id: malId }]). */
    async relationsByMalIds(ids, signal) {
      const out = new Map();
      for (let i = 0; i < ids.length; i += 50) {
        const data = await gql(RELATIONS_QUERY, { ids: ids.slice(i, i + 50), page: 1 }, { signal, ttl: 24 * 60 * 60 * 1000 });
        (data?.Page?.media ?? []).forEach((m) =>
          out.set(m.idMal, (m.relations?.edges ?? []).filter((e) => e.node?.idMal).map((e) => ({ type: e.relationType, id: e.node.idMal }))),
        );
      }
      return out;
    },
    /** Look shows up by title, many per request. Returns [title, show or null]: a show only counts if its title really matches. */
    async findByTitles(titles, signal) {
      const squash = (t) => String(t ?? '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
      const chunks = [];
      for (let i = 0; i < titles.length; i += 16) chunks.push(titles.slice(i, i + 16));
      const runs = await Promise.allSettled(
        chunks.map(async (chunk) => {
          const vars = Object.fromEntries(chunk.map((t, j) => [`s${j}`, t]));
          const query = `query (${chunk.map((_, j) => `$s${j}: String`).join(', ')}) { ${chunk
            .map((_, j) => `m${j}: Page(perPage: 1) { media(search: $s${j}, type: ANIME, isAdult: false, sort: SEARCH_MATCH) { ${FIND_FIELDS} } }`)
            .join(' ')} }`;
          const data = await gql(query, vars, { signal, ttl: 24 * 60 * 60 * 1000 });
          return chunk.map((t, j) => {
            const m = data?.[`m${j}`]?.media?.[0];
            if (!m) return [t, null];
            const want = squash(t);
            const names = [m.title?.english, m.title?.romaji, m.title?.native, ...(m.synonyms ?? [])].map(squash).filter((n) => n.length >= 3);
            return [t, names.some((n) => n.includes(want) || want.includes(n)) ? normalizeAniList(m) : null];
          });
        }),
      );
      if (signal?.aborted) throw abortError();
      return runs.flatMap((r) => (r.status === 'fulfilled' ? r.value : []));
    },
    async genresByMalIds(ids, signal) {
      const out = new Map();
      for (let i = 0; i < ids.length; i += 50) {
        const data = await gql(GENRES_QUERY, { ids: ids.slice(i, i + 50), page: 1 }, { signal, ttl: 24 * 60 * 60 * 1000 });
        (data?.Page?.media ?? []).forEach((m) =>
          out.set(m.idMal, [
            ...(m.genres ?? []),
            ...(m.tags ?? []).filter((t) => !t.isMediaSpoiler && t.rank >= 60).slice(0, 3).map((t) => t.name),
          ]),
        );
      }
      return out;
    },
    async searchTitle(search, page, signal) {
      const data = await gql(SEARCH_QUERY, { search, page, perPage: SEARCH_SIZE }, { signal });
      return (data?.Page?.media ?? []).map(normalizeAniList);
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

const TENRAI = jikanCompatible('Tenrai', 'https://api.tenrai.org/v1');
const ANILIST = anilist();

// Popular lists come straight from MyAnimeList data. AniList can filter by audience size
// on the server, so it leads for hidden gems and niche picks.
const ORDER = {
  popular: [TENRAI, ANILIST],
  gem: [ANILIST, TENRAI],
  niche: [ANILIST, TENRAI],
};

// Providers that were unreachable this session are skipped until the tab is reloaded.
const dead = new Set();
// A provider that failed is skipped for a few minutes, not for the whole tab session (a blip must not switch it off for good).
const DEAD_MS = 3 * 60 * 1000;
const deadAt = new Map();
try {
  const saved = JSON.parse(sessionStorage.getItem(DEAD_KEY) ?? '{}');
  Object.entries(Array.isArray(saved) ? {} : saved).forEach(([n, t]) => Date.now() - t < DEAD_MS && (dead.add(n), deadAt.set(n, t)));
} catch {
  /* ignore */
}
function markDead(provider) {
  dead.add(provider.name);
  deadAt.set(provider.name, Date.now());
  setTimeout(() => dead.delete(provider.name), DEAD_MS);
  try {
    sessionStorage.setItem(DEAD_KEY, JSON.stringify(Object.fromEntries(deadAt)));
  } catch {
    /* ignore */
  }
}

const unreachable = (err) => err instanceof TypeError || (err.status && (err.status >= 500 || err.status === 403 || err.status === 429));

/**
 * Try providers in order. An unreachable provider is skipped for the rest of the session;
 * an empty list falls through to the next provider. Returns [] only if every provider is empty.
 */
async function withFallback(providers, call, signal, { emptyIsMiss = false } = {}) {
  const live = providers.filter((p) => !dead.has(p.name));
  const order = live.length ? live : providers; // all marked dead? try again anyway
  let lastError = null;
  let empty = null;
  for (const provider of order) {
    try {
      const result = await call(provider);
      if (emptyIsMiss && Array.isArray(result) && result.length === 0) {
        empty = result;
        continue;
      }
      return result;
    } catch (err) {
      if (err.name === 'AbortError' || signal?.aborted) throw err;
      lastError = err;
      if (unreachable(err)) markDead(provider);
      console.warn(`[animood] ${provider.name} failed: ${err.message}`);
    }
  }
  if (empty) return empty;
  throw lastError ?? new Error('No data source available');
}

export function getTopAnime(page = 1, signal, tier = 'popular', size = PAGE_SIZE) {
  const t = tierOf(tier);
  return withFallback(ORDER[t], (p) => p.top(t, page, signal, size), signal, { emptyIsMiss: true });
}

export function recommendForMoods(moodIds, page = 1, signal, tier = 'popular', size = PAGE_SIZE) {
  const t = tierOf(tier);
  const moods = moodsFor(moodIds);
  if (!moods.length) return getTopAnime(page, signal, t, size);
  return withFallback(ORDER[t], (p) => p.byMoods(moods, t, page, signal, size), signal, { emptyIsMiss: true });
}

/** Shows by name, best match first. AniList leads because it also knows alternative titles and abbreviations. */
export const SEARCH_SIZE = 24;
export function searchAnime(q, page = 1, signal) {
  return withFallback([ANILIST, TENRAI], (p) => p.searchTitle(q, page, signal), signal, { emptyIsMiss: page === 1 });
}

export function getAnime(id, signal) {
  return withFallback([TENRAI, ANILIST], (p) => p.anime(id, signal), signal);
}

/** Where to watch: streaming links for a show (AniList knows them even when the main provider doesn't). */
export async function getStreamingLinks(id, signal) {
  const anime = await ANILIST.anime(id, signal);
  return anime.streaming ?? [];
}

/** Title / cover / episodes for MAL ids (used to fill the watchlist from an imported list). Throws if AniList is unreachable. */
export function getBasicsForMalIds(ids, signal, onProgress) {
  return ANILIST.basicsByMalIds(ids, signal, onProgress);
}

/** Hand-picked titles looked up on AniList, as [title, show or null] pairs. [] if AniList is unreachable. */
export async function getShowsByTitles(titles, signal) {
  try {
    return await ANILIST.findByTitles(titles, signal);
  } catch (err) {
    if (err.name === 'AbortError' || signal?.aborted) throw err;
    console.warn(`[animood] title lookup failed: ${err.message}`);
    return [];
  }
}

/** Prequel / sequel links between shows (AniList). Empty map if AniList is unreachable, so callers fall back to title checks. */
export async function getRelationsForMalIds(ids, signal) {
  try {
    return await ANILIST.relationsByMalIds(ids, signal);
  } catch (err) {
    if (err.name === 'AbortError' || signal?.aborted) throw err;
    console.warn(`[animood] relations lookup failed: ${err.message}`);
    return new Map();
  }
}

/** Genre names for a batch of MAL ids (used to learn from an imported list). Empty map if AniList is unreachable. */
export async function getGenresForMalIds(ids, signal) {
  try {
    return await ANILIST.genresByMalIds(ids, signal);
  } catch (err) {
    if (err.name === 'AbortError' || signal?.aborted) throw err;
    console.warn(`[animood] genre lookup failed: ${err.message}`);
    return new Map();
  }
}
