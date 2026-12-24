/*
 * The reader's hands-free reading, pure so it is unit-tested without the view: the speeds and times it takes, and the
 * clock that turns frames into pixels (the Long Strip modes) or page turns (Single and Double).
 */

/** The strip's speed, px per second. */
export const AUTO_SCROLL_SPEED = Object.freeze({ min: 20, max: 600, step: 10, default: 100 });
/** Single and Double: seconds before the page turns. */
export const PAGE_TIMER = Object.freeze({ min: 2, max: 60, step: 1, default: 10 });
/** How long the end panel shows before the next chapter opens. */
export const END_PAUSE_MS = 3000;
/** The longest time one frame counts for: a stalled or hidden window doesn't jump ahead when it is back. */
export const MAX_FRAME_MS = 100;

export interface AutoRange {
  readonly min: number;
  readonly max: number;
  readonly default: number;
}

/** A stored speed or time: a whole number in its range, else the default. */
export function parseInRange(v: unknown, range: AutoRange): number {
  return typeof v === "number" && Number.isInteger(v) && v >= range.min && v <= range.max
    ? v
    : range.default;
}

/** One step of the slower and faster shortcuts: px per second, and seconds. */
export const AUTO_SCROLL_KEY_STEP = 20;
export const PAGE_TIMER_KEY_STEP = 1;

/** `value` moved by `by`, kept in its range. */
export function stepInRange(value: number, by: number, range: AutoRange): number {
  return Math.min(range.max, Math.max(range.min, value + by));
}

/** What a frame of scrolling did: moved, waited (a page still loading, the user scrolling), or is at the strip's end. */
export type AutoScrollStep = "moved" | "waiting" | "end";

/** What the clock drives: the reader's strip, or its pages. */
export interface AutoScrollTarget {
  /** The strip (scrolled), or pages (turned). */
  strip: () => boolean;
  /** px per second. */
  speed: () => number;
  /** Seconds per page. */
  pageSeconds: () => number;
  /** Scrolls the strip by `px`. */
  scroll: (px: number) => AutoScrollStep;
  /** The pages: `waiting` while one is loading or failed, or zoomed in; `end` on the end panel. */
  pageState: () => "shown" | "waiting" | "end";
  /** Turns the page, or goes on through one bigger than the window. */
  turn: () => void;
  /** Whether to go on into the next chapter: the setting is on, and there is one. */
  goesOn: () => boolean;
  nextChapter: () => void;
}

/** Time by frames: `tick(dt)` returns false when it is over (at a chapter's end, with nowhere to go on to). */
export function createAutoScrollClock(target: AutoScrollTarget) {
  let page = 0;
  let end = 0;

  function atEnd(dt: number): boolean {
    page = 0;
    if (!target.goesOn()) return false;
    end += dt;
    if (end >= END_PAUSE_MS) {
      end = 0;
      target.nextChapter();
    }
    return true;
  }

  return {
    tick(elapsed: number): boolean {
      const dt = Math.min(Math.max(elapsed, 0), MAX_FRAME_MS);
      if (target.strip()) {
        page = 0;
        if (target.scroll((target.speed() * dt) / 1000) === "end") return atEnd(dt);
        end = 0;
        return true;
      }
      const state = target.pageState();
      if (state === "end") return atEnd(dt);
      end = 0;
      if (state === "waiting") {
        page = 0;
        return true;
      }
      page += dt;
      if (page >= target.pageSeconds() * 1000) {
        page = 0;
        target.turn();
      }
      return true;
    },
    /** The time starts over: a new page is shown, or the user moved it. */
    restart() {
      page = 0;
      end = 0;
    },
  };
}
