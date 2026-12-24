import { contrast, fromLch, isHex, mix, paint, toLch, toRgb, type Rgb } from "./color";

/**
 * The user's own colour themes: from the few colours they pick to every colour variable of a theme (the ones
 * styles/themes.css sets), for dark and light. A picked colour is used as it is while text and controls stay readable
 * on it; otherwise its lightness moves only as far as needed, so no choice makes the app unreadable.
 */

export type ThemeMode = "dark" | "light";
export const THEME_MODES: readonly ThemeMode[] = ["dark", "light"];

/** The picked colours. Simple has the first two; in Advanced, a part without a colour follows the page. */
export interface ThemeColors {
  accent: string;
  /** The pages', and the sidebar's and the menus' unless they have their own. */
  background: string;
  sidebar?: string;
  menus?: string;
  text?: string;
}
export type ThemePart = keyof ThemeColors;
export const EXTRA_PARTS = ["sidebar", "menus", "text"] as const satisfies readonly ThemePart[];
const PARTS = ["accent", "background", ...EXTRA_PARTS] as const satisfies readonly ThemePart[];

export interface CustomTheme {
  id: string;
  name: string;
  /** Every part can have its own colour, and dark and light can differ; Simple has the accent and background only. */
  advanced: boolean;
  /** For both modes: the one the background doesn't fit gets a version of the same colours. */
  colors: ThemeColors;
  /** Advanced only: picked for each mode, in place of `colors`. */
  modes: Record<ThemeMode, ThemeColors> | null;
}

export const THEME_NAME_MAX = 40;

/** tokens.css's own text and borders (white or black, see-through), which the colours must fit. */
export const NEUTRALS = {
  dark: {
    text: "#fafafa",
    ink: [255, 255, 255],
    secondary: 0.76,
    tertiary: 0.61,
    border: 0.1,
    borderStrong: 0.2,
    hover: 0.05,
    fill: 0.08,
    selected: 0.12,
    segment: 0.16,
    status: ["#ff9aa2", "#f2c94c", "#6fd08c"],
    callouts: ["#46242a", "#3f3417"],
  },
  light: {
    text: "#18181b",
    ink: [0, 0, 0],
    secondary: 0.71,
    tertiary: 0.6,
    border: 0.1,
    borderStrong: 0.18,
    hover: 0.04,
    fill: 0.06,
    selected: 0.09,
    segment: 0,
    status: ["#c02026", "#8f5400", "#15713a"],
    callouts: ["#fdecec", "#fdf1dc"],
  },
} as const;

/** WCAG AA: text, and controls or large shapes. */
const TEXT = 4.5;
const SHAPE = 3;
/** Lighter than this, a picked colour belongs to the light mode. */
const LIGHT = 0.6;

/** The way a mode's text and accents go to stand out more; its surfaces go the other way. */
const OUT = { dark: 1, light: -1 } as const;
const BACK = { dark: -1, light: 1 } as const;

/** Moves a colour's lightness, up or down, only until `fits`. */
function nudge(color: string, direction: 1 | -1, fits: (hex: string) => boolean): string {
  if (fits(color)) return color;
  const lch = toLch(color);
  for (let l = lch.l; l >= 0 && l <= 1; l += direction * 0.005) {
    const hex = fromLch({ ...lch, l });
    if (fits(hex)) return hex;
  }
  return direction > 0 ? "#ffffff" : "#000000";
}

/** A surface with the see-through layers the app puts on it: a hovered row, a button, a chosen item. */
function layers(surface: string, mode: ThemeMode, alphas: readonly number[]): Rgb[] {
  const under = toRgb(surface);
  return [under, ...alphas.map((a) => paint(NEUTRALS[mode].ink, a, under))];
}

/** Whether the app's own greys and its danger, warning and success colours read on a surface. */
function readable(surface: string, mode: ThemeMode): boolean {
  const n = NEUTRALS[mode];
  return layers(surface, mode, [n.hover, n.fill]).every(
    (under) =>
      contrast(paint(n.ink, n.secondary, under), under) >= TEXT &&
      contrast(paint(n.ink, n.tertiary, under), under) >= TEXT &&
      [n.text, ...n.status].every((c) => contrast(toRgb(c), under) >= TEXT),
  );
}

interface Surfaces {
  bg: string;
  surface: string;
  raised: string;
  sunken: string;
}

const surfaceList = (s: Surfaces) => [s.bg, s.surface, s.raised, s.sunken];

