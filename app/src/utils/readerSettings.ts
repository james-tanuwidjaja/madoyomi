import { AUTO_SCROLL_SPEED, PAGE_TIMER, parseInRange } from "./autoScroll";
import type { ReadingDirection } from "./pagedNav";
import type { SourceReadingMode } from "../api/types";
import { isPageShape, type PageShape } from "./pageShape";
import { LOOK_LABELS, PLAYER_LOOKS, type PlayerLook } from "./player";

/*
 * The reader's settings, pure so they are unit-tested without a store or the API:
 * - global ones, kept on this device (`stores/reader.ts`, one JSON value in `localStorage`): the look of the controls,
 *   the modes for manga and for webtoons, whether webtoons are detected, the default direction, the page fit of the
 *   paged modes, the strip's width, the background, the preload count, and auto-scroll's speed, page timer and what it
 *   does at a chapter's end;
 * - per-manga ones, kept in the manga's meta (upstream's `setMangaMeta`, strings only; they go into backups): the mode
 *   and the direction, as in Mihon, and the shape of its pages once the reader has looked at them.
 *
 * A manga's mode (the user's decision): its own, else as the webtoon detection says, one of three (the user's choice):
 * - Smart: the first of these that says something: what its source states, a source whose name says Webtoon, the shape
 *   of its pages (utils/pageShape.ts), and a genre or tag that is Long Strip, Webtoon, Manhwa or Manhua;
 * - Basic, all there was up to 1.0.1: only those genres and tags, and the source's name;
 * - Off: nothing is a webtoon.
 * A webtoon opens in the mode for webtoons, anything else in the mode for manga.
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

/** How webtoons are told from manga (see the top of this file). */
export type WebtoonDetection = "smart" | "basic" | "off";
export const WEBTOON_DETECTIONS: readonly WebtoonDetection[] = ["smart", "basic", "off"];

/** Pages loaded ahead of the reader. */
export const PRELOAD_COUNTS: readonly number[] = [2, 4, 6, 8, 12];

