/*
 * What the shape of a title's pages says about how it is read, pure so it is unit-tested without images. A book's pages
 * are all about 1.4 times as tall as they are wide, with a spread wider than tall now and then. A webtoon is one long
 * drawing cut into pieces: often several times as tall as wide, or cut wherever a panel ended. What fits neither is
 * left open, and the genres decide.
 */

export interface PageSize {
  width: number;
  height: number;
}

/** `strip`: a webtoon's long pages. `pages`: a book's. `unclear`: looked at, but neither. */
export type PageShape = "strip" | "pages" | "unclear";
export const PAGE_SHAPES: readonly PageShape[] = ["strip", "pages", "unclear"];

export function isPageShape(v: unknown): v is PageShape {
  return PAGE_SHAPES.includes(v as PageShape);
}

/** Pages looked at: enough to outvote a cover or a credits page. */
export const SHAPE_SAMPLE = 4;
/** Sizes that are enough when they agree, so one slow page doesn't hold up the reader. */
const ENOUGH = 3;

/** This many times as tall as wide, a page is a piece of a strip. */
const STRIP_RATIO = 2;
/** At this ratio one page is enough: no book has one. */
const SURE_STRIP_RATIO = 3;
/** A book's page is between these. 1.6 (800 x 1280) is left out: many webtoons are cut to it. */
const BOOK_RATIOS = [1.2, 1.58] as const;

/** The pages to look at in a chapter of `count`, the one it opens on first: from there on, or the last ones. */
export function samplePages(position: number, count: number): number[] {
  const at = Math.min(Math.max(position, 0), Math.max(count - 1, 0));
  const from = Math.max(0, Math.min(at, count - SHAPE_SAMPLE));
  const all = Array.from({ length: Math.min(SHAPE_SAMPLE, count) }, (_, i) => from + i);
  return [...all.filter((i) => i >= at), ...all.filter((i) => i < at).reverse()];
}

/** What the pages measured so far say. */
export function shapeOf(sizes: readonly PageSize[]): PageShape {
  const ratios = sizes.filter((s) => s.width > 0 && s.height > 0).map((s) => s.height / s.width);
  if (ratios.some((r) => r >= SURE_STRIP_RATIO)) return "strip";
  // A page wider than tall is a book's spread or a webtoon's short piece: it says nothing by itself
  const tall = ratios.filter((r) => r > 1);
  if (tall.length < 2) return "unclear";
  const strips = tall.filter((r) => r >= STRIP_RATIO).length;
  if (strips * 2 > tall.length) return "strip";
  const books = tall.filter((r) => r >= BOOK_RATIOS[0] && r <= BOOK_RATIOS[1]).length;
  // One page may differ (a cover, a credits page), when the others agree
  return books >= 2 && tall.length - books <= 1 && strips === 0 ? "pages" : "unclear";
}

/**
 * The shape of a title from the sampled pages: `sizes` has one entry per page, null for one that failed or can't be
 * measured, undefined for one still loading. Null while more pages could change the answer.
 */
export function pageShape(sizes: readonly (PageSize | null | undefined)[]): PageShape | null {
  const known = sizes.filter((s): s is PageSize => !!s);
  const settled = sizes.every((s) => s !== undefined);
  const shape = shapeOf(known);
  if (settled) return shape;
  return shape !== "unclear" && known.length >= ENOUGH ? shape : null;
}
