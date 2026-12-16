// Pure helpers behind the Timeline "Insights" card. `log` is the mood journal
// ({ mood, at }), `feedback` is the ratings map from storage.js.

import { MOOD_BY_ID, matchMoodsFromText } from './moods.js';

const DAY = 24 * 60 * 60 * 1000;
const startOfDay = (d) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x.getTime();
};

/** A journal entry's mood as a known mood id (typed feelings are matched by words), else null. */
export function canonMood(mood) {
  if (!mood) return null;
  if (MOOD_BY_ID[mood]) return mood;
  return matchMoodsFromText(String(mood))[0]?.id ?? null;
}

/** [{ id, count }] for entries in the last `days` days, most felt first. */
export function moodCounts(log, days, now = Date.now()) {
  const from = startOfDay(now) - (days - 1) * DAY;
  const counts = {};
  log.forEach((e) => {
    const id = canonMood(e.mood);
    if (id && new Date(e.at).getTime() >= from) counts[id] = (counts[id] ?? 0) + 1;
  });
  return Object.entries(counts)
    .map(([id, count]) => ({ id, count }))
    .sort((a, b) => b.count - a.count || a.id.localeCompare(b.id));
}

/** This week (last 7 days) against the 7 days before it. */
export function weekRecap(log, now = Date.now()) {
  const today = startOfDay(now);
  const slice = (fromDay, toDay) => {
    const rows = log.filter((e) => {
      const t = new Date(e.at).getTime();
      return t >= today - fromDay * DAY && t < today - toDay * DAY + DAY;
    });
    const days = new Set(rows.map((e) => startOfDay(e.at)));
    return { entries: rows.length, days: days.size, top: moodCounts(rows, 9999, now)[0] ?? null };
  };
  return { thisWeek: slice(6, 0), lastWeek: slice(13, 7) };
}

/** Consecutive days with a check-in, ending today (or yesterday, so the streak survives until you check in). */
export function streak(log, now = Date.now()) {
  const days = new Set(log.map((e) => startOfDay(e.at)));
  let day = startOfDay(now);
  if (!days.has(day)) day -= DAY;
  let n = 0;
  while (days.has(day)) {
    n += 1;
    day -= DAY;
  }
  return n;
}

/** For each mood you've rated shows under at least twice: the genres you liked most. */
export function likesByMood(feedback, minRatings = 2) {
  const byMood = {};
  Object.values(feedback ?? {}).forEach((f) => {
    const id = canonMood(f.mood);
    if (f.v !== 1 || !id) return;
    const m = (byMood[id] ??= { n: 0, genres: {} });
    m.n += 1;
    (f.genres ?? []).forEach((g) => (m.genres[g] = (m.genres[g] ?? 0) + 1));
  });
  return Object.entries(byMood)
    .filter(([, m]) => m.n >= minRatings)
    .map(([id, m]) => ({
      id,
      n: m.n,
      genres: Object.entries(m.genres)
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, 3)
        .map(([g]) => g),
    }))
    .filter((m) => m.genres.length)
    .sort((a, b) => b.n - a.n);
}