/** The settings kept on this device. */
export interface ReaderPrefs {
  look: ReaderLook;
  /** The mode for manga: every title with no mode of its own that isn't detected as a webtoon. */
  mode: ReaderMode;
  webtoonDetection: WebtoonDetection;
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
  webtoonDetection: "smart",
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
 * was a setting of its own (`pageGap`): a strip with the gap is Long Strip (Manga) now, and the field is dropped. Up to
 * 1.0.1 the detection was only on or off (`detectWebtoons`): off stays off, and on is Smart now.
 */
export function parseReaderPrefs(raw: unknown): ReaderPrefs {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const d = DEFAULT_READER_PREFS;
  const mode = isReaderMode(r.mode) ? r.mode : d.mode;
  return {
    look: oneOf(READER_LOOKS, r.look) ? r.look : d.look,
    mode: mode === "webtoon" && r.pageGap === true ? "longstrip-manga" : mode,
    webtoonDetection: oneOf(WEBTOON_DETECTIONS, r.webtoonDetection)
      ? r.webtoonDetection
      : r.detectWebtoons === false
        ? "off"
        : d.webtoonDetection,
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
/** What the reader saw of its pages the first time it opened: not a setting, so a reset leaves it. */
export const MANGA_SHAPE_KEY = "madoyomi.reader.shape";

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

/** The shape of the manga's pages as kept in its meta, or null when the reader hasn't looked yet. */
export function parseMangaShape(meta: readonly { key: string; value: string }[]): PageShape | null {
  const shape = meta.find((m) => m.key === MANGA_SHAPE_KEY)?.value;
  return isPageShape(shape) ? shape : null;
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
  /** The source states how this title is read. */
  | { kind: "stated"; webtoon: boolean }
  /** The shape of its pages. */
  | { kind: "shape"; webtoon: boolean }
  | { kind: "default" };

/** What is known of a title besides its own settings. */
export interface TitleTraits {
  genres: readonly string[];
  sourceName?: string | null;
  /** What its source states, or null. */
  stated?: SourceReadingMode | null;
  /** The shape of its pages, or null when the reader hasn't looked yet. */
  shape?: PageShape | null;
}

type Detected = { webtoon: boolean; origin: ModeOrigin } | null;

function byGenre(title: TitleTraits): Detected {
  const genre = webtoonGenre(title.genres);
  return genre ? { webtoon: true, origin: { kind: "genre", genre } } : null;
}

function bySource(title: TitleTraits): Detected {
  return isWebtoonSource(title.sourceName)
    ? { webtoon: true, origin: { kind: "source", source: title.sourceName ?? "" } }
    : null;
}

function byStated(title: TitleTraits): Detected {
  if (!title.stated) return null;
  const webtoon = title.stated === "LONG_STRIP";
  return { webtoon, origin: { kind: "stated", webtoon } };
}

function byShape(title: TitleTraits): Detected {
  if (title.shape !== "strip" && title.shape !== "pages") return null;
  const webtoon = title.shape === "strip";
  return { webtoon, origin: { kind: "shape", webtoon } };
}

/**
 * Whether a title is a webtoon and what says so, or null when nothing does. In Smart its pages come before its genres:
 * a Manhwa or Manhua can be a printed book.
 */
function detect(title: TitleTraits, detection: WebtoonDetection): Detected {
  if (detection === "off") return null;
  if (detection === "basic") return byGenre(title) ?? bySource(title);
  return byStated(title) ?? bySource(title) ?? byShape(title) ?? byGenre(title);
}

/** In Smart: whether the reader should look at the title's pages first, because nothing surer says what it is. */
export function needsShape(title: TitleTraits): boolean {
  return !title.stated && !isWebtoonSource(title.sourceName) && !title.shape;
}

/**
 * A manga's mode and where it came from: its own, the mode for webtoons or for manga as detected (unless the detection
 * is off), or the mode for manga.
 */
export function resolveReaderMode(
  opts: TitleTraits & {
    manga: ReaderMode | null;
    prefs: Pick<ReaderPrefs, "mode" | "webtoonDetection" | "webtoonMode">;
  },
): { mode: ReaderMode; origin: ModeOrigin } {
  const { prefs } = opts;
  if (opts.manga) return { mode: opts.manga, origin: { kind: "manga" } };
  const found = detect(opts, prefs.webtoonDetection);
  if (!found) return { mode: prefs.mode, origin: { kind: "default" } };
  return { mode: found.webtoon ? prefs.webtoonMode : prefs.mode, origin: found.origin };
}

/** The direction a source states, or null (a long strip has none). */
export function statedDirection(
  stated: SourceReadingMode | null | undefined,
): ReadingDirection | null {
  if (stated === "RIGHT_TO_LEFT") return "rtl";
  return stated === "LEFT_TO_RIGHT" ? "ltr" : null;
}

/** A manga's direction: its own, else the one its source states, else the global default. */
export function resolveDirection(
  manga: ReadingDirection | null,
  global: ReadingDirection,
  stated: ReadingDirection | null = null,
): ReadingDirection {
  return manga ?? stated ?? global;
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

export const DETECTION_LABELS: Record<WebtoonDetection, string> = {
  smart: "Smart",
  basic: "Basic",
  off: "Off",
};

/** What each one looks at, below the setting. */
export const DETECTION_HINTS: Record<WebtoonDetection, string> = {
  smart:
    "Uses how the source says a title is read. If it doesn't say, the shape of the first pages decides, then the genres. The first time you open a title can take up to 3 seconds longer.",
  basic:
    "Uses only the genres (Long Strip, Webtoon, Manhwa or Manhua) and the names of webtoon sites, as before.",
  off: "Every title opens in the mode for manga.",
};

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
    case "stated":
      return origin.webtoon
        ? "A webtoon, as its source says"
        : "The mode for manga, as its source says";
    case "shape":
      return origin.webtoon
        ? "Detected as a webtoon from its long pages"
        : "The mode for manga, from the shape of its pages";
    case "default":
      return "The mode for manga";
  }
}
