// "Discover your anime mood": score the shows someone picked against every mood, then draw a shareable card.
import { MOODS, MOOD_BY_ID, moodFit } from './moods.js';

export const MIN_PICKS = 3;

// Title + one-liner shown for each result.
export const RESULTS = {
  calm: ['The Still Pond', 'You like it slow and soft. Quiet scenes, gentle music, nothing rushing you.'],
  energetic: ['The Spark Plug', 'You want momentum: big moves, big laughs, and a team worth cheering for.'],
  nostalgic: ['The Memory Keeper', 'You chase the feeling of a summer that already ended. Old friends, old songs.'],
  melancholy: ['The Rainy Window', 'You like stories that let you feel it all. Bittersweet beats are your comfort food.'],
  hopeful: ['The Sunrise Chaser', 'You believe in the long road and the people who walk it with you.'],
  intense: ['The Edge of the Seat', 'You want stakes, twists and a heartbeat you can hear. Bring on the plot.'],
  cozy: ['The Blanket Fort', 'Tea, snacks, small wins. You watch to feel warm and well looked after.'],
  dreamy: ['The Daydreamer', 'You drift toward strange, pretty worlds that feel half remembered.'],
};

/** Total mood fit of the picked shows. Returns { top, second, scores } (second only if it is close). */
export function scorePicks(picks) {
  const scores = MOODS.map((m) => ({ id: m.id, score: picks.reduce((sum, a) => sum + moodFit(a, [m.id]).fit, 0) }));
  const ranked = [...scores].sort((a, b) => b.score - a.score); // stable: ties keep MOODS order
  const [first, next] = ranked;
  return {
    top: first.score > 0 ? first.id : 'dreamy', // nothing matched at all: the gentle default
    second: next && first.score > 0 && next.score >= first.score * 0.7 ? next.id : null,
    scores,
  };
}

const NAVY = '#1B2A4A';
const W = 1080;
const H = 1920; // Instagram story size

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

/** Draw the story-sized card on a canvas. Text only, so the canvas is never tainted and can be exported. */
export async function drawCard(canvas, { top, second, suggestions }) {
  try {
    await Promise.all([document.fonts.load('800 100px "Baloo 2"'), document.fonts.load('600 40px "Quicksand"')]);
  } catch {
    /* system fonts are fine */
  }
  const mood = MOOD_BY_ID[top];
  const [title, blurb] = RESULTS[top];
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const display = '"Baloo 2", "Quicksand", system-ui, sans-serif';
  const body = '"Quicksand", system-ui, sans-serif';

  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, mood.color);
  bg.addColorStop(0.55, '#D7ECFB');
  bg.addColorStop(1, '#EAF6FF');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = 'rgba(255,255,255,0.7)'; // clouds
  [[160, 230, 150], [300, 260, 110], [880, 170, 130], [760, 215, 100], [930, 1700, 150], [790, 1740, 110], [140, 1650, 120]].forEach(([x, y, r]) => {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.fillStyle = '#ffffff'; // sparkles
  [[540, 150, 18], [90, 520, 12], [990, 560, 14], [120, 1500, 14], [980, 1380, 12]].forEach(([x, y, r]) => {
    ctx.beginPath();
    ctx.moveTo(x, y - r * 2);
    ctx.quadraticCurveTo(x, y, x + r * 2, y);
    ctx.quadraticCurveTo(x, y, x, y + r * 2);
    ctx.quadraticCurveTo(x, y, x - r * 2, y);
    ctx.quadraticCurveTo(x, y, x, y - r * 2);
    ctx.fill();
  });

  ctx.textAlign = 'center';
  ctx.fillStyle = NAVY;
  ctx.font = `700 54px ${body}`;
  ctx.fillText('my anime mood is', W / 2, 470);

  let size = 250; // long names like Melancholy must fit the card
  do ctx.font = `800 ${size -= 10}px ${display}`;
  while (ctx.measureText(mood.label).width > 900 && size > 80);
  ctx.fillText(mood.label, W / 2, 700);
  ctx.font = `700 64px ${display}`;
  ctx.fillText(title, W / 2, 800);
  if (second) {
    ctx.font = `600 44px ${body}`;
    ctx.fillText(`with a hint of ${MOOD_BY_ID[second].label.toLowerCase()}`, W / 2, 870);
  }

  ctx.font = `600 46px ${body}`;
  wrap(ctx, blurb, 820).forEach((l, i) => ctx.fillText(l, W / 2, 990 + i * 66));

  if (suggestions.length) {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.roundRect(110, 1210, 860, 120 + suggestions.length * 84, 60);
    ctx.fill();
    ctx.fillStyle = NAVY;
    ctx.font = `800 48px ${display}`;
    ctx.fillText('watch next', W / 2, 1290);
    ctx.font = `700 44px ${body}`;
    suggestions.forEach((s, i) => ctx.fillText(fit(ctx, s, 780), W / 2, 1370 + i * 84));
  }

  ctx.font = `800 56px ${display}`;
  ctx.fillText('animood', W / 2, 1780);
  ctx.font = `600 36px ${body}`;
  ctx.fillText('find yours: mschlaff.github.io/animood/#/quiz', W / 2, 1840);
}

export function canvasBlob(canvas) {
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}