/** A page's colour, and the steps above and below it, as the built-in themes have them. */
function surfacesOf(page: string, mode: ThemeMode): Surfaces {
  const lch = toLch(page);
  if (mode === "light")
    return {
      bg: page,
      surface: mix(page, "#ffffff", 0.35),
      raised: "#ffffff",
      sunken: fromLch({ ...lch, l: lch.l - 0.03 }),
    };
  return {
    bg: page,
    surface: page,
    raised: fromLch({ ...lch, c: lch.c * 0.95, l: Math.max(lch.l + 0.05, 0.205) }),
    sunken: fromLch({ ...lch, l: Math.max(lch.l + 0.078, 0.23) }),
  };
}

/** The mode a picked background is shown in as it is; the other mode gets a version of it. */
export function modeOf(background: string): ThemeMode {
  return toLch(background).l > LIGHT ? "light" : "dark";
}

/** A surface picked for the other mode, as a dark or a pale shade of the same hue. */
function surfaceFor(color: string, mode: ThemeMode, lightness: number): string {
  if (modeOf(color) === mode) return color;
  const { c, h } = toLch(color);
  return mode === "dark"
    ? fromLch({ l: lightness, c: Math.min(c * 1.6, 0.06), h })
    : fromLch({ l: lightness, c: Math.min(c * 0.5, 0.03), h });
}

function pageColor(picked: string, mode: ThemeMode): string {
  return nudge(surfaceFor(picked, mode, mode === "dark" ? 0.21 : 0.965), BACK[mode], (hex) =>
    surfaceList(surfacesOf(hex, mode)).every((s) => readable(s, mode)),
  );
}

/** The sidebar's or the menus' own colour. */
function partSurface(
  picked: string,
  mode: ThemeMode,
  lightness: Record<ThemeMode, number>,
): string {
  return nudge(surfaceFor(picked, mode, lightness[mode]), BACK[mode], (hex) => readable(hex, mode));
}

/** Text in the picked colour, with its two greys, on every surface and on what lies on them. */
function textColors(picked: string, surfaces: Surfaces, mode: ThemeMode) {
  const n = NEUTRALS[mode];
  const all = surfaceList(surfaces);
  const under = all.flatMap((s) => layers(s, mode, [n.hover, n.fill]));
  const chosen = all.flatMap((s) => layers(s, mode, [n.selected, n.segment]));
  const callouts = n.callouts.map(toRgb);
  const reads = (hex: string, on: readonly Rgb[], ratio: number) =>
    on.every((u) => contrast(toRgb(hex), u) >= ratio);
  // a pale text picked while looking at the dark mode is a dark one in the light mode
  const { c, h } = toLch(picked);
  const own =
    (modeOf(picked) === "light") === (mode === "dark")
      ? picked
      : fromLch({ l: mode === "dark" ? 0.95 : 0.25, c: Math.min(c * 0.6, 0.08), h });
  const text = nudge(
    own,
    OUT[mode],
    (hex) => reads(hex, under, 7) && reads(hex, [...chosen, ...callouts], TEXT),
  );
  const grey = (share: number, ratio: number) =>
    nudge(mix(text, surfaces.surface, share), OUT[mode], (hex) => reads(hex, under, ratio));
  return { text, secondary: grey(0.78, 5.5), tertiary: grey(0.63, TEXT) };
}

/** A theme's variables; the text ones only where the theme has its own text colour. */
export type ThemeVars = Record<string, string>;

