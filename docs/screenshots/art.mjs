// Generated placeholder art for the user guide's screenshots: covers, manga pages, extension icons and a video
// frame, as flat SVG (small PNGs, nothing copyrighted). Every image is drawn from a title or a number, so a re-run
// gives the same pixels.

const PALETTES = [
  ["#1f3a5f", "#f2a65a", "#f6e7cb"],
  ["#2d4739", "#e3b04b", "#f1ece1"],
  ["#4a2c4f", "#ef8a62", "#fbe3d4"],
  ["#22333b", "#5fa8d3", "#e8f1f2"],
  ["#5c3d2e", "#e0c097", "#fbf3e4"],
  ["#283149", "#da0463", "#f3e9f1"],
  ["#1b4332", "#95d5b2", "#e9f5ee"],
  ["#3d348b", "#f7b801", "#f4efe1"],
  ["#432818", "#bb9457", "#ffe6a7"],
  ["#0b3954", "#ff5a5f", "#f2f2f2"],
];

const esc = (s) =>
  String(s).replace(
    /[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c],
  );

function hash(s) {
  let h = 2166136261;
  for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

/** Splits a title into lines of about `max` characters. */
function wrap(text, max) {
  const lines = [];
  let line = "";
  for (const word of String(text).split(/\s+/)) {
    if (line && (line + " " + word).length > max) {
      lines.push(line);
      line = word;
    } else line = line ? `${line} ${word}` : word;
  }
  if (line) lines.push(line);
  return lines;
}

/** A 300x450 cover: a flat landscape (sky, sun or moon, hills) with the title on it. */
export function coverSvg(title, seed = title) {
  const h = hash(seed);
  const [dark, accent, light] = PALETTES[h % PALETTES.length];
  const sunX = 60 + (h % 180);
  const sunY = 90 + ((h >> 8) % 80);
  const hill1 = 250 + ((h >> 4) % 60);
  const hill2 = 290 + ((h >> 12) % 50);
  const lines = wrap(title, 14).slice(0, 3);
  const text = lines
    .map(
      (l, i) =>
        `<text x="150" y="${360 + i * 30 - (lines.length - 1) * 15}" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="26" font-weight="700" fill="${light}">${esc(l)}</text>`,
    )
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="450" viewBox="0 0 300 450">
<rect width="300" height="450" fill="${dark}"/>
<circle cx="${sunX}" cy="${sunY}" r="46" fill="${accent}"/>
<path d="M0 ${hill1} Q 90 ${hill1 - 70} 170 ${hill1} T 300 ${hill1 - 20} V 450 H 0 Z" fill="${accent}" opacity="0.55"/>
<path d="M0 ${hill2} Q 120 ${hill2 - 50} 210 ${hill2 - 10} T 300 ${hill2} V 450 H 0 Z" fill="${dark}" opacity="0.85"/>
${text}
</svg>`;
}

/** A 800x1200 manga page: panels with simple shapes and speech bubbles of grey bars, numbered. */
export function pageSvg(chapter, page) {
  const h = hash(`${chapter}:${page}`);
  const layouts = [
    [
      [40, 40, 720, 420],
      [40, 480, 350, 680],
      [410, 480, 350, 680],
    ],
    [
      [40, 40, 350, 540],
      [410, 40, 350, 540],
      [40, 600, 720, 560],
    ],
    [
      [40, 40, 720, 360],
      [40, 420, 720, 360],
      [40, 800, 720, 360],
    ],
  ];
  const panels = layouts[h % layouts.length];
  const body = panels
    .map(([x, y, w, ht], i) => {
      const k = hash(`${chapter}:${page}:${i}`);
      const cx = x + 60 + (k % Math.max(1, w - 120));
      const cy = y + ht - 90;
      const bx = x + 30 + ((k >> 6) % Math.max(1, w - 260));
      const by = y + 30;
      return `<rect x="${x}" y="${y}" width="${w}" height="${ht}" fill="#fff" stroke="#111" stroke-width="6"/>
<path d="M${x} ${y + ht} L${x + w * 0.35} ${y + ht * 0.62} L${x + w * 0.6} ${y + ht * 0.8} L${x + w} ${y + ht * 0.55} V${y + ht} Z" fill="#d9d9d9"/>
<circle cx="${cx}" cy="${cy - 60}" r="44" fill="#fff" stroke="#111" stroke-width="5"/>
<rect x="${cx - 40}" y="${cy - 14}" width="80" height="90" rx="30" fill="#fff" stroke="#111" stroke-width="5"/>
<ellipse cx="${bx + 110}" cy="${by + 55}" rx="110" ry="52" fill="#fff" stroke="#111" stroke-width="4"/>
<rect x="${bx + 40}" y="${by + 38}" width="140" height="10" rx="5" fill="#9a9a9a"/>
<rect x="${bx + 55}" y="${by + 60}" width="110" height="10" rx="5" fill="#9a9a9a"/>`;
    })
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1200" viewBox="0 0 800 1200">
<rect width="800" height="1200" fill="#f7f7f2"/>
${body}
<text x="760" y="1190" text-anchor="end" font-family="Segoe UI, Arial, sans-serif" font-size="22" fill="#555">${page + 1}</text>
</svg>`;
}

/** A 96x96 extension or source icon: a rounded square with an initial. */
export function iconSvg(name) {
  const [dark, accent] = PALETTES[hash(name) % PALETTES.length];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96">
<rect width="96" height="96" rx="20" fill="${dark}"/>
<text x="48" y="64" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="48" font-weight="700" fill="${accent}">${esc(String(name).charAt(0).toUpperCase())}</text>
</svg>`;
}

/** A 320x180 episode preview: the evening landscape of [videoFrameSvg] in a hue of its own per episode. */
export function previewSvg(n) {
  const hue = (n * 47) % 360;
  const sun = 60 + ((n * 37) % 200);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180" viewBox="0 0 320 180">
<rect width="320" height="180" fill="hsl(${hue} 35% 30%)"/>
<rect y="76" width="320" height="104" fill="hsl(${hue} 30% 40%)"/>
<circle cx="${sun}" cy="56" r="22" fill="#f2c26b"/>
<path d="M0 118 Q 65 82 130 115 T 262 108 T 320 112 V180 H0 Z" fill="hsl(${hue} 35% 20%)"/>
<path d="M0 140 Q 80 118 160 140 T 320 135 V180 H0 Z" fill="hsl(${hue} 40% 13%)"/>
</svg>`;
}

/** A 1280x720 "video frame" for the player: a flat evening landscape. */
export function videoFrameSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" viewBox="0 0 1280 720">
<rect width="1280" height="720" fill="#27375a"/>
<rect y="300" width="1280" height="420" fill="#3b4f7a"/>
<circle cx="930" cy="220" r="90" fill="#f2c26b"/>
<path d="M0 470 Q 260 330 520 460 T 1050 430 T 1280 450 V720 H0 Z" fill="#1d2b47"/>
<path d="M0 560 Q 320 470 640 560 T 1280 540 V720 H0 Z" fill="#131d31"/>
<rect x="180" y="430" width="34" height="130" fill="#0d1424"/>
<circle cx="197" cy="410" r="62" fill="#0d1424"/>
<rect x="1040" y="455" width="26" height="100" fill="#0d1424"/>
<circle cx="1053" cy="438" r="48" fill="#0d1424"/>
</svg>`;
}
