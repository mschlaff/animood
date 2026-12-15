// Learns your taste from "Fits me" / "Not for me" taps. Everything stays in the browser.
//
// Each rating stores the show's genres and the mood you were in. From those we compute an
// affinity per genre (-1..1): how much you tend to like it. Ratings made in the same mood
// count fully, ratings from other moods count half, and ratings with no mood (e.g. from a
// details page) count a bit less than a same-mood tap. Small samples are shrunk toward zero
// so one tap nudges rather than dictates.

const MIN_RATINGS_TO_RANK = 2;
const SAME_MOOD = 1;
const OTHER_MOOD = 0.5;
const NO_MOOD = 0.8;
const SHRINK = 1.5; // larger = slower to trust few ratings
const RANK_WEIGHT = 1; // how far affinity can move a show up or down the list
const ALREADY_LOVED_PENALTY = 0.6; // shows you already marked "fits" drop below fresh picks (they may fall off page 1)
const REASON_THRESHOLD = 0.25;

export const key = (name) => String(name).toLowerCase().replace(/[^a-z0-9]/g, '');
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

export const ratingCount = (feedback) => Object.keys(feedback ?? {}).length;

/** True once there are enough ratings to start re-ranking picks. */
export const isTuned = (feedback) => ratingCount(feedback) >= MIN_RATINGS_TO_RANK;

/** Genre affinities for the moods in play. Returns { aff: {key: -1..1}, labels: {key: name} }. */
export function buildAffinity(feedback, moodIds = []) {
  const sums = {};
  const counts = {};
  const labels = {};
  Object.values(feedback ?? {}).forEach((entry) => {
    const moodWeight = entry.mood ? (moodIds.includes(entry.mood) ? SAME_MOOD : OTHER_MOOD) : NO_MOOD;
    const weight = entry.v * moodWeight;
    new Set(entry.genres ?? []).forEach((genre) => {
      const k = key(genre);
      sums[k] = (sums[k] ?? 0) + weight;
      counts[k] = (counts[k] ?? 0) + 1;
      labels[k] = genre;
    });
  });
  const aff = {};
  Object.keys(sums).forEach((k) => {
    aff[k] = sums[k] / (counts[k] + SHRINK);
  });
  return { aff, labels };
}

/** How much this show matches your taste, -1..1. Matching several liked genres adds up. */
export function affinityOf(anime, aff) {
  const keys = new Set((anime.genres ?? []).map(key));
  let sum = 0;
  keys.forEach((k) => {
    sum += aff[k] ?? 0;
  });
  return clamp(sum / 2, -1, 1);
}

/** "Because you like Drama": the liked genre of this show that you're keenest on, if any. */
function reasonFor(anime, aff, labels) {
  let best = null;
  new Set((anime.genres ?? []).map(key)).forEach((k) => {
    if ((aff[k] ?? 0) >= REASON_THRESHOLD && (!best || aff[k] > aff[best])) best = k;
  });
  return best ? `Because you like ${labels[best]}` : null;
}

/**
 * Re-rank candidates for you. Always hides shows you rejected. Once you've given enough
 * ratings it also sorts by (score + taste), and attaches a `reason` where taste lifted a pick.
 */
export function personalize(items, feedback, moodIds = [], size = 12) {
  const visible = items.filter((a) => feedback?.[a.id]?.v !== -1);
  if (!isTuned(feedback)) return visible.slice(0, size);

  const { aff, labels } = buildAffinity(feedback, moodIds);
  return visible
    .map((anime) => {
      const base = (anime.score ?? 7) / 10;
      const loved = feedback[anime.id]?.v === 1;
      const rank = base + RANK_WEIGHT * affinityOf(anime, aff) - (loved ? ALREADY_LOVED_PENALTY : 0);
      return { anime, rank, reason: loved ? null : reasonFor(anime, aff, labels) };
    })
    .sort((a, b) => b.rank - a.rank)
    .slice(0, size)
    .map(({ anime, reason }) => (reason ? { ...anime, reason } : anime));
}

/** Short plain-language summary for the UI: what you lean toward / away from. */
export function tasteSummary(feedback, moodIds = []) {
  const { aff, labels } = buildAffinity(feedback, moodIds);
  const entries = Object.entries(aff).sort((a, b) => b[1] - a[1]);
  return {
    likes: entries.filter(([, v]) => v >= REASON_THRESHOLD).slice(0, 3).map(([k]) => labels[k]),
    dislikes: entries.filter(([, v]) => v <= -REASON_THRESHOLD).slice(-3).reverse().map(([k]) => labels[k]),
  };
}
