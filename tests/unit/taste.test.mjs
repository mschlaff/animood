import { personalize, buildAffinity, isTuned, tasteSummary, affinityOf } from '../../src/lib/taste.js';
let fail = 0;
const t = (ok, msg) => { if (!ok) fail++; console.log((ok ? 'PASS ' : 'FAIL ') + msg); };
const A = (id, score, genres) => ({ id, title: 'A' + id, score, genres });
const fb = (id, v, mood, genres) => ({ id, v, mood, genres, title: 'x' });

const items = [
  A(1, 8.9, ['Action', 'Comedy']), A(2, 8.5, ['Drama', 'Slice of Life']), A(3, 8.4, ['Slice of Life', 'Iyashikei']),
  A(4, 8.8, ['Action', 'Suspense']), A(5, 8.0, ['Drama', 'Music']), A(6, 7.9, ['Iyashikei']),
];

// no ratings: order untouched
t(personalize(items, {}, ['cozy']).map((a) => a.id).join() === '1,2,3,4,5,6', 'no ratings -> original order');

// dislikes hide immediately even with 1 rating
let f = { 4: fb(4, -1, 'cozy', ['Action', 'Suspense']) };
t(!personalize(items, f, ['cozy']).some((a) => a.id === 4), '1 dislike -> that show is hidden');
t(personalize(items, f, ['cozy']).map((a) => a.id).join() === '1,2,3,5,6', '1 rating is not enough to re-rank (isTuned=' + isTuned(f) + ')');

// two likes of gentle stuff + a dislike of action -> gentle shows rise, action sinks
f = {
  20: fb(20, 1, 'cozy', ['Slice of Life', 'Iyashikei']),
  21: fb(21, 1, 'cozy', ['Iyashikei', 'Comedy']),
  22: fb(22, -1, 'cozy', ['Action', 'Suspense']),
};
const out = personalize(items, f, ['cozy']);
console.log('   tuned order:', out.map((a) => a.id + (a.reason ? ' [' + a.reason + ']' : '')).join(' | '));
t(out[0].id === 3 || out[0].id === 6, 'gentle Iyashikei shows lead after tuning (first = ' + out[0].id + ')');
t(out.findIndex((a) => a.id === 1) > out.findIndex((a) => a.id === 3), 'Action/Comedy (higher base score) ranks below Slice of Life/Iyashikei');
t(out.find((a) => a.id === 3).reason === 'Because you like Iyashikei', 'reason names the liked genre');
t(!out.find((a) => a.id === 5).reason, 'show with no liked genre gets no reason');

// mood specificity: Action loved while "energetic", disliked while "cozy"
f = {
  30: fb(30, 1, 'energetic', ['Action']), 31: fb(31, 1, 'energetic', ['Action']),
  32: fb(32, -1, 'cozy', ['Action']), 33: fb(33, -1, 'cozy', ['Action']),
};
const energetic = buildAffinity(f, ['energetic']).aff.action;
const cozy = buildAffinity(f, ['cozy']).aff.action;
t(energetic > 0 && cozy < 0, `Action: +${energetic.toFixed(2)} when energetic, ${cozy.toFixed(2)} when cozy`);

// shrinkage: one tap is a nudge, not a verdict
const one = buildAffinity({ 1: fb(1, 1, 'cozy', ['Drama']) }, ['cozy']).aff.drama;
const five = buildAffinity(Object.fromEntries([1, 2, 3, 4, 5].map((i) => [i, fb(i, 1, 'cozy', ['Drama'])])), ['cozy']).aff.drama;
t(one < 0.5 && five > one && five < 1, `affinity grows with evidence (1 tap ${one.toFixed(2)} -> 5 taps ${five.toFixed(2)})`);

// already-loved shows step aside but stay visible
f = { 2: fb(2, 1, 'cozy', ['Drama', 'Slice of Life']), 3: fb(3, 1, 'cozy', ['Slice of Life', 'Iyashikei']) };
const o2 = personalize(items, f, ['cozy']);
t(o2.some((a) => a.id === 2) && o2.findIndex((a) => a.id === 6) < o2.findIndex((a) => a.id === 2), 'already-loved #2 stays visible but a fresh liked-genre pick (#6) outranks it');

// string ids (AniList-only titles) work
t(personalize([A('al-9', 8, ['Drama'])], { 'al-9': fb('al-9', -1, null, ['Drama']) }, []).length === 0, "string ids ('al-9') are hidden correctly");

// summary
f = { 1: fb(1, 1, 'cozy', ['Iyashikei']), 2: fb(2, 1, 'cozy', ['Iyashikei']), 3: fb(3, -1, 'cozy', ['Horror']), 4: fb(4, -1, 'cozy', ['Horror']) };
const sum = tasteSummary(f, ['cozy']);
t(sum.likes.includes('Iyashikei') && sum.dislikes.includes('Horror'), 'summary: likes ' + sum.likes + ' / avoids ' + sum.dislikes);
console.log(fail ? `\n${fail} failing` : '\nall passed');
process.exit(fail ? 1 : 0);
