import { describe, expect, it } from "vitest";
import { makeEpisodes } from "../../test/fixtures";
import {
  adjacentEpisodes,
  formatClock,
  formatDelay,
  playerKeyAction,
  SKIP_SECONDS,
  stepSpeed,
  stepVolume,
  trackLabel,
} from "../player";

const key = (k: string, mods: Partial<KeyboardEvent> = {}) =>
  playerKeyAction({
    key: k,
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    ...mods,
  });

describe("the player's keys", () => {
  it("pause, seek, skip, volume, mute, fullscreen and escape", () => {
    expect(key(" ")).toEqual({ type: "togglePause" });
    expect(key("k")).toEqual({ type: "togglePause" });
    expect(key("MediaPlayPause")).toEqual({ type: "togglePause" });
    expect(key("ArrowLeft")).toEqual({ type: "seekBy", seconds: -5 });
    expect(key("ArrowRight")).toEqual({ type: "seekBy", seconds: 5 });
    expect(key("j")).toEqual({ type: "seekBy", seconds: -10 });
    expect(key("L", { shiftKey: true })).toEqual({ type: "seekBy", seconds: 10 });
    expect(key("s")).toEqual({ type: "seekBy", seconds: SKIP_SECONDS });
    expect(key("ArrowUp")).toEqual({ type: "volumeBy", step: 5 });
    expect(key("ArrowDown")).toEqual({ type: "volumeBy", step: -5 });
    expect(key("m")).toEqual({ type: "toggleMute" });
    expect(key("f")).toEqual({ type: "toggleFullscreen" });
    expect(key("Escape")).toEqual({ type: "escape" });
  });

  it("episodes, chapters, subtitle delay and speed", () => {
    expect(key("N", { shiftKey: true })).toEqual({ type: "episode", step: 1 });
    expect(key("P", { shiftKey: true })).toEqual({ type: "episode", step: -1 });
    expect(key("MediaTrackNext")).toEqual({ type: "episode", step: 1 });
    expect(key("n")).toBeNull();
    expect(key("PageDown")).toEqual({ type: "chapter", step: 1 });
    expect(key("PageUp")).toEqual({ type: "chapter", step: -1 });
    expect(key("z")).toEqual({ type: "subtitleDelayBy", seconds: -0.1 });
    expect(key("x")).toEqual({ type: "subtitleDelayBy", seconds: 0.1 });
    expect(key("]")).toEqual({ type: "speedStep", step: 1 });
    expect(key("[")).toEqual({ type: "speedStep", step: -1 });
    expect(key("Backspace")).toEqual({ type: "speedReset" });
  });

  it("leaves Alt+← to the back gesture, and keys with Ctrl or the Windows key to the app", () => {
    expect(key("ArrowLeft", { altKey: true })).toBeNull();
    expect(key("f", { ctrlKey: true })).toBeNull();
    expect(key(" ", { metaKey: true })).toBeNull();
    expect(key("q")).toBeNull();
  });
});

describe("the player's helpers", () => {
  it("formats the clock, with hours only past an hour", () => {
    expect(formatClock(0)).toBe("0:00");
    expect(formatClock(83.9)).toBe("1:23");
    expect(formatClock(3725)).toBe("1:02:05");
    expect(formatClock(null)).toBe("--:--");
    expect(formatClock(Number.NaN)).toBe("--:--");
  });

  it("finds the previous and next episode in the source's order", () => {
    const eps = makeEpisodes(4).map((e, i) => ({ ...e, sourceOrder: [3, 1, 4, 2][i] }));
    const second = eps.find((e) => e.sourceOrder === 2)!;
    const { previous, next } = adjacentEpisodes(eps, second.id);
    expect(previous?.sourceOrder).toBe(1);
    expect(next?.sourceOrder).toBe(3);
    const first = eps.find((e) => e.sourceOrder === 1)!;
    expect(adjacentEpisodes(eps, first.id).previous).toBeNull();
    expect(adjacentEpisodes(eps, -1)).toEqual({ previous: null, next: null });
  });

  it("labels tracks by title, language or number", () => {
    const t = { id: 2, type: "sub", selected: false, external: true };
    expect(trackLabel({ ...t, title: "English", lang: null })).toBe("English");
    expect(trackLabel({ ...t, title: "Signs", lang: "eng" })).toBe("Signs (eng)");
    expect(trackLabel({ ...t, title: null, lang: "jpn" })).toBe("jpn");
    expect(trackLabel({ ...t, title: " ", lang: null })).toBe("Track 2");
  });

  it("steps the speed through the menu's speeds, and the volume within 0 and 130", () => {
    expect(stepSpeed(1, 1)).toBe(1.25);
    expect(stepSpeed(1, -1)).toBe(0.75);
    expect(stepSpeed(1.1, 1)).toBe(1.25);
    expect(stepSpeed(2, 1)).toBe(2);
    expect(stepSpeed(0.5, -1)).toBe(0.5);
    expect(stepVolume(100, 5)).toBe(105);
    expect(stepVolume(128, 5)).toBe(130);
    expect(stepVolume(2, -5)).toBe(0);
    expect(stepVolume(null, -5)).toBe(95);
  });

  it("shows the subtitle delay with its sign", () => {
    expect(formatDelay(0)).toBe("0 s");
    expect(formatDelay(0.30000000000000004)).toBe("+0.3 s");
    expect(formatDelay(-1.2)).toBe("−1.2 s");
  });
});
