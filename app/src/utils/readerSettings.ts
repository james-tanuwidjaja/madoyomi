import { AUTO_SCROLL_SPEED, PAGE_TIMER, parseInRange } from "./autoScroll";
import type { ReadingDirection } from "./pagedNav";
import { LOOK_LABELS, PLAYER_LOOKS, type PlayerLook } from "./player";

/*
 * The reader's settings, pure so they are unit-tested without a store or the API:
 * - global ones, kept on this device (`stores/reader.ts`, one JSON value in `localStorage`): the look of the controls,
 *   the modes for manga and for webtoons, whether webtoons are detected, the default direction, the page fit of the
 *   paged modes, the strip's width, the background, the preload count, and auto-scroll's speed, page timer and what it
 *   does at a chapter's end;
 * - per-manga ones, kept in the manga's meta (upstream's `setMangaMeta`, strings only; they go into backups): the mode
 *   and the direction, as in Mihon.
 *
 * A manga's mode (the user's decision): its own, else the mode for webtoons when its genres or tags say Long Strip,
 * Webtoon, Manhwa or Manhua or its source's name says Webtoon (unless the detection is off), else the mode for manga.
 * Values that aren't known (a hand edit, a later version's) read as not set.
 */

/**
 * The reader's modes: one page at a time, two side by side, or one of the two vertical strips: Long Strip (Webtoon),
 * whose pages run together, and Long Strip (Manga), with a space between pages and spreads at full size.
 */
export type ReaderMode = "paged" | "double" | "webtoon" | "longstrip-manga";
export const READER_MODES: readonly ReaderMode[] = [
  "paged",
  "double",
  "webtoon",
  "longstrip-manga",
];

/** Whether a mode is a vertical strip (scrolled), not a paged one (turned). */
export function isStrip(mode: ReaderMode): boolean {
  return mode === "webtoon" || mode === "longstrip-manga";
}
export const READING_DIRECTIONS: readonly ReadingDirection[] = ["rtl", "ltr"];

/**
 * How a page fits the window in the paged modes: whole (`screen`, the default), as wide as the window (or half of it
 * for each page of a spread), as tall as the window, or at its own size. A page bigger than the window scrolls inside
 * it (utils/zoom.ts).
 */
export type PageFit = "screen" | "width" | "height" | "original";
export const PAGE_FITS: readonly PageFit[] = ["screen", "width", "height", "original"];

/** The strip's widest, px; 0 is the window's width. */
export const STRIP_WIDTHS: readonly number[] = [600, 800, 1000, 1200, 0];

export type ReaderBackground = "dark" | "black" | "gray" | "white";
export const READER_BACKGROUNDS: readonly ReaderBackground[] = ["dark", "black", "gray", "white"];

/** The background's colour, and whether the text on it is dark. */
export const BACKGROUND_COLORS: Record<ReaderBackground, { color: string; light: boolean }> = {
  dark: { color: "#111111", light: false },
  black: { color: "#000000", light: false },
  gray: { color: "#3a3a3a", light: false },
  white: { color: "#ffffff", light: true },
};

/** How the reader's controls are laid out, as the player's: over the page, or in a bar below it. Its own choice. */
export const READER_LOOKS = PLAYER_LOOKS;
export type ReaderLook = PlayerLook;

/** Pages loaded ahead of the reader. */
export const PRELOAD_COUNTS: readonly number[] = [2, 4, 6, 8, 12];

/** The settings kept on this device. */
export interface ReaderPrefs {
  look: ReaderLook;
  /** The mode for manga: every title with no mode of its own that isn't detected as a webtoon. */
  mode: ReaderMode;
  /** Whether titles are detected as webtoons, by genre and source. */
  detectWebtoons: boolean;
  /** The mode for the titles detected as webtoons. */
  webtoonMode: ReaderMode;
  direction: ReadingDirection;
  fit: PageFit;
  /** The strip's widest, px (0: the window's width). */
  stripWidth: number;
  background: ReaderBackground;
  preload: number;
  /** Auto-scroll in the strips, px per second. */
  autoScrollSpeed: number;
  /** The page timer of Single and Double, seconds per page. */
  pageSeconds: number;
  /** At a chapter's end, auto-scroll and the page timer go on into the next one (else they stop). */
  autoNextChapter: boolean;
}

