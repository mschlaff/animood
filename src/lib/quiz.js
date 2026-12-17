// "Discover your anime mood": score the shows someone picked against every mood, blend the top two into a one-of-a-kind
// "aura" (64 combinations), and draw a shareable story card.
import { MOODS, MOOD_BY_ID, moodFit } from './moods.js';
import { sameSeries, seriesKey } from './taste.js';

export const MIN_PICKS = 3;

// The top mood gives the noun, the runner-up gives the adjective: "Midnight Pond Spirit", "Marshmallow Storm Heart"...
const NOUN = {
  calm: 'Pond Spirit', energetic: 'Spark Sprite', nostalgic: 'Lantern Keeper', melancholy: 'Rain Poet',
  hopeful: 'Sunrise Chaser', intense: 'Storm Heart', cozy: 'Blanket Cloud', dreamy: 'Star Drifter',
};
const ADJ = {
  calm: 'Hushed', energetic: 'Sparkling', nostalgic: 'Sepia', melancholy: 'Bittersweet',
  hopeful: 'Sunlit', intense: 'Midnight', cozy: 'Marshmallow', dreamy: 'Stardust',
};
// What each mood is called on the result (instead of plain "Calm" or "Energetic").
export const ALIAS = {
  calm: 'Still Water', energetic: 'Spark', nostalgic: 'Afterglow', melancholy: 'Rainy Hours',
  hopeful: 'First Light', intense: 'Heartbeat', cozy: 'Blanket Weather', dreamy: 'Starlit Haze',
};
// One evocative name for every pair of moods (order doesn't matter).
const COMBO = {
  'calm+energetic': 'Gentle Thunder', 'calm+hopeful': 'Sunrise Over Still Water', 'calm+intense': 'The Eye of the Storm',
  'calm+melancholy': 'Fog and Quiet Piano', 'calm+nostalgic': 'Lantern-Lit Evenings', 'calm+cozy': 'Slow Sunday Energy', 'calm+dreamy': 'Moonlit Lake Daydream',
  'cozy+dreamy': 'Pillow Fort in the Clouds', 'cozy+energetic': 'Snack-Fueled Hype', 'cozy+hopeful': 'Warm Light in the Window',
  'cozy+intense': 'Thriller Under a Blanket', 'cozy+melancholy': 'Tea and a Good Cry', 'cozy+nostalgic': 'Childhood Winter Evenings',
  'dreamy+energetic': 'Glitter Chaos', 'dreamy+hopeful': 'Wishing on Daylight Stars', 'dreamy+intense': 'Beautiful Nightmare',
  'dreamy+melancholy': 'Moonlight and Static', 'dreamy+nostalgic': 'Half-Remembered Summer',
  'energetic+hopeful': 'Main Character Sunrise', 'energetic+intense': 'Adrenaline Heart', 'energetic+melancholy': 'Dancing Through the Rain',
  'energetic+nostalgic': 'Last Summer Festival', 'hopeful+intense': 'Fighting Toward Daybreak', 'hopeful+melancholy': 'Bittersweet Silver Lining',
  'hopeful+nostalgic': 'Postcards From Who You Were', 'intense+melancholy': 'Beautiful Tragedy', 'intense+nostalgic': 'Scars and Old Songs',
  'melancholy+nostalgic': 'Rain on an Old Photograph',
};
export const comboName = (a, b) => COMBO[[a, b].sort().join('+')];

