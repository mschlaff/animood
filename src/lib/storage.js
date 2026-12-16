// Tiny localStorage-backed stores (watchlist + mood timeline) shared across components.
// No account needed: everything lives in the browser.

import { useCallback, useSyncExternalStore } from 'react';

const listeners = new Set();
const cache = new Map(); // key -> { raw, value }

const EMPTY_OBJECT = Object.freeze({});
const EMPTY_ARRAY = Object.freeze([]);

function subscribe(listener) {
  listeners.add(listener);
  const onStorage = (e) => {
    if (e.storageArea === localStorage) listener();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

function snapshot(key, fallback) {
  let raw = null;
  try {
    raw = localStorage.getItem(key);
  } catch {
    /* storage blocked */
  }
  const hit = cache.get(key);
  if (hit && hit.raw === raw) return hit.value;
  let value = fallback;
  if (raw) {
    try {
      value = JSON.parse(raw);
    } catch {
      value = fallback;
    }
  }
  cache.set(key, { raw, value });
  return value;
}

const writeHooks = new Set();
/** Called after every local write: (key, value, { silent }). Used by cloud sync. */
export function onWrite(hook) {
  writeHooks.add(hook);
  return () => writeHooks.delete(hook);
}
export function readKey(key, fallback = null) {
  return snapshot(key, fallback);
}
/** Write without telling cloud sync (used when applying data that came from the cloud). */
export function writeKeySilently(key, value) {
  write(key, value, true);
}

function write(key, value, silent = false) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* quota or blocked — keep working in-memory for this session */
    cache.set(key, { raw: JSON.stringify(value), value });
  }
  listeners.forEach((l) => l());
  writeHooks.forEach((h) => h(key, value, { silent }));
}

function useStored(key, fallback) {
  const get = useCallback(() => snapshot(key, fallback), [key, fallback]);
  const value = useSyncExternalStore(subscribe, get, () => fallback);
  const set = useCallback((next) => write(key, next), [key]);
  return [value, set];
}

const WATCHLIST_KEY = 'animood:watchlist';
const MOODLOG_KEY = 'animood:moodlog';
const FEEDBACK_KEY = 'animood:feedback';
const MAL_KEY = 'animood:mal';
const PROFILE_KEY = 'animood:profile';

const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

/**
 * Watchlist keyed by MAL id.
 * entry: { id, title, image, episodes, status, progress, mood, note, addedAt, updatedAt }
 * status: 'plan' | 'watching' | 'completed'
 */
export function useWatchlist() {
  const [items, setItems] = useStored(WATCHLIST_KEY, EMPTY_OBJECT);

  const add = useCallback(
    (anime, patch = {}) => {
      const now = new Date().toISOString();
      const existing = items[anime.id];
      setItems({
        ...items,
        [anime.id]: {
          id: anime.id,
          title: anime.title,
          image: anime.image ?? null,
          episodes: anime.episodes ?? null,
          status: 'plan',
          progress: 0,
          mood: null,
          note: '',
          addedAt: now,
          ...existing,
          ...patch,
          updatedAt: now,
        },
      });
    },
    [items, setItems],
  );

  const update = useCallback(
    (id, patch) => {
      const current = items[id];
      if (!current) return;
      setItems({ ...items, [id]: { ...current, ...patch, updatedAt: new Date().toISOString() } });
    },
    [items, setItems],
  );

  const remove = useCallback(
    (id) => {
      const next = { ...items };
      delete next[id];
      setItems(next);
    },
    [items, setItems],
  );

  /** Add many entries in one write, leaving anything already in the watchlist untouched. Returns how many were new. */
  const addMissing = useCallback(
    (entries) => {
      const next = { ...items };
      let added = 0;
      entries.forEach((e) => {
        if (!next[e.id]) {
          next[e.id] = e;
          added += 1;
        }
      });
      if (added) setItems(next);
      return added;
    },
    [items, setItems],
  );

  return { items, add, update, remove, addMissing };
}

/**
 * Mood timeline entries, newest first when read through `entries`.
 * entry: { id, at (ISO), mood (id or free text), note, animeId?, animeTitle? }
 */
export function useMoodLog() {
  const [raw, setRaw] = useStored(MOODLOG_KEY, EMPTY_ARRAY);

  const add = useCallback(
    (entry) => {
      setRaw([{ id: uid(), at: new Date().toISOString(), note: '', ...entry }, ...raw]);
    },
    [raw, setRaw],
  );

  const remove = useCallback(
    (id) => {
      setRaw(raw.filter((e) => e.id !== id));
    },
    [raw, setRaw],
  );

  return { entries: raw, add, remove };
}

/**
 * "Fits me" / "Not for me" ratings, keyed by anime id.
 * entry: { id, title, v (1 | -1), mood (id | null), genres, at }
 * Tapping the same rating again removes it.
 */
export function useFeedback() {
  const [items, setItems] = useStored(FEEDBACK_KEY, EMPTY_OBJECT);

  const rate = useCallback(
    (anime, v, mood = null) => {
      if (items[anime.id]?.v === v) {
        const next = { ...items };
        delete next[anime.id];
        setItems(next);
        return;
      }
      setItems({
        ...items,
        [anime.id]: {
          id: anime.id,
          title: anime.title,
          alt: anime.japaneseTitle ?? null,
          v,
          mood: mood ?? null,
          genres: (anime.genres ?? []).slice(0, 8),
          at: new Date().toISOString(),
        },
      });
    },
    [items, setItems],
  );

  const reset = useCallback(() => setItems({}), [setItems]);

  return { items, rate, reset };
}

/**
 * Your imported MyAnimeList list (profile or export file), or null when not connected.
 * data: { username, source: 'profile' | 'file', importedAt, hideSeen, entries: { id: [status, score] },
 *         seeds: [{ id, v, genres }] }
 */
export function useMal() {
  const [data, setData] = useStored(MAL_KEY, null);
  const connect = useCallback((next) => setData({ hideSeen: true, ...next }), [setData]);
  const setHideSeen = useCallback((hideSeen) => data && setData({ ...data, hideSeen }), [data, setData]);
  const disconnect = useCallback(() => setData(null), [setData]);
  return { data, connect, setHideSeen, disconnect };
}

const NO_PROFILE = {};
/** Display name and avatar colour. Works signed out too (stays on this device). */
export function useProfile() {
  const [profile, setProfile] = useStored(PROFILE_KEY, NO_PROFILE);
  const update = useCallback((patch) => setProfile({ ...profile, ...patch, updatedAt: new Date().toISOString() }), [profile, setProfile]);
  return { profile, update };
}
