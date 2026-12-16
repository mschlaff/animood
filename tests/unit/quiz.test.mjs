import assert from 'node:assert/strict';
import { scorePicks } from '../../src/lib/quiz.js';

const cozy = { genres: ['Slice of Life', 'Comedy'], tags: [], synopsis: '' };
const dark = { genres: ['Action', 'Suspense', 'Psychological'], tags: [], synopsis: '' };
assert.equal(scorePicks([cozy, cozy, cozy]).top === 'cozy' || scorePicks([cozy, cozy, cozy]).top === 'calm', true);
assert.equal(scorePicks([dark, dark, dark]).top, 'intense');
assert.equal(scorePicks([{ genres: [], tags: [], synopsis: '' }]).top, 'dreamy'); // nothing matches: gentle default
console.log('quiz ok');
