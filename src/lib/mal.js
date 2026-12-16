// Read your MyAnimeList list so animood can skip what you've seen and learn from what you rated.
//
// Browsers don't let a website read a MyAnimeList profile directly, so the way in is your
// list export (MyAnimeList > Export My List), a .xml or .xml.gz file read on your device.
// Nothing is uploaded anywhere. The result is { [malId]: { s: status, sc: score, p: episodes } }.

import { getBasicsForMalIds, getGenresForMalIds } from './api.js';

export const EXPORT_URL = 'https://myanimelist.net/panel.php?go=export';

export const STATUS_LABEL = {
  watching: 'Watching',
  completed: 'Completed',
  onhold: 'On hold',
  dropped: 'Dropped',
  plan: 'Plan to watch',
};
/** Statuses that count as "you've seen this" for hiding picks. */
export const SEEN_STATUSES = new Set(['watching', 'completed', 'onhold', 'dropped']);

const NUMERIC_STATUS = { 1: 'watching', 2: 'completed', 3: 'onhold', 4: 'dropped', 6: 'plan' };

export function normalizeStatus(value) {
  const raw = String(value ?? '').trim().toLowerCase();
  if (NUMERIC_STATUS[raw]) return NUMERIC_STATUS[raw];
  const flat = raw.replace(/[^a-z]/g, '');
  if (flat === 'watching' || flat === 'currentlywatching') return 'watching';
  if (flat === 'completed') return 'completed';
  if (flat === 'onhold') return 'onhold';
  if (flat === 'dropped') return 'dropped';
  if (flat === 'plantowatch' || flat === 'plan') return 'plan';
  return null;
}

export class MalError extends Error {
  constructor(kind, message) {
    super(message);
    this.kind = kind; // 'empty' | 'bad_file'
  }
}

// ---------------------------------------------------------------------------
// Export file (.xml or .xml.gz)
// ---------------------------------------------------------------------------

async function readFileText(file) {
  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);
  const gzipped = bytes[0] === 0x1f && bytes[1] === 0x8b;
  if (!gzipped) return new TextDecoder().decode(buf);
  if (typeof DecompressionStream === 'undefined') {
    throw new MalError('bad_file', 'This browser cannot open .gz files. Unzip the export first, then upload the .xml file.');
  }
  const stream = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).text();
}

/** Parse MyAnimeList's "Export My List" XML text. Throws MalError('bad_file' | 'empty'). */
export function parseExportXml(text) {
  const doc = new DOMParser().parseFromString(text, 'text/xml');
  if (doc.querySelector('parsererror') || !doc.querySelector('myanimelist')) {
    throw new MalError('bad_file', "That doesn't look like a MyAnimeList export.");
  }
  const val = (node, tag) => node.querySelector(tag)?.textContent?.trim() ?? '';
  const entries = {};
  doc.querySelectorAll('anime').forEach((node) => {
    const id = Number(val(node, 'series_animedb_id'));
    const status = normalizeStatus(val(node, 'my_status'));
    if (!id || !status) return;
    entries[id] = { s: status, sc: Number(val(node, 'my_score')) || 0, p: Number(val(node, 'my_watched_episodes')) || 0 };
  });
  if (!Object.keys(entries).length) throw new MalError('empty', 'That export has no anime in it.');
  const username = doc.querySelector('myinfo user_name')?.textContent?.trim() || null;
  return { username, entries };
}

export async function readExportFile(file) {
  if (!file) throw new MalError('bad_file', 'No file chosen.');
  if (file.size > 40 * 1024 * 1024) throw new MalError('bad_file', 'That file is too large to be a list export.');
  let text;
  try {
    text = await readFileText(file);
  } catch (err) {
    if (err instanceof MalError) throw err;
    throw new MalError('bad_file', "Couldn't open that file. Upload the animelist .xml.gz from MyAnimeList's export page.");
  }
  return parseExportXml(text);
}

// ---------------------------------------------------------------------------
// Learning from the list
// ---------------------------------------------------------------------------

const LIKE_MIN = 8;
const DISLIKE_MAX = 5;

