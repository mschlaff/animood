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
