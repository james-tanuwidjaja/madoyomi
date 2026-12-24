import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  AUTO_SCROLL_SPEED,
  createAutoScrollClock,
  END_PAUSE_MS,
  MAX_FRAME_MS,
  parseInRange,
  stepInRange,
  type AutoScrollStep,
} from "../autoScroll";

/* Auto-scroll's clock: pixels by elapsed time in the strips, page turns in Single and Double, and a chapter's end. */

const state = {
  strip: true,
  step: "moved" as AutoScrollStep,
  page: "shown" as "shown" | "waiting" | "end",
  goesOn: true,
};
const scroll = vi.fn<(px: number) => AutoScrollStep>(() => state.step);
const turn = vi.fn();
const nextChapter = vi.fn();
const clock = () =>
  createAutoScrollClock({
    strip: () => state.strip,
    speed: () => 120,
    pageSeconds: () => 5,
    scroll,
    pageState: () => state.page,
    turn,
    goesOn: () => state.goesOn,
    nextChapter,
  });

/** `ms` of frames, `frame` ms each; the last tick's answer. */
function run(c: ReturnType<typeof clock>, ms: number, frame = 10) {
  let on = true;
  for (let t = 0; t < ms && on; t += frame) on = c.tick(frame);
  return on;
}
const scrolled = () => scroll.mock.calls.reduce((sum, [px]) => sum + px, 0);

beforeEach(() => {
  vi.clearAllMocks();
  Object.assign(state, { strip: true, step: "moved", page: "shown", goesOn: true });
});

describe("a step of the pace", () => {
  it("stays in the range", () => {
    expect(stepInRange(100, 20, AUTO_SCROLL_SPEED)).toBe(120);
    expect(stepInRange(AUTO_SCROLL_SPEED.max - 5, 20, AUTO_SCROLL_SPEED)).toBe(
      AUTO_SCROLL_SPEED.max,
    );
    expect(stepInRange(AUTO_SCROLL_SPEED.min, -20, AUTO_SCROLL_SPEED)).toBe(AUTO_SCROLL_SPEED.min);
  });
});

describe("in the strip", () => {
  it.each([4, 10, 20])("scrolls the speed's pixels per second with frames of %i ms", (frame) => {
    expect(run(clock(), 1000, frame)).toBe(true);
    expect(scrolled()).toBeCloseTo(120);
    expect(turn).not.toHaveBeenCalled();
  });

  it("doesn't jump ahead after a stalled frame", () => {
    clock().tick(60_000);
    expect(scrolled()).toBeCloseTo((120 * MAX_FRAME_MS) / 1000);
  });

  it("pauses on the end panel, then opens the next chapter once", () => {
    state.step = "end";
    const c = clock();
    expect(run(c, END_PAUSE_MS - 10)).toBe(true);
    expect(nextChapter).not.toHaveBeenCalled();
    expect(c.tick(10)).toBe(true);
    expect(nextChapter).toHaveBeenCalledTimes(1);
    c.tick(10);
    expect(nextChapter).toHaveBeenCalledTimes(1);
  });

  it("starts the pause over when the strip leaves its end", () => {
    const c = clock();
    state.step = "end";
    run(c, END_PAUSE_MS - 10);
    state.step = "waiting";
    c.tick(10);
    state.step = "end";
    run(c, END_PAUSE_MS - 10);
    expect(nextChapter).not.toHaveBeenCalled();
  });

  it("is over at the end when it isn't to go on", () => {
    Object.assign(state, { step: "end", goesOn: false });
    expect(clock().tick(10)).toBe(false);
    expect(nextChapter).not.toHaveBeenCalled();
  });
});

describe("in Single and Double", () => {
  beforeEach(() => {
    state.strip = false;
  });

  it("turns the page every so many seconds", () => {
    const c = clock();
    run(c, 4990);
    expect(turn).not.toHaveBeenCalled();
    c.tick(10);
    expect(turn).toHaveBeenCalledTimes(1);
    run(c, 5000);
    expect(turn).toHaveBeenCalledTimes(2);
    expect(scroll).not.toHaveBeenCalled();
  });

  it("counts from when the page is shown, and starts over on a restart", () => {
    const c = clock();
    run(c, 4000);
    state.page = "waiting";
    run(c, 20_000);
    state.page = "shown";
    run(c, 4000);
    c.restart();
    run(c, 4990);
    expect(turn).not.toHaveBeenCalled();
    c.tick(10);
    expect(turn).toHaveBeenCalledTimes(1);
  });

  it("pauses on the end panel, then opens the next chapter, or is over", () => {
    state.page = "end";
    run(clock(), END_PAUSE_MS);
    expect(nextChapter).toHaveBeenCalledTimes(1);
    state.goesOn = false;
    expect(clock().tick(10)).toBe(false);
    expect(turn).not.toHaveBeenCalled();
  });
});

it("reads a stored speed in its range, else the default", () => {
  const read = (v: unknown) => parseInRange(v, AUTO_SCROLL_SPEED);
  expect([20, 100, 600].map(read)).toEqual([20, 100, 600]);
  expect([19, 601, 50.5, NaN, "200", null].map(read)).toEqual([100, 100, 100, 100, 100, 100]);
});