const CORE = {
  calm: 'You like it slow and soft. Quiet scenes, gentle music, nothing rushing you.',
  energetic: 'You want momentum: big moves, big laughs, and a team worth cheering for.',
  nostalgic: 'You chase the feeling of a summer that already ended. Old friends, old songs.',
  melancholy: 'You like stories that let you feel it all. Bittersweet beats are your comfort food.',
  hopeful: 'You believe in the long road and the people who walk it with you.',
  intense: 'You want stakes, twists and a heartbeat you can hear. Bring on the plot.',
  cozy: 'Tea, snacks, small wins. You watch to feel warm and well looked after.',
  dreamy: 'You drift toward strange, pretty worlds that feel half remembered.',
};
const TWIST = {
  calm: 'quiet moments', energetic: 'big noisy hype', nostalgic: 'songs from a summer long ago', melancholy: 'a really good cry',
  hopeful: 'happy endings', intense: 'a heart-pounding plot twist', cozy: 'snacks and soft blankets', dreamy: 'pretty impossible worlds',
};
const WEATHER = {
  calm: 'Soft fog over a quiet lake', energetic: 'A sunshower with a rainbow', nostalgic: 'Golden hour in late August', melancholy: 'Gentle rain on the window',
  hopeful: 'First light on a brand new day', intense: 'Thunder rolling in', cozy: 'Snowfall outside, tea inside', dreamy: 'Pink clouds after sunset',
};
const SNACK = {
  calm: 'Matcha latte', energetic: 'Strawberry soda', nostalgic: 'Ramune', melancholy: 'Warm hojicha',
  hopeful: 'Fresh melon pan', intense: 'Spicy ramen', cozy: 'Mochi and cocoa', dreamy: 'Cotton candy',
};
const FRIEND = { calm: 'cozy', energetic: 'hopeful', nostalgic: 'melancholy', melancholy: 'dreamy', hopeful: 'energetic', intense: 'melancholy', cozy: 'calm', dreamy: 'nostalgic' };

/** Everything the result screen and the card say about a mood pair. `second` may be null (nothing else matched). */
export function auraFor(top, second) {
  const adj = ADJ[second] ?? 'Little';
  return {
    adj,
    noun: NOUN[top],
    name: `${adj} ${NOUN[top]}`,
    combo: second ? comboName(top, second) : ALIAS[top],
    blurb: second ? `${CORE[top]} Plus a secret soft spot for ${TWIST[second]}.` : CORE[top],
    weather: WEATHER[top],
    snack: SNACK[top],
    friend: `${ADJ[top]} ${NOUN[FRIEND[top]]}`,
  };
}

// Challenge links: a result travels in the link as "calm.82-cozy.60-dreamy.41" (mood, percent), so a friend can compare against it.
export const encodeResult = (meters) => meters.map((m) => `${m.id}.${m.pct}`).join('-');

/** The meters, rebuilt from a link, or null when the link isn't a real result. */
export function decodeResult(code) {
  const parts = String(code ?? '').split('-');
  if (!code || parts.length > 3) return null;
  const meters = parts.map((p) => {
    const [id, pct] = p.split('.');
    return ALIAS[id] && /^\d{1,2}$/.test(pct ?? '') && +pct > 0 ? { id, label: ALIAS[id], pct: +pct } : null;
  });
  return meters.every(Boolean) && new Set(meters.map((m) => m.id)).size === meters.length ? meters : null;
}

/** How alike two mood mixes are, 15 to 99 (the mixes are compared as directions, so two people who both lean cozy match even if one leans harder). */
export function matchPct(a, b) {
  const vec = (meters) => Object.fromEntries(meters.map((m) => [m.id, m.pct]));
  const [x, y] = [vec(a), vec(b)];
  const dot = Object.keys(x).reduce((s, k) => s + x[k] * (y[k] ?? 0), 0);
  const len = (v) => Math.sqrt(Object.values(v).reduce((s, n) => s + n * n, 0));
  return Math.min(99, Math.round(15 + 85 * (dot / (len(x) * len(y)))));
}

export const matchLine = (pct) =>
  pct >= 85 ? 'Basically the same little cloud.' : pct >= 65 ? 'Same sky, slightly different weather.' : pct >= 40 ? 'Different clouds, same horizon.' : pct >= 25 ? 'Opposites attract. Swap watchlists.' : 'Totally different skies. Make them watch your favorite.';

const stats = new WeakMap(); // pool -> per-mood { mean, sd } of mood fit, so a mood that scores high on everything does not win every time
function poolStats(pool) {
  if (!stats.has(pool)) {
    stats.set(pool, MOODS.map((m) => {
      const f = pool.map((a) => moodFit(a, [m.id]).fit);
      const mean = f.reduce((x, y) => x + y, 0) / Math.max(f.length, 1);
      const sd = Math.sqrt(f.reduce((x, y) => x + (y - mean) ** 2, 0) / Math.max(f.length, 1));
      return { mean, sd: sd || 1 };
    }));
  }
  return stats.get(pool);
}

