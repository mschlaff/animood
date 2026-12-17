import assert from 'node:assert/strict';
import { scorePicks, auraFor } from '../../src/lib/quiz.js';
import { MOODS } from '../../src/lib/moods.js';

const cozy = { genres: ['Slice of Life', 'Comedy'], tags: [], synopsis: '' };
const dark = { genres: ['Action', 'Suspense', 'Psychological'], tags: [], synopsis: '' };
assert.equal(scorePicks([cozy, cozy, cozy]).top === 'cozy' || scorePicks([cozy, cozy, cozy]).top === 'calm', true);
assert.equal(scorePicks([dark, dark, dark]).top, 'intense');
assert.equal(scorePicks([{ genres: [], tags: [], synopsis: '' }]).top, 'dreamy'); // nothing matches: gentle default
console.log('quiz ok');

import { firstEntries } from '../../src/lib/quiz.js';
const t = (title, year, type = 'TV') => ({ title, year, type });
const kept = firstEntries([t('Gintama Season 4', 2015), t('Gintama', 2006), t('Gintama: The Movie', 2010, 'Movie'), t('Mob Psycho 100 II', 2019), t('Your Name', 2016, 'Movie'),
  t('Kaguya-sama: Love is War', 2019), t('Kaguya-sama: Love is War 2nd Season', 2020), t('Bleach: OVA', 2005, 'OVA'), t('Re:Zero', 2016)]).map((a) => a.title);
assert.deepEqual(kept, ['Your Name', 'Kaguya-sama: Love is War', 'Re:Zero']);
console.log('firstEntries ok');

const names = new Set();
MOODS.forEach((a) => MOODS.forEach((b) => a.id !== b.id && names.add(auraFor(a.id, b.id).name)));
assert.equal(names.size, 56, 'every mood pair gets its own aura name');
assert.equal(auraFor('cozy', null).name, 'Little Blanket Cloud');
const r = scorePicks([cozy, cozy, cozy]);
assert.equal(r.meters.length, 3); assert.equal(r.meters[0].pct, 99);
console.log('auras ok');

import { isBlocked } from '../../src/lib/quiz.js';
for (const t of ['Dragon Ball Z', 'DRAGON BALL DAIMA', 'Naruto: Shippuden', 'Boruto', 'One Piece Film: Red', 'Bleach: Thousand-Year Blood War', 'Gintama°', 'Gintama: The Final']) assert.equal(isBlocked({ title: t }), true, t);
assert.equal(isBlocked({ title: 'Silver Spoon', japaneseTitle: '銀の匙' }), false);
assert.equal(isBlocked({ title: 'X', japaneseTitle: '銀魂' }), true);
assert.equal(isBlocked({ title: 'Piece of Cake' }), false);
const dupes = firstEntries([t('Gintama', 2006), t('Gintama.', 2015), t('Frieren', 2023), t('Frieren: Beyond Journey\'s End', 2023), t('Dragon Ball Z', 1989), t('Cowboy Bebop', 1998)]).map((a) => a.title);
assert.deepEqual(dupes, ['Frieren', 'Cowboy Bebop']);
console.log('blocklist ok');

import { firstOfFranchise, isTaken } from '../../src/lib/quiz.js';
const sh = (id, title, year) => ({ id, title, year });
const rel = new Map([[2, [{ type: 'PREQUEL', id: 1 }]], [1, [{ type: 'SEQUEL', id: 2 }]], [3, [{ type: 'SIDE_STORY', id: 4 }]], [4, [{ type: 'PARENT', id: 3 }]], [5, [{ type: 'ALTERNATIVE', id: 6 }]], [6, [{ type: 'ALTERNATIVE', id: 5 }]]]);
assert.deepEqual(firstOfFranchise([sh(1, 'A', 2010), sh(2, 'Totally Different Name', 2012), sh(3, 'B', 2000), sh(4, 'B extra', 2001), sh(5, 'C', 2003), sh(6, 'C again', 2004), sh(7, 'D', 2020)], rel).map((a) => a.id), [1, 3, 5, 7]);
assert.equal(firstOfFranchise([sh(1, 'A', 2010)], new Map()).length, 1, 'no data: keep everything');
assert.equal(isTaken(['interstella5555'], { title: 'Interstella 5555' }), true, 'spacing differences');
console.log('franchise ok');

import { comboName, ALIAS } from '../../src/lib/quiz.js';
const combos = new Set();
MOODS.forEach((a) => MOODS.forEach((b) => { if (a.id !== b.id) { const n = comboName(a.id, b.id); assert.ok(n, `${a.id}+${b.id}`); assert.equal(n, comboName(b.id, a.id)); combos.add(n); } }));
assert.equal(combos.size, 28, 'every pair of moods has its own combo name');
assert.equal(auraFor('cozy', 'melancholy').combo, 'Tea and a Good Cry');
assert.equal(auraFor('calm', null).combo, ALIAS.calm);
console.log('combos ok');

