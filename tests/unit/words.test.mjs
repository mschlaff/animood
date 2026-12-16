import { matchMoodsFromText } from '../../src/lib/moods.js';
const cases = [
  ["I'm so exhausted after work, need to turn my brain off", 'calm'],
  ["burnt out and overwhelmed", 'calm'],
  ["can't sleep, it's 3am", 'dreamy|calm'],
  ["I'm not happy today", 'melancholy'],
  ["not okay honestly", 'melancholy'],
  ["just got dumped and want to cry", 'melancholy'],
  ["feeling lonely and grieving", 'melancholy'],
  ["hyped! give me epic fights", 'energetic|intense'],
  ["bored out of my mind", 'energetic'],
  ["so angry, need to blow off steam", 'intense'],
  ["want plot twists that mess with my head", 'intense'],
  ["rainy sunday, hot chocolate under a blanket", 'cozy'],
  ["sick day on the couch with my cat", 'cozy'],
  ["missing home, thinking about childhood summers", 'nostalgic'],
  ["takes me back to high school", 'nostalgic'],
  ["fresh start, new job, things are looking up", 'hopeful'],
  ["need something uplifting with a happy ending", 'hopeful'],
  ["head in the clouds, want to escape reality", 'dreamy'],
  ["I have a crush and feel all floaty", 'dreamy'],
  ["I made dinner", ''],          // "made" must not match "mad"
  ["the slow burn romance", 'dreamy'],
  ["I'm not tired at all", ''],   // negated
  ["zzzz qqqq", ''],
];
let fail = 0;
for (const [text, want] of cases) {
  const got = matchMoodsFromText(text).map((m) => m.id);
  const top = got[0] ?? '';
  const ok = want === '' ? got.length === 0 : want.split('|').includes(top);
  if (!ok) fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${JSON.stringify(text).padEnd(62)} -> ${got.join(', ') || '(none)'}`);
}
console.log(fail ? `\n${fail} failing` : '\nall passed');
