// Colour themes. Sora is the original blue (the CSS defaults); the others keep the same lightness pattern and swap the hue.
// Each theme is saved in the profile ({ theme: id }), so it follows the account.
const SORA = {
  navy: '#1b2a4a', 'navy-deep': '#0e1830', blue: '#2e6da4', cloud: '#d7ecfb', cloud2: '#dcecf9', sky: '#eaf6ff', sky2: '#f1f9ff', line: '#bfe3f8',
  soft: '#5a7290', faint: '#7a93b0', 'accent-l': '#7eb8e0', 'accent-m': '#6fa8dc', 'accent-d': '#4f9bd9', 'soft-d': '#3e5876', 'blue-d': '#34508a',
  tint: '#a9d3f0', bg1: '#eaf6ff', bg2: '#dcedfb', bg3: '#c4e1f6',
};
const RGB = { 'navy-rgb': '#1b2a4a', 'accent-rgb': '#6fa8dc', 'accent2-rgb': '#4695c8', 'tint-rgb': '#aad6f2', 'sky-rgb': '#f0f9ff' };
const LIGHT_ROLES = new Set(['cloud', 'cloud2', 'sky', 'sky2', 'line', 'bg1', 'bg2', 'bg3', 'sky-rgb', 'tint-rgb']); // the pale backgrounds

// hue in degrees, sat = saturation multiplier, dark = how much darker the pale backgrounds get
export const THEMES = [
  { id: 'sora', label: 'Sora' },
  { id: 'yoru', label: 'Yoru', hue: 219, sat: 0.95, dark: 20 },
  { id: 'mikan', label: 'Mikan', hue: 24, sat: 1.15, dark: 0 },
  { id: 'sakura', label: 'Sakura', hue: 338, sat: 1, dark: 0 },
  { id: 'midori', label: 'Midori', hue: 140, sat: 0.75, dark: 0 },
  { id: 'ube', label: 'Ube', hue: 266, sat: 0.9, dark: 0 },
  { id: 'cafe', label: 'Cafe', hue: 30, sat: 0.5, dark: 0 },
];
export const DEFAULT_THEME = 'sora';

function toHsl(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, s, l];
}
function toRgb(h, s, l) {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] = [[c, x, 0], [x, c, 0], [0, c, x], [0, x, c], [x, 0, c], [c, 0, x]][Math.floor(h / 60) % 6];
  return [r + m, g + m, b + m].map((v) => Math.round(v * 255));
}

/** CSS variables for a theme id ({} for sora, which is the stylesheet default). */
export function themeVars(id) {
  const t = THEMES.find((x) => x.id === id);
  if (!t || !t.hue) return {};
  const out = {};
  [...Object.entries(SORA), ...Object.entries(RGB)].forEach(([name, hex]) => {
    const [, s, l] = toHsl(hex);
    const dl = LIGHT_ROLES.has(name) ? -t.dark / 100 : name === 'navy' || name === 'navy-deep' ? -t.dark / 400 : 0;
    const rgb = toRgb(t.hue, Math.min(1, s * t.sat), Math.max(0.05, l + dl));
    out[`--${name}`] = name.endsWith('-rgb') ? rgb.join(' ') : `#${rgb.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
  });
  return out;
}

/** The three colours shown on a theme's picker tile. */
export function themeDots(id) {
  const v = themeVars(id);
  return [v['--navy'] ?? SORA.navy, v['--accent-m'] ?? SORA['accent-m'], v['--cloud'] ?? SORA.cloud];
}

const KEYS = [...Object.keys(SORA), ...Object.keys(RGB)].map((n) => `--${n}`);
export function applyTheme(id) {
  const root = document.documentElement;
  KEYS.forEach((k) => root.style.removeProperty(k));
  Object.entries(themeVars(id)).forEach(([k, v]) => root.style.setProperty(k, v));
  root.dataset.theme = THEMES.some((t) => t.id === id) ? id : DEFAULT_THEME;
}