/** How far the picked shows lean toward each mood compared with the average show. Returns { top, second, meters } (meters: the three strongest moods as 0 to 99). */
export function scorePicks(picks, pool = []) {
  const st = pool.length >= 10 ? poolStats(pool) : MOODS.map(() => ({ mean: 0, sd: 1 }));
  const scores = MOODS.map((m, i) => ({ id: m.id, score: picks.reduce((sum, a) => sum + (moodFit(a, [m.id]).fit - st[i].mean) / st[i].sd, 0) }));
  const ranked = [...scores].sort((a, b) => b.score - a.score); // stable: ties keep MOODS order
  const [first, next] = ranked;
  const top = first.score > 0 ? first.id : 'dreamy'; // nothing stood out at all: the gentle default
  const max = Math.max(first.score, 1);
  return {
    top,
    second: first.score > 0 && next.score > 0 ? next.id : null,
    meters: ranked.slice(0, 3).map((r) => ({ id: r.id, label: ALIAS[r.id], pct: first.score > 0 ? Math.max(8, Math.round((99 * Math.max(r.score, 0)) / max)) : 8 })),
  };
}

const NAVY = '#1B2A4A';
const W = 1080;
const H = 1920; // Instagram story size; Instagram covers about 250px at the top and bottom, so the good stuff sits between

function fit(ctx, text, maxWidth) {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(`${t}...`).width > maxWidth) t = t.slice(0, -1);
  return `${t.trimEnd()}...`;
}

function wrap(ctx, text, maxWidth) {
  const lines = [];
  let line = '';
  text.split(' ').forEach((w) => {
    if (line && ctx.measureText(`${line} ${w}`).width > maxWidth) {
      lines.push(line);
      line = w;
    } else line = line ? `${line} ${w}` : w;
  });
  return line ? [...lines, line] : lines;
}

const sparkle = (ctx, x, y, r) => {
  ctx.beginPath();
  ctx.moveTo(x, y - r * 2);
  ctx.quadraticCurveTo(x, y, x + r * 2, y);
  ctx.quadraticCurveTo(x, y, x, y + r * 2);
  ctx.quadraticCurveTo(x, y, x - r * 2, y);
  ctx.quadraticCurveTo(x, y, x, y - r * 2);
  ctx.fill();
};
const heart = (ctx, x, y, s) => {
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.9);
  ctx.bezierCurveTo(x - s * 1.6, y - s * 0.1, x - s * 0.7, y - s * 1.2, x, y - s * 0.4);
  ctx.bezierCurveTo(x + s * 0.7, y - s * 1.2, x + s * 1.6, y - s * 0.1, x, y + s * 0.9);
  ctx.fill();
};
const pill = (ctx, x, y, w, h, fill, stroke) => {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, h / 2 > 60 ? 60 : h / 2);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.lineWidth = 5;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
};
/** Big sticker lettering: thick white outline under navy text. */
function sticker(ctx, text, x, y) {
  ctx.lineJoin = 'round';
  ctx.lineWidth = 26;
  ctx.strokeStyle = '#fff';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = NAVY;
  ctx.fillText(text, x, y);
}

