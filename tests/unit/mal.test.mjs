globalThis.sessionStorage = { getItem() { return null; }, setItem() {} };
globalThis.localStorage = globalThis.sessionStorage;
const { normalizeStatus: n, chooseSeedCandidates, summarize, seenIds, compactEntries } = await import('../../src/lib/mal.js');
let bad = 0;
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) { bad++; console.log('FAIL', m, JSON.stringify(a), '!=', JSON.stringify(b)); } };
for (const [i, e] of [[2, 'completed'], ['Plan to Watch', 'plan'], ['On-Hold', 'onhold'], ['Dropped', 'dropped'], [1, 'watching'], ['Currently Watching', 'watching'], ['x', null]]) eq(n(i), e, 'status ' + i);
const entries = {
  1: { s: 'completed', sc: 10 }, 2: { s: 'completed', sc: 8 }, 3: { s: 'completed', sc: 7 }, 4: { s: 'completed', sc: 3 },
  5: { s: 'dropped', sc: 0 }, 6: { s: 'plan', sc: 0 }, 7: { s: 'watching', sc: 0, p: 4 },
};
const seeds = chooseSeedCandidates(entries);
eq(seeds.filter((s) => s.v === 1).map((s) => s.id), [1, 2], 'likes are scores 8+, best first');
eq(seeds.filter((s) => s.v === -1).map((s) => s.id).sort(), [4, 5], 'dislikes: low scores and unscored drops');
eq(summarize(compactEntries(entries)), { seen: 6, plan: 1, total: 7 }, 'summary counts');
eq([...seenIds(compactEntries(entries))].sort(), ['1', '2', '3', '4', '5', '7'], 'seen ids exclude plan to watch');
eq(compactEntries(entries)[7], ['watching', 0, 4], 'episodes watched kept');
console.log(bad ? 'FAILED' : 'all passed');
