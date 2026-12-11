import { themes, themeIds, defaultTheme, applyTheme } from './theme-manifest.js';

export { themes as THEME_LIST, themeIds as THEME_IDS, defaultTheme as DEFAULT_THEME, applyTheme };

/** Per-theme physical tile geometry overrides (non-colour sculptural traits). */
const GEOMETRY_OVERRIDES = {
  newGame: { gap: 0.03, height: 0.08, border: 0.08 },
};
const DEFAULT_GEOMETRY = { gap: 0.05, height: 0.16, border: 0.1 };

const linearToSrgb = (c) => {
  const x = Math.max(0, Math.min(1, c));
  return x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055;
};

/** Convert a CSS `oklch(L% C H)` or `#rrggbb` token from theme-manifest.js to `#rrggbb`. */
export function tokenToHex(raw) {
  const s = String(raw ?? '').trim();
  if (/^#[0-9a-f]{6}$/i.test(s)) return s.toLowerCase();
  const m = /^oklch\(\s*([\d.]+)(%?)\s+([\d.]+)\s+([\d.]+)\s*\)$/i.exec(s);
  if (!m) return s;
  const L = m[2] === '%' ? parseFloat(m[1]) / 100 : parseFloat(m[1]);
  const C = parseFloat(m[3]);
  const hRad = (parseFloat(m[4]) * Math.PI) / 180;
  const a = C * Math.cos(hRad);
  const b = C * Math.sin(hRad);

  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;

  const l = l_ * l_ * l_;
  const m3 = m_ * m_ * m_;
  const s3 = s_ * s_ * s_;

  const r = linearToSrgb(+4.0767416621 * l - 3.3077115913 * m3 + 0.2309699292 * s3);
  const g = linearToSrgb(-1.2684380046 * l + 2.6097574011 * m3 - 0.3413193965 * s3);
  const bl = linearToSrgb(-0.0041960863 * l - 0.7034186147 * m3 + 1.707614701 * s3);

  return (
    '#' +
    [r, g, bl]
      .map((v) =>
        Math.round(v * 255)
          .toString(16)
          .padStart(2, '0')
      )
      .join('')
  );
}

function buildSceneTheme(entry) {
  const tok = entry.tokens;
  const geom = GEOMETRY_OVERRIDES[entry.id] ?? DEFAULT_GEOMETRY;
  return {
    id: entry.id,
    label: entry.label,
    colorScheme: entry.colorScheme,
    swatches: entry.swatches,
    background: tokenToHex(tok['--color-canvas']),
    table: tokenToHex(tok['--color-scene-table']),
    rail: tokenToHex(tok['--color-scene-rail']),
    empty: tokenToHex(tok['--color-scene-empty']),
    cut: tokenToHex(tok['--color-scene-cut']),
    sky: tokenToHex(tok['--color-scene-sky']),
    ground: tokenToHex(tok['--color-scene-ground']),
    sun: tokenToHex(tok['--color-scene-sun']),
    players: [
      tokenToHex(tok['--color-player-0']),
      tokenToHex(tok['--color-player-1']),
      tokenToHex(tok['--color-player-2']),
    ],
    ...geom,
  };
}

/** Map of theme id -> resolved Three.js scene + HUD palette, derived from ThemeCAD manifest. */
export const THEMES = Object.fromEntries(themes.map((entry) => [entry.id, buildSceneTheme(entry)]));

export function getSceneTheme(id) {
  return THEMES[id] ?? THEMES[defaultTheme];
}
