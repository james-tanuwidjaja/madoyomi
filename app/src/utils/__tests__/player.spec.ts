import { describe, expect, it } from "vitest";
import { makeEpisodes } from "../../test/fixtures";
import {
  adjacentEpisodes,
  chapterAt,
  chapterStepTarget,
  fixedKeyAction,
  formatClock,
  formatDelay,
  PLAYER_SHORTCUTS,
  shortcutAction,
  SKIP_SECONDS,
  stepSpeed,
  stepVolume,
  trackLabel,
} from "../player";
import { reservedReason } from "../shortcuts";

describe("the player's keys", () => {
  it("gives every shortcut its own keys, that can be shortcuts", () => {
    const keys = PLAYER_SHORTCUTS.flatMap((s) => [...s.keys]);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys.filter((k) => reservedReason(k))).toEqual([]);
    expect(new Set(PLAYER_SHORTCUTS.map((s) => s.id)).size).toBe(PLAYER_SHORTCUTS.length);
  });

  it("knows what each shortcut does", () => {
    expect(shortcutAction("pause")).toEqual({ type: "togglePause" });
    expect(shortcutAction("back5")).toEqual({ type: "seekBy", seconds: -5 });
    expect(shortcutAction("forward10")).toEqual({ type: "seekBy", seconds: 10 });
    expect(shortcutAction("skip")).toEqual({ type: "seekBy", seconds: SKIP_SECONDS });
    expect(shortcutAction("subtitlesEarlier")).toEqual({ type: "subtitleDelayBy", seconds: -0.1 });
    expect(shortcutAction("nothing")).toBeNull();
  });

  it("keeps Esc and the media keys fixed", () => {
    expect(fixedKeyAction({ key: "Escape" })).toEqual({ type: "escape" });
    expect(fixedKeyAction({ key: "MediaPlayPause" })).toEqual({ type: "togglePause" });
    expect(fixedKeyAction({ key: "MediaTrackNext" })).toEqual({ type: "episode", step: 1 });
    expect(fixedKeyAction({ key: "MediaTrackPrevious" })).toEqual({ type: "episode", step: -1 });
    expect(fixedKeyAction({ key: "k" })).toBeNull();
  });
});

describe("the player's chapters", () => {
  const chapters = [0, 90, 700].map((timeSeconds) => ({ title: "", timeSeconds }));

  it("finds the one playing, also a frame before its start", () => {
    expect(chapterAt(chapters, 0)).toBe(0);
    expect(chapterAt(chapters, 89)).toBe(0);
    expect(chapterAt(chapters, 89.95)).toBe(1);
    expect(chapterAt(chapters, 5000)).toBe(2);
    expect(chapterAt([], 5)).toBeNull();
    expect(chapterAt(chapters, null)).toBeNull();
    expect(chapterAt([{ title: "", timeSeconds: 30 }], 5)).toBeNull();
  });

  it("steps to the next one, and back to the start of this one or to the one before", () => {
    expect(chapterStepTarget(chapters, 30, 1)).toBe(90);
    expect(chapterStepTarget(chapters, 800, 1)).toBeNull();
    expect(chapterStepTarget(chapters, 120, -1)).toBe(90);
    expect(chapterStepTarget(chapters, 92, -1)).toBe(0);
    expect(chapterStepTarget(chapters, 2, -1)).toBe(0);
    expect(chapterStepTarget([], 2, 1)).toBeNull();
    expect(chapterStepTarget([], 2, -1)).toBeNull();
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