/** Draw the story-sized card on a canvas. Covers are optional and only drawn when their host allows CORS. */
export async function drawCard(canvas, { top, second, meters, suggestions: candidates }) {
  try {
    await Promise.all([document.fonts.load('800 100px "Baloo 2"'), document.fonts.load('600 40px "Quicksand"')]);
  } catch {
    /* system fonts are fine */
  }
  const aura = auraFor(top, second);
  const c1 = MOOD_BY_ID[top].color;
  const c2 = second ? MOOD_BY_ID[second].color : '#E6DCFF';
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const display = '"Baloo 2", "Quicksand", system-ui, sans-serif';
  const body = '"Quicksand", system-ui, sans-serif';
  // Try more shows than the card holds, and put the ones whose cover loaded first, so the card shows covers whenever any can load.
  const loaded = await Promise.all(candidates.map(async (x) => ({ x, img: await loadImage(x.image) })));
  const chosen = [...loaded.filter((l) => l.img), ...loaded.filter((l) => !l.img)].slice(0, 3);
  const suggestions = chosen.map((l) => l.x);
  const covers = chosen.map((l) => l.img);

  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, c1);
  bg.addColorStop(0.5, c2);
  bg.addColorStop(1, '#FFE9F2');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  [[140, 430, 330, '#ffffff', 0.35], [980, 1000, 380, '#ff9fc2', 0.22], [90, 1500, 340, '#b7a2ff', 0.2], [960, 260, 260, '#ffd966', 0.2]].forEach(([x, y, r, col, a]) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, col);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.globalAlpha = a * 2;
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  });
  ctx.globalAlpha = 1;
  ctx.fillStyle = 'rgba(255,255,255,0.28)'; // polka dots
  for (let y = 40; y < H; y += 90) for (let x = (y / 90) % 2 ? 40 : 85; x < W; x += 90) ctx.beginPath(), ctx.arc(x, y, 7, 0, 6.3), ctx.fill();
  ctx.fillStyle = '#fff'; // scalloped cloud edge
  for (let x = -20; x < W + 60; x += 110) ctx.beginPath(), ctx.arc(x, 20, 80, 0, 6.3), ctx.fill();
  for (let x = 30; x < W + 60; x += 150) ctx.beginPath(), ctx.arc(x, 1910, 90, 0, 6.3), ctx.fill();
  ctx.fillStyle = '#fff';
  [[110, 380, 16], [970, 470, 12], [80, 1010, 12], [1000, 1250, 16], [540, 220, 10], [60, 1700, 14], [1010, 1690, 12]].forEach(([x, y, r]) => sparkle(ctx, x, y, r));
  ctx.fillStyle = '#ff9fc2';
  [[170, 540, 20], [930, 340, 16], [980, 1160, 14], [100, 1230, 16]].forEach(([x, y, s]) => heart(ctx, x, y, s));
  ctx.fillStyle = '#ffd966';
  [[920, 650, 12], [150, 780, 10], [940, 1500, 12]].forEach(([x, y, r]) => sparkle(ctx, x, y, r));

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  pill(ctx, 340, 245, 400, 76, '#fff', NAVY);
  ctx.fillStyle = NAVY;
  ctx.font = `800 40px ${display}`;
  ctx.fillText('animood  quiz', W / 2, 297);

  ctx.font = `700 50px ${body}`;
  ctx.fillText('my anime mood is', W / 2, 410);
  [aura.adj, aura.noun].forEach((word, i) => {
    let size = 180;
    do ctx.font = `800 ${size -= 8}px ${display}`;
    while (ctx.measureText(word).width > 880 && size > 70);
    sticker(ctx, word, W / 2, 545 + i * 140);
  });

  ctx.font = `800 38px ${display}`;
  const cw = ctx.measureText(aura.combo).width + 90;
  pill(ctx, (W - cw) / 2, 720, cw, 74, NAVY);
  ctx.fillStyle = '#fff';
  ctx.fillText(aura.combo, W / 2, 770);

  meters.forEach((m, i) => {
    const y = 850 + i * 76;
    ctx.textAlign = 'left';
    ctx.fillStyle = NAVY;
    ctx.font = `800 31px ${display}`;
    ctx.fillText(m.label, 90, y + 40);
    pill(ctx, 430, y + 6, 430, 42, '#fff', NAVY);
    pill(ctx, 430, y + 6, Math.max(60, (430 * m.pct) / 100), 42, MOOD_BY_ID[m.id].color, NAVY);
    ctx.fillStyle = NAVY;
    ctx.textAlign = 'right';
    ctx.fillText(`${m.pct}%`, 975, y + 40);
  });

  ctx.textAlign = 'center';
  [['anime weather', aura.weather, 90], ['comfort snack', aura.snack, 550]].forEach(([label, text, x], i) => {
    ctx.save();
    ctx.translate(x + 220, 1165);
    ctx.rotate(i ? 0.02 : -0.02);
    ctx.beginPath();
    ctx.roundRect(-220, -90, 440, 180, 44);
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = NAVY;
    ctx.stroke();
    ctx.fillStyle = i ? '#ff7fae' : '#7f6be6';
    ctx.font = `800 28px ${display}`;
    ctx.fillText(label.toUpperCase(), 0, -40);
    ctx.fillStyle = NAVY;
    ctx.font = `700 36px ${body}`;
    wrap(ctx, text, 380).slice(0, 2).forEach((l, j) => ctx.fillText(l, 0, 12 + j * 46));
    ctx.restore();
  });

  if (suggestions.length) {
    ctx.fillStyle = NAVY;
    ctx.font = `800 52px ${display}`;
    ctx.fillText('watch next', W / 2, 1318);
    const PW = 240;
    const PH = 360;
    const GAP = 50;
    const x0 = (W - (suggestions.length * PW + (suggestions.length - 1) * GAP)) / 2;
    suggestions.forEach((s, i) => {
      ctx.save();
      ctx.translate(x0 + i * (PW + GAP) + PW / 2, 1345 + PH / 2);
      ctx.rotate([-0.06, 0.02, 0.06][i] ?? 0);
      ctx.shadowColor = 'rgba(27,42,74,0.25)';
      ctx.shadowBlur = 24;
      ctx.shadowOffsetY = 10;
      ctx.beginPath();
      ctx.roundRect(-PW / 2, -PH / 2, PW, PH, 22);
      ctx.fillStyle = '#fff';
      ctx.fill();
      ctx.shadowColor = 'transparent';
      const ix = -PW / 2 + 16;
      const iy = -PH / 2 + 16;
      const iw = PW - 32;
      const ih = 258;
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(ix, iy, iw, ih, 14);
      ctx.clip();
      if (covers[i]) {
        const k = Math.max(iw / covers[i].width, ih / covers[i].height); // cover-fit
        ctx.drawImage(covers[i], ix + (iw - covers[i].width * k) / 2, iy + (ih - covers[i].height * k) / 2, covers[i].width * k, covers[i].height * k);
      } else {
        ctx.fillStyle = c1;
        ctx.fillRect(ix, iy, iw, ih);
        ctx.fillStyle = NAVY;
        ctx.font = `800 110px ${display}`;
        ctx.fillText((s.title || '?').charAt(0).toUpperCase(), 0, iy + ih / 2 + 38);
      }
      ctx.restore();
      ctx.fillStyle = NAVY;
      ctx.font = `700 27px ${body}`;
      const lines = wrap(ctx, s.title, iw);
      if (lines.length > 2) lines.splice(1, lines.length, lines.slice(1).join(' ')); // fit() ellipsizes the second line
      lines.forEach((l, j) => ctx.fillText(fit(ctx, l, iw), 0, iy + ih + 42 + j * 32));
      ctx.restore();
    });
  }

  ctx.fillStyle = NAVY;
  ctx.font = `700 34px ${body}`;
  ctx.fillText(`best friends with: ${aura.friend}`, W / 2, 1772);
  ctx.font = `800 46px ${display}`;
  ctx.fillText('find your anime mood', W / 2, 1830);
  ctx.font = `700 32px ${body}`;
  ctx.fillText('mschlaff.github.io/animood/#/quiz', W / 2, 1870);
}