/** Which shows teach us the most: your highest and lowest scores (and unscored drops). */
export function chooseSeedCandidates(entries, { likes = 80, dislikes = 40 } = {}) {
  const rows = Object.entries(entries).map(([id, e]) => ({ id: Number(id), ...e }));
  const liked = rows
    .filter((r) => r.sc >= LIKE_MIN)
    .sort((a, b) => b.sc - a.sc)
    .slice(0, likes)
    .map((r) => ({ id: r.id, v: 1, g: r.g }));
  const disliked = rows
    .filter((r) => (r.sc >= 1 && r.sc <= DISLIKE_MAX) || (r.s === 'dropped' && r.sc === 0))
    .sort((a, b) => a.sc - b.sc)
    .slice(0, dislikes)
    .map((r) => ({ id: r.id, v: -1, g: r.g }));
  return [...liked, ...disliked];
}

/** Turn a list into taste seeds: [{ id, v, genres }]. Fetches genres for entries that lack them. */
export async function buildSeeds(entries, signal) {
  const picks = chooseSeedCandidates(entries);
  const missing = picks.filter((p) => !p.g?.length).map((p) => p.id);
  const fetched = missing.length ? await getGenresForMalIds(missing, signal) : new Map();
  return picks
    .map((p) => ({ id: p.id, v: p.v, genres: (p.g?.length ? p.g : fetched.get(p.id) ?? []).slice(0, 8) }))
    .filter((p) => p.genres.length);
}

/** Compact form for storage: { id: [status, score, episodesWatched] }. */
export function compactEntries(entries) {
  return Object.fromEntries(Object.entries(entries).map(([id, e]) => [id, [e.s, e.sc, e.p ?? 0]]));
}

export function summarize(compact) {
  const counts = { seen: 0, plan: 0, total: 0 };
  Object.values(compact ?? {}).forEach(([s]) => {
    counts.total += 1;
    if (SEEN_STATUSES.has(s)) counts.seen += 1;
    else if (s === 'plan') counts.plan += 1;
  });
  return counts;
}

/** Set of MAL ids (as strings) that count as seen. */
export function seenIds(compact) {
  const out = new Set();
  Object.entries(compact ?? {}).forEach(([id, [s]]) => {
    if (SEEN_STATUSES.has(s)) out.add(id);
  });
  return out;
}

/** Seeds as feedback-shaped entries so the taste model can treat them like ratings. */
export function seedsAsFeedback(seeds) {
  const out = {};
  (seeds ?? []).forEach((s) => {
    out[s.id] = { id: s.id, v: s.v, mood: null, genres: s.genres, title: '', seed: true };
  });
  return out;
}

// ---------------------------------------------------------------------------
// Fill the watchlist from the imported list
// ---------------------------------------------------------------------------

// The watchlist has three shelves. On hold counts as watching; dropped shows are left out.
const SHELF = { watching: 'watching', onhold: 'watching', completed: 'completed', plan: 'plan' };

/**
 * Turn an imported list into watchlist entries (without touching existing ones).
 * Returns { entries, skippedDropped, unresolved }.
 */
export async function buildWatchlistEntries(compact, signal, onProgress) {
  const wanted = Object.entries(compact ?? {}).filter(([, [s]]) => SHELF[s]);
  const skippedDropped = Object.values(compact ?? {}).filter(([s]) => s === 'dropped').length;
  const ids = wanted.map(([id]) => Number(id));
  const basics = ids.length ? await getBasicsForMalIds(ids, signal, onProgress) : new Map();
  const now = new Date().toISOString();
  let unresolved = 0;
  const entries = wanted.map(([id, [status, , watched = 0]]) => {
    const info = basics.get(Number(id));
    if (!info) unresolved += 1;
    const episodes = info?.episodes ?? null;
    const shelf = SHELF[status];
    return {
      id: Number(id),
      title: info?.title ?? `MyAnimeList #${id}`,
      image: info?.image ?? null,
      episodes,
      status: shelf,
      progress: shelf === 'completed' ? (episodes ?? watched) : shelf === 'watching' ? Math.min(watched, episodes ?? watched) : 0,
      mood: null,
      note: status === 'onhold' ? 'On hold on MyAnimeList' : '',
      addedAt: now,
      updatedAt: now,
      fromMal: true,
    };
  });
  return { entries, skippedDropped, unresolved };
}