export const DEFAULT_READER_PREFS: Readonly<ReaderPrefs> = Object.freeze({
  look: "over",
  mode: "paged",
  detectWebtoons: true,
  webtoonMode: "webtoon",
  direction: "rtl",
  fit: "screen",
  stripWidth: 800,
  background: "dark",
  preload: 4,
  autoScrollSpeed: AUTO_SCROLL_SPEED.default,
  pageSeconds: PAGE_TIMER.default,
  autoNextChapter: true,
});

function oneOf<T>(values: readonly T[], v: unknown): v is T {
  return values.includes(v as T);
}

export function isReaderMode(v: unknown): v is ReaderMode {
  return oneOf(READER_MODES, v);
}

export function isReadingDirection(v: unknown): v is ReadingDirection {
  return oneOf(READING_DIRECTIONS, v);
}

/**
 * The stored prefs (anything), field by field: what isn't known takes its default. Up to 0.5.1 the gap between pages
 * was a setting of its own (`pageGap`): a strip with the gap is Long Strip (Manga) now, and the field is dropped.
 */
export function parseReaderPrefs(raw: unknown): ReaderPrefs {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const d = DEFAULT_READER_PREFS;
  const mode = isReaderMode(r.mode) ? r.mode : d.mode;
  return {
    look: oneOf(READER_LOOKS, r.look) ? r.look : d.look,
    mode: mode === "webtoon" && r.pageGap === true ? "longstrip-manga" : mode,
    detectWebtoons: typeof r.detectWebtoons === "boolean" ? r.detectWebtoons : d.detectWebtoons,
    webtoonMode: isReaderMode(r.webtoonMode) ? r.webtoonMode : d.webtoonMode,
    direction: isReadingDirection(r.direction) ? r.direction : d.direction,
    fit: oneOf(PAGE_FITS, r.fit) ? r.fit : d.fit,
    stripWidth: oneOf(STRIP_WIDTHS, r.stripWidth) ? r.stripWidth : d.stripWidth,
    background: oneOf(READER_BACKGROUNDS, r.background) ? r.background : d.background,
    preload: oneOf(PRELOAD_COUNTS, r.preload) ? r.preload : d.preload,
    autoScrollSpeed: parseInRange(r.autoScrollSpeed, AUTO_SCROLL_SPEED),
    pageSeconds: parseInRange(r.pageSeconds, PAGE_TIMER),
    autoNextChapter: typeof r.autoNextChapter === "boolean" ? r.autoNextChapter : d.autoNextChapter,
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Per manga

/** The manga meta keys. */
export const MANGA_MODE_KEY = "madoyomi.reader.mode";
export const MANGA_DIRECTION_KEY = "madoyomi.reader.direction";

/** A manga's own settings; null where it has none (it follows the defaults). */
export interface MangaReaderPrefs {
  mode: ReaderMode | null;
  direction: ReadingDirection | null;
}

export const NO_MANGA_PREFS: Readonly<MangaReaderPrefs> = Object.freeze({
  mode: null,
  direction: null,
});

/** A manga's own settings from its meta (`{ key, value }` pairs); an unknown value reads as not set. */
export function parseMangaMeta(meta: readonly { key: string; value: string }[]): MangaReaderPrefs {
  const get = (k: string) => meta.find((m) => m.key === k)?.value;
  const mode = get(MANGA_MODE_KEY);
  const direction = get(MANGA_DIRECTION_KEY);
  return {
    mode: isReaderMode(mode) ? mode : null,
    direction: isReadingDirection(direction) ? direction : null,
  };
}

// ---------------------------------------------------------------------------------------------------------------
// The mode by content

/** Genres and tags that mean a vertical strip, written as {@link genreToken} makes them. */
const WEBTOON_GENRES = new Set(["longstrip", "webtoon", "webtoons", "manhwa", "manhua"]);

/** A genre without case, anything in parentheses, spaces, hyphens or other non-letters: "Manhwa (Korean)" → "manhwa". */
export function genreToken(genre: string): string {
  return genre
    .toLowerCase()
    .replace(/\([^)]*\)/g, "")
    .replace(/[^\p{L}]/gu, "");
}

/** The first of `genres` that means a vertical strip, or null. */
export function webtoonGenre(genres: readonly string[]): string | null {
  return genres.find((g) => WEBTOON_GENRES.has(genreToken(g))) ?? null;
}

/** Whether a source's name says it is a webtoon site ("Webtoons.com", "Webtoon XYZ"). */
export function isWebtoonSource(name: string | null | undefined): boolean {
  return !!name && /webtoon/i.test(name);
}

export type ModeOrigin =
  | { kind: "manga" }
  | { kind: "genre"; genre: string }
  | { kind: "source"; source: string }
  | { kind: "default" };

/**
 * A manga's mode and where it came from: its own, the mode for webtoons (detected by its genres or its source's name,
 * unless the detection is off), or the mode for manga.
 */
export function resolveReaderMode(opts: {
  manga: ReaderMode | null;
  genres: readonly string[];
  sourceName?: string | null;
  prefs: Pick<ReaderPrefs, "mode" | "detectWebtoons" | "webtoonMode">;
}): { mode: ReaderMode; origin: ModeOrigin } {
  const { prefs } = opts;
  if (opts.manga) return { mode: opts.manga, origin: { kind: "manga" } };
  if (prefs.detectWebtoons) {
    const genre = webtoonGenre(opts.genres);
    if (genre) return { mode: prefs.webtoonMode, origin: { kind: "genre", genre } };
    if (isWebtoonSource(opts.sourceName)) {
      return {
        mode: prefs.webtoonMode,
        origin: { kind: "source", source: opts.sourceName ?? "" },
      };
    }
  }
  return { mode: prefs.mode, origin: { kind: "default" } };
}

/** A manga's direction: its own, else the global default. */
export function resolveDirection(
  manga: ReadingDirection | null,
  global: ReadingDirection,
): ReadingDirection {
  return manga ?? global;
}

// ---------------------------------------------------------------------------------------------------------------
// Labels (the settings sheet and Settings → Reader)

export const MODE_LABELS: Record<ReaderMode, string> = {
  paged: "Single",
  double: "Double",
  webtoon: "Long Strip (Webtoon)",
  "longstrip-manga": "Long Strip (Manga)",
};

/** What tells the two strips apart. */
const MODE_HINTS: Partial<Record<ReaderMode, string>> = {
  webtoon: "pages run together",
  "longstrip-manga": "a space between pages",
};

/** A mode in a dropdown: its name, and for the strips what tells them apart. */
export function modeOptionLabel(mode: ReaderMode): string {
  const hint = MODE_HINTS[mode];
  return hint ? `${MODE_LABELS[mode]}: ${hint}` : MODE_LABELS[mode];
}

export const DIRECTION_LABELS: Record<ReadingDirection, string> = {
  rtl: "Right to left",
  ltr: "Left to right",
};

export const READER_LOOK_LABELS: Record<ReaderLook, string> = {
  ...LOOK_LABELS,
  over: "Over the page",
};

export const FIT_LABELS: Record<PageFit, string> = {
  screen: "Fit screen",
  width: "Fit width",
  height: "Fit height",
  original: "Original size",
};

export const BACKGROUND_LABELS: Record<ReaderBackground, string> = {
  dark: "Dark",
  black: "Black",
  gray: "Gray",
  white: "White",
};

export function stripWidthLabel(px: number): string {
  return px === 0 ? "Window width" : `${px} px`;
}

/** Where a mode comes from, in the settings sheet: a wrong detection is easy to tell and to override. */
export function modeOriginLabel(origin: ModeOrigin): string {
  switch (origin.kind) {
    case "manga":
      return "This manga's";
    case "genre":
      return `Detected as a webtoon from the genre \u201c${origin.genre}\u201d`;
    case "source":
      return `Detected as a webtoon from the source (${origin.source})`;
    case "default":
      return "The mode for manga";
  }
}