export function deriveTheme(colors: ThemeColors, mode: ThemeMode): ThemeVars {
  const n = NEUTRALS[mode];
  const surfaces = surfacesOf(pageColor(colors.background, mode), mode);
  if (colors.sidebar) surfaces.bg = partSurface(colors.sidebar, mode, { dark: 0.21, light: 0.965 });
  if (colors.menus) surfaces.raised = partSurface(colors.menus, mode, { dark: 0.26, light: 0.985 });
  const all = surfaceList(surfaces);
  const text = colors.text ? textColors(colors.text, surfaces, mode) : null;

  const accent = nudge(colors.accent, OUT[mode], (hex) =>
    all.every((s) => contrast(toRgb(hex), toRgb(s)) >= SHAPE),
  );
  // one of the two always reads on any colour; hovering moves away from it
  const onAccent = contrast([255, 255, 255], toRgb(accent)) >= TEXT ? "#ffffff" : "#000000";
  const lch = toLch(accent);
  const hover = fromLch({ ...lch, l: lch.l + (onAccent === "#ffffff" ? -0.045 : 0.045) });
  const soft = mix(accent, surfaces.surface, mode === "dark" ? 0.22 : 0.12);
  const under = [
    ...all.flatMap((s) => layers(s, mode, [n.hover, n.fill, n.selected])),
    toRgb(soft),
    // .btn-tonal, hovered
    toRgb(mix(soft, text?.text ?? n.text, 0.88)),
  ];
  const accentText = nudge(accent, OUT[mode], (hex) =>
    under.every((u) => contrast(toRgb(hex), u) >= TEXT),
  );

  return {
    "--color-bg": surfaces.bg,
    "--color-surface": surfaces.surface,
    "--color-surface-raised": surfaces.raised,
    "--color-surface-sunken": surfaces.sunken,
    "--color-accent": accent,
    "--color-accent-hover": hover,
    "--color-on-accent": onAccent,
    "--color-accent-text": accentText,
    "--color-accent-soft": soft,
    ...(text && {
      "--color-text": text.text,
      "--color-text-secondary": text.secondary,
      "--color-text-tertiary": text.tertiary,
    }),
  };
}

/** What a theme uses in a mode: Simple's two colours, or Advanced's. */
export function colorsFor(theme: CustomTheme, mode: ThemeMode): ThemeColors {
  if (!theme.advanced) return { accent: theme.colors.accent, background: theme.colors.background };
  return theme.modes?.[mode] ?? theme.colors;
}

/** The theme's variables for both modes, as themes.css writes them: `light-dark()` picks by the mode in use. */
export function themeStyle(theme: CustomTheme): ThemeVars {
  const dark = deriveTheme(colorsFor(theme, "dark"), "dark");
  const light = deriveTheme(colorsFor(theme, "light"), "light");
  const { text: darkText, secondary, tertiary, ink } = NEUTRALS.dark;
  const see = (rgb: readonly number[], a: number) =>
    `rgb(${rgb.join(" ")} / ${Math.round(a * 100)}%)`;
  const own: Record<ThemeMode, ThemeVars> = {
    dark: {
      "--color-text": darkText,
      "--color-text-secondary": see(ink, secondary),
      "--color-text-tertiary": see(ink, tertiary),
    },
    light: {
      "--color-text": NEUTRALS.light.text,
      "--color-text-secondary": see(NEUTRALS.light.ink, NEUTRALS.light.secondary),
      "--color-text-tertiary": see(NEUTRALS.light.ink, NEUTRALS.light.tertiary),
    },
  };
  return Object.fromEntries(
    [...new Set([...Object.keys(dark), ...Object.keys(light)])].map((name) => [
      name,
      `light-dark(${light[name] ?? own.light[name]}, ${dark[name] ?? own.dark[name]})`,
    ]),
  );
}

export interface ThemeChange {
  part: ThemePart;
  from: string;
  to: string;
}

/**
 * The picked colours a mode shows another shade of, so that text and buttons stay readable. Not the ones that belong
 * to the other mode, when one set is for both: those are meant to differ.
 */
export function themeChanges(theme: CustomTheme, mode: ThemeMode): ThemeChange[] {
  const colors = colorsFor(theme, mode);
  const vars = deriveTheme(colors, mode);
  const used: Record<ThemePart, string | undefined> = {
    accent: vars["--color-accent"],
    background: pageColor(colors.background, mode),
    sidebar: vars["--color-bg"],
    menus: vars["--color-surface-raised"],
    text: vars["--color-text"],
  };
  const split = theme.advanced && theme.modes !== null;
  return PARTS.flatMap((part) => {
    const from = colors[part];
    const to = used[part];
    if (!from || !to || from === to) return [];
    const crossed =
      part !== "accent" && (part === "text" ? modeOf(from) === mode : modeOf(from) !== mode);
    return crossed && !split ? [] : [{ part, from, to }];
  });
}

/** The colours a part without its own gets in a mode, which its picker starts from. */
export function partColor(theme: CustomTheme, mode: ThemeMode, part: ThemePart): string {
  const colors = colorsFor(theme, mode);
  const own = colors[part];
  if (own) return own;
  const vars = deriveTheme(colors, mode);
  if (part === "sidebar") return vars["--color-bg"]!;
  if (part === "menus") return vars["--color-surface-raised"]!;
  return NEUTRALS[mode].text;
}

