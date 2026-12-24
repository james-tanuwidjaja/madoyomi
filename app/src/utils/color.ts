/** Colour maths for the custom themes: hex colours, OKLCH (even steps of lightness) and WCAG's contrast. */

export type Rgb = readonly [number, number, number];
/** Lightness 0-1, chroma, hue in radians. */
export interface Lch {
  l: number;
  c: number;
  h: number;
}

const HEX = /^#[0-9a-f]{6}$/;

/** A colour as this app writes it: `#` and six small hex digits. */
export function isHex(v: unknown): v is string {
  return typeof v === "string" && HEX.test(v);
}

/** What someone typed or pasted (`FF8A5C`, ` #ff8a5c `, `#f80`) as a colour, or null. */
export function parseHex(text: string): string | null {
  let v = text.trim().toLowerCase().replace(/^#/, "");
  if (/^[0-9a-f]{3}$/.test(v)) v = v.replace(/./g, "$&$&");
  return isHex(`#${v}`) ? `#${v}` : null;
}

export function toRgb(hex: string): Rgb {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}

function toHex(rgb: Rgb): string {
  return `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
}

const linear = (v: number) => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const encoded = (v: number) => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

export function toLch(hex: string): Lch {
  const [red, green, blue] = toRgb(hex);
  const [r, g, b] = [linear(red), linear(green), linear(blue)];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const x = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const y = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return {
    l: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    c: Math.hypot(x, y),
    h: Math.atan2(y, x),
  };
}

/** Linear sRGB, outside 0-1 for a colour no screen of that range shows. */
function toLinear({ l, c, h }: Lch): Rgb {
  const x = c * Math.cos(h);
  const y = c * Math.sin(h);
  const long = (l + 0.3963377774 * x + 0.2158037573 * y) ** 3;
  const medium = (l - 0.1055613458 * x - 0.0638541728 * y) ** 3;
  const short = (l - 0.0894841775 * x - 1.291485548 * y) ** 3;
  return [
    4.0767416621 * long - 3.3077115913 * medium + 0.2309699292 * short,
    -1.2684380046 * long + 2.6097574011 * medium - 0.3413193965 * short,
    -0.0041960863 * long - 0.7034186147 * medium + 1.707614701 * short,
  ];
}

const shown = (color: Lch) => toLinear(color).every((v) => v > -0.0005 && v < 1.0005);

/** The colour, or the most colourful one of its lightness and hue that sRGB has. */
export function fromLch(color: Lch): string {
  const l = Math.min(1, Math.max(0, color.l));
  let c = color.c;
  if (!shown({ ...color, l, c })) {
    let low = 0;
    let high = c;
    for (let i = 0; i < 14; i++) {
      const mid = (low + high) / 2;
      if (shown({ ...color, l, c: mid })) low = mid;
      else high = mid;
    }
    c = low;
  }
  const [r, g, b] = toLinear({ ...color, l, c });
  const clamp = (v: number) => encoded(Math.min(1, Math.max(0, v)));
  return toHex([clamp(r), clamp(g), clamp(b)]);
}

/** `color` at `alpha` over `under`, as it looks. */
export function paint(color: Rgb, alpha: number, under: Rgb): Rgb {
  const at = (i: 0 | 1 | 2) => color[i] * alpha + under[i] * (1 - alpha);
  return [at(0), at(1), at(2)];
}

/** `share` of `a` in `b`. */
export function mix(a: string, b: string, share: number): string {
  return toHex(paint(toRgb(a), share, toRgb(b)));
}

function luminance([r, g, b]: Rgb): number {
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

/** WCAG's contrast ratio, 1 to 21. */
export function contrast(a: Rgb, b: Rgb): number {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
