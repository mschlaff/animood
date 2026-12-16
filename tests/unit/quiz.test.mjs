import assert from 'node:assert/strict';
import { scorePicks } from '../../src/lib/quiz.js';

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
assert.deepEqual(kept, ['Gintama', 'Your Name', 'Kaguya-sama: Love is War', 'Re:Zero']);
console.log('firstEntries ok');