/** Colours of its own for each mode, starting from what each mode shows now. */
export function splitModes(theme: CustomTheme): Record<ThemeMode, ThemeColors> {
  const at = (mode: ThemeMode): ThemeColors => {
    const colors = colorsFor(theme, mode);
    const vars = deriveTheme(colors, mode);
    return {
      accent: vars["--color-accent"]!,
      background: pageColor(colors.background, mode),
      ...(colors.sidebar && { sidebar: vars["--color-bg"]! }),
      ...(colors.menus && { menus: vars["--color-surface-raised"]! }),
      ...(colors.text && { text: vars["--color-text"]! }),
    };
  };
  return { dark: at("dark"), light: at("light") };
}

/** A theme as it is kept: a trimmed name, and only the colours it uses. */
export function tidyTheme(theme: CustomTheme): CustomTheme {
  const name = theme.name.replace(/\s+/g, " ").trim().slice(0, THEME_NAME_MAX).trim();
  const { accent, background } = theme.colors;
  return {
    id: theme.id,
    name: name || "My theme",
    advanced: theme.advanced,
    colors: theme.advanced ? { ...theme.colors } : { accent, background },
    modes:
      theme.advanced && theme.modes
        ? { dark: { ...theme.modes.dark }, light: { ...theme.modes.light } }
        : null,
  };
}

function readColors(v: unknown): ThemeColors | null {
  if (typeof v !== "object" || v === null) return null;
  const o = v as Record<string, unknown>;
  if (!isHex(o.accent) || !isHex(o.background)) return null;
  const colors: ThemeColors = { accent: o.accent, background: o.background };
  for (const part of EXTRA_PARTS) {
    const color = o[part];
    if (isHex(color)) colors[part] = color;
  }
  return colors;
}

/** A stored theme, checked field by field: its colours go into the page's style. Null when it isn't one. */
export function readTheme(v: unknown): CustomTheme | null {
  if (typeof v !== "object" || v === null) return null;
  const o = v as Record<string, unknown>;
  const colors = readColors(o.colors);
  if (typeof o.id !== "string" || !/^custom-\d{1,9}$/.test(o.id) || !colors) return null;
  const modes = o.modes as Record<string, unknown> | null | undefined;
  const dark = readColors(modes?.dark);
  const light = readColors(modes?.light);
  return tidyTheme({
    id: o.id,
    name: typeof o.name === "string" ? o.name : "",
    advanced: o.advanced === true,
    colors,
    modes: dark && light ? { dark, light } : null,
  });
}

/*
 * A theme as a line of text to share: madoyomi-theme:1:<colours>:<name>. The colours are the accent and the background
 * without their #, then in Advanced the sidebar, the menus and the text ("auto" where they follow the page); with a "."
 * between the dark mode's and the light mode's when they differ. The name is URI-encoded, so the line has no spaces.
 */
const CODE = /^madoyomi-theme:1:([0-9a-z.-]+):([^\s:]*)$/i;

export function themeCode(theme: CustomTheme): string {
  const { name, advanced, colors, modes } = tidyTheme(theme);
  const parts = advanced ? PARTS : PARTS.slice(0, 2);
  const write = (c: ThemeColors) => parts.map((p) => c[p]?.slice(1) ?? "auto").join("-");
  const sets = modes ? [modes.dark, modes.light] : [colors];
  return `madoyomi-theme:1:${sets.map(write).join(".")}:${encodeURIComponent(name)}`;
}

/** The theme of a shared code, with an empty id, or null when the text isn't one. */
export function parseThemeCode(text: string): CustomTheme | null {
  const match = CODE.exec(text.trim());
  if (!match) return null;
  const sets = match[1]!
    .toLowerCase()
    .split(".")
    .map((set) => set.split("-"));
  const advanced = sets[0]!.length === PARTS.length;
  if (sets.length > (advanced ? 2 : 1)) return null;
  const colors = sets.map((set) => {
    if (set.length !== (advanced ? PARTS.length : 2)) return null;
    const own = set.map((c) => (c === "auto" ? undefined : `#${c}`));
    // a part is a colour or "auto", and the first two are colours
    if (own.some((c, i) => (c === undefined ? i < 2 : !isHex(c)))) return null;
    return readColors(Object.fromEntries(own.map((c, i) => [PARTS[i], c])));
  });
  const [first, second] = colors;
  if (!first || (sets.length > 1 && !second)) return null;
  let name: string;
  try {
    name = decodeURIComponent(match[2]!);
  } catch {
    return null;
  }
  return tidyTheme({
    id: "",
    name,
    advanced,
    colors: first,
    modes: second ? { dark: first, light: second } : null,
  });
}