const initialD = ['Initial D First Stage', 'Initial D Second Stage', 'Initial D Third Stage', 'Initial D Fourth Stage', 'Initial D Extra Stage', 'Initial D Battle Stage', 'Initial D Final Stage', 'Initial D'].map((x, i) => t(x, 1998 + i));
assert.deepEqual(firstEntries(initialD).map((a) => a.title), ['Initial D First Stage']);
assert.deepEqual(firstEntries([t('Sword Art Online', 2012), t('Sword Art Online Alternative: Gun Gale Online', 2018), t('Cowboy Bebop', 1998)]).map((a) => a.title), ['Sword Art Online', 'Cowboy Bebop']);
for (const x of ['Interstella5555: The 5tory of The 5ecret 5tar 5ystem', 'Interstella 5555', 'Ga-Rei: Zero', 'Ga-Rei Zero', 'Orb: On the Movements of the Earth']) assert.equal(isBlocked({ title: x }), true, x);
console.log('stages ok');

// With a pool to compare against, different tastes give different moods (it used to land on the same two or three).
{
  const mk = (genres, year = 2018) => ({ genres, tags: [], synopsis: '', year });
  const kinds = { energetic: ['Sports', 'Action'], intense: ['Psychological', 'Thriller'], calm: ['Iyashikei', 'Slice of Life'], melancholy: ['Tragedy', 'Drama'], hopeful: ['Adventure', 'Fantasy'], romance: ['Romance', 'Comedy'] };
  const pool = Object.values(kinds).flatMap((g) => Array.from({ length: 6 }, () => mk(g)));
  const tops = new Set(Object.values(kinds).map((g) => scorePicks([mk(g), mk(g), mk(g)], pool).top));
  assert.ok(tops.size >= 5, `expected 5+ different moods, got ${[...tops]}`);
}

// Genre filter and "never show" list (MAL says Suspense where AniList says Thriller).
{
  const { applyGenres } = await import('../../src/lib/genres.js');
  const list = [{ id: 1, genres: ['Comedy', 'Romance'] }, { id: 2, genres: ['Horror', 'Suspense'] }, { id: 3, genres: ['Action'] }];
  assert.deepEqual(applyGenres(list, 'Romance').map((a) => a.id), [1]);
  assert.deepEqual(applyGenres(list, null, ['Thriller']).map((a) => a.id), [1, 3]);
  assert.deepEqual(applyGenres(list, 'Comedy', ['Romance']).map((a) => a.id), []);
  assert.equal(applyGenres(list, null, []).length, 3);
}

// Home page: one entry per series, first season only (these were all showing up together).
{
  const t = (title, year, type = 'TV') => ({ id: title, title, year, type });
  const list = [t('Natsume Yuujinchou Shi', 2012), t('Natsume Yuujinchou', 2008), t('Natsume Yuujinchou Roku', 2017), t('Natsume Yuujinchou Go', 2016), t('Mushishi Zoku Shou', 2014), t('Mushishi', 2005), t('Mushishi Zoku Shou 2nd Season', 2014), t('Mushishi Special: Hihamukage', 2014, 'Special'), t('Naruto', 2002)];
  const out = firstEntries(list, { keepBlocked: true }).map((a) => a.title);
  assert.deepEqual(out.sort(), ['Mushishi', 'Naruto', 'Natsume Yuujinchou']);
  assert.ok(!firstEntries(list).some((a) => a.title === 'Naruto')); // the quiz still blocks it
}

// Friend challenge links
{
  const { encodeResult, decodeResult, matchPct } = await import('../../src/lib/quiz.js');
  const mine = [{ id: 'calm', label: 'Still Water', pct: 99 }, { id: 'cozy', label: 'Blanket Weather', pct: 70 }, { id: 'dreamy', label: 'Starlit Haze', pct: 40 }];
  const code = encodeResult(mine);
  assert.equal(code, 'calm.99-cozy.70-dreamy.40');
  assert.deepEqual(decodeResult(code).map((m) => m.id), ['calm', 'cozy', 'dreamy']);
  for (const bad of [null, '', 'nope.50', 'calm.abc', 'calm.0', 'calm.150', 'calm.50-calm.40', 'a.1-b.1-c.1-d.1', 'calm.50-cozy']) assert.equal(decodeResult(bad), null, bad);
  assert.equal(matchPct(mine, decodeResult(code)), 99); // the same mix
  assert.ok(matchPct(mine, decodeResult('intense.90-energetic.50')) <= 20); // nothing in common
  const near = matchPct(mine, decodeResult('calm.60-cozy.80'));
  assert.ok(near > 80 && near < 99, `similar mixes land in between (${near})`);
}