// A tainted canvas can't be saved, so covers only draw when they load with CORS. Most anime image hosts don't allow that,
// so the second try goes through a public image proxy that does (it only ever sees the cover's address).
const loadOne = (url) =>
  new Promise((resolve) => {
    const img = new Image();
    const timer = setTimeout(() => resolve(null), 9000); // a hung host must not hold the card back
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    img.onload = () => (clearTimeout(timer), resolve(img));
    img.onerror = () => (clearTimeout(timer), resolve(null));
    img.src = url;
  });
const proxied = (host, src) => `https://${host}/?url=${encodeURIComponent(src)}&w=360&h=540&fit=cover&output=jpg`;
async function loadImage(src) {
  if (!src) return null;
  // direct, then the proxy on two different hostnames (if one is blocked by a network or extension, the other often isn't)
  for (const url of [src, proxied('images.weserv.nl', src), proxied('wsrv.nl', src)]) {
    const img = await loadOne(url);
    if (img) return img;
  }
  return null;
}

export function canvasBlob(canvas) {
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}

// Titles that are clearly a later season, part or side story. The quiz only offers the first entry of a series.
const SEQUEL = /\b(?:season|cour|part|series)\s*\d+\b|\b\d+(?:st|nd|rd|th)\s+(?:season|cour)\b|\b(?:final|last|new|second|third)\s+(?:season|chapter)\b|\s(?:ii|iii|iv|vi|vii|viii|ix)$|\s[2-9]$|\b(?:second|third|fourth|fifth|final|extra|battle|legend|[2-9](?:nd|rd|th)?)\s+stage\b|\b(?:ova|oad|special|specials|recap)\b/i;

