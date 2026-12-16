import { canonMood, moodCounts, weekRecap, streak, likesByMood } from '../../src/lib/insights.js';
let bad = 0; const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) { bad++; console.log('FAIL', m, JSON.stringify(a), '!=', JSON.stringify(b)); } };
const now = new Date(2026, 11, 16, 15, 0).getTime();
const at = (daysAgo, h = 10) => new Date(2026, 11, 16 - daysAgo, h).toISOString();
const log = [
  { mood: 'calm', at: at(0) }, { mood: 'calm', at: at(1) }, { mood: 'energetic', at: at(2) }, { mood: 'calm', at: at(3, 9) },
  { mood: 'melancholy', at: at(9) }, { mood: 'melancholy', at: at(10) }, { mood: 'tired and sleepy', at: at(20) }, { mood: 'zzzz', at: at(1) },
];
eq(canonMood('calm'), 'calm', 'id passes through'); eq(canonMood('zzzz'), null, 'unknown text'); eq(canonMood(null), null, 'null');
eq(moodCounts(log, 7, now).slice(0, 2), [{ id: 'calm', count: 3 }, { id: 'energetic', count: 1 }], 'week counts');
eq(moodCounts(log, 30, now).find((m) => m.id === 'melancholy').count, 2, '30 day counts include older entries');
eq(moodCounts(log, 7, now).some((m) => m.id === 'melancholy'), false, '7 day window excludes day 9');
const r = weekRecap(log, now);
eq([r.thisWeek.entries, r.thisWeek.days, r.thisWeek.top.id], [5, 4, 'calm'], 'this week'); // zzzz counts as an entry but has no mood
eq([r.lastWeek.entries, r.lastWeek.top.id], [2, 'melancholy'], 'last week');
eq(streak(log, now), 4, 'streak today..3 days ago');
eq(streak([{ mood: 'calm', at: at(1) }], now), 1, 'streak alive until today ends');
eq(streak([{ mood: 'calm', at: at(2) }], now), 0, 'streak broken');
eq(streak([], now), 0, 'empty');
const fb = { 1: { v: 1, mood: 'calm', genres: ['Slice of Life', 'Iyashikei'] }, 2: { v: 1, mood: 'calm', genres: ['Slice of Life'] }, 3: { v: -1, mood: 'calm', genres: ['Action'] }, 4: { v: 1, mood: 'intense', genres: ['Action'] }, 5: { v: 1, mood: null, genres: ['Drama'] } };
eq(likesByMood(fb), [{ id: 'calm', n: 2, genres: ['Slice of Life', 'Iyashikei'] }], 'likes by mood needs 2 ratings, ignores dislikes and mood-less');
console.log(bad ? 'FAILED' : 'all passed');
