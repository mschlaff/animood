import { MOODS } from './moods.js';
// The taste survey: moods and genres you love (profile.taste = { moods, likes }); genres you dislike go into profile.avoidGenres.
// The likes become pretend "Fits me" ratings, so the same taste model that learns from your taps starts out knowing them.

const COPIES = 2; // one pretend rating moves a genre only a little, two give a clear lean
const genresOfMood = (m) => [...new Set(m.queries.flat())];

export function surveySeeds(taste) {
  const out = {};
  const add = (id, genres, mood) => {
    for (let i = 0; i < COPIES; i++) out[`${id}:${i}`] = { id: `${id}:${i}`, v: 1, mood, genres, title: '', seed: true };
  };
  (taste?.likes ?? []).forEach((g) => add(`survey:g:${g}`, [g], null));
  (taste?.moods ?? []).forEach((id) => {
    const m = MOODS.find((x) => x.id === id);
    if (m) add(`survey:m:${id}`, genresOfMood(m), id);
  });
  return out;
}