// Never offered, in the quiz or as a suggestion.
const BLOCKED = /dragon\s?ball|naruto|boruto|one\s?piece|bleach|gintama|interstella\s?5555|ga-?rei|orb:?\s+on the movements|chi\.\s*chikyuu no undou|\u9280\u9B42|\u55B0\u970A|\u5730\u7403\u306E\u904B\u52D5\u306B\u3064\u3044\u3066|\u30A4\u30F3\u30BF\u30FC\u30B9\u30C6\u30E9|\u30C9\u30E9\u30B4\u30F3\u30DC\u30FC\u30EB|\u30CA\u30EB\u30C8|\u30EF\u30F3\u30D4\u30FC\u30B9|\u30D6\u30EA\u30FC\u30C1/i;
export const isBlocked = (a) => BLOCKED.test(`${a.title ?? ''} ${a.japaneseTitle ?? ''}`);

// Series keys match when they are the same name, one starts with the other, or they differ only by spaces ("Interstella 5555" / "Interstella5555").
const firstWords = (k) => k.split(' ').slice(0, 2).join(' ');
const sameKey = (a, b) =>
  sameSeries(a, b) ||
  a.replace(/\s+/g, '') === b.replace(/\s+/g, '') ||
  // "Initial D" / "Initial D Battle Stage": two or more words in common at the start means the same franchise
  (a.includes(' ') && b.includes(' ') && firstWords(a).length >= 7 && firstWords(a) === firstWords(b));

/** True when `a` is the same series as something already in `taken` (a list of series keys). */
export const isTaken = (taken, a) => {
  const k = seriesKey(a.title);
  return taken.some((t) => sameKey(t, k));
};

const LINKED = new Set(['PREQUEL', 'SEQUEL', 'PARENT', 'SIDE_STORY', 'ALTERNATIVE', 'SUMMARY', 'FULL_STORY']);

/**
 * Use the real prequel / sequel links (relations: Map(malId -> [{type, id}])): drop anything that has a prequel or parent,
 * and keep only the earliest of any shows linked to each other. Shows without data (no id match) are left as they are.
 */
export function firstOfFranchise(items, relations) {
  if (!relations?.size) return items;
  const byId = new Map(items.map((a) => [a.id, a]));
  const edges = (a) => relations.get(a.id) ?? [];
  const dropped = new Set();
  items.forEach((a) => {
    if (edges(a).some((e) => e.type === 'PREQUEL' || e.type === 'PARENT')) dropped.add(a);
    edges(a).forEach((e) => {
      const other = byId.get(e.id);
      if (!other || !LINKED.has(e.type) || dropped.has(other) || dropped.has(a)) return;
      const aEarlier = (a.year ?? 9999) <= (other.year ?? 9999);
      dropped.add(aEarlier ? other : a); // keep the earlier of two linked shows
    });
  });
  return items.filter((a) => !dropped.has(a));
}

/** Pick the first season / first movie of every series, one entry per series, keeping the order given. */
export function firstEntries(items, { keepBlocked = false } = {}) {
  const best = [];
  items.forEach((a) => {
    const k = seriesKey(a.title);
    if (!k || (!keepBlocked && isBlocked(a)) || SEQUEL.test(a.title) || (a.type && !['TV', 'Movie', 'ONA'].includes(a.type))) return;
    const slot = best.find((b) => sameKey(b.k, k));
    if (!slot) return best.push({ k, a });
    const earlier = (a.year ?? 9999) < (slot.a.year ?? 9999) || ((a.year ?? 9999) === (slot.a.year ?? 9999) && a.type === 'TV' && slot.a.type !== 'TV');
    if (earlier) Object.assign(slot, { k, a });
  });
  const kept = new Set(best.map((b) => b.a));
  return items.filter((a) => kept.has(a));
}
