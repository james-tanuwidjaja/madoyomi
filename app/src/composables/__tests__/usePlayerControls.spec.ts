import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope, shallowRef, type EffectScope } from "vue";
import type { PlaybackControl, PlaybackSession } from "../../api/types";
import { makePlaybackSession } from "../../test/fixtures";

const ops = vi.hoisted(() => ({ playbackControl: vi.fn() }));
vi.mock("../../api/operations", () => ops);

import { usePlayerControls } from "../usePlayerControls";

/*
 * The player's controls against an mpv that answers when the test says so: they show what was asked at once, lose no
 * press, and end up at what mpv reports.
 */
let scope: EffectScope;
const session = shallowRef<PlaybackSession | null>(null);
/** The commands on their way, oldest first: call one to answer it. */
let answers: { ok: () => Promise<void>; fail: (why: string) => Promise<void> }[];

function make(over: Partial<PlaybackSession> = {}): PlaybackSession {
  return makePlaybackSession({
    id: "s1",
    positionSeconds: 100,
    durationSeconds: 1400,
    volume: 50,
    ...over,
  });
}
const report = (over: Partial<PlaybackSession>) => (session.value = { ...session.value!, ...over });
const sent = () => ops.playbackControl.mock.calls.map((c) => c[1] as PlaybackControl);

function setup() {
  scope = effectScope();
  return scope.run(() =>
    usePlayerControls(
      () => session.value,
      () => session.value,
    ),
  )!;
}

beforeEach(() => {
  vi.useFakeTimers();
  answers = [];
  session.value = make();
  ops.playbackControl.mockImplementation(
    () =>
      new Promise((resolve, reject) => {
        answers.push({
          // the backend's answer still has the state from before the command
          ok: async () => {
            resolve(make());
            await vi.advanceTimersByTimeAsync(0);
          },
          fail: async (why) => {
            reject(new Error(why));
            await vi.advanceTimersByTimeAsync(0);
          },
        });
      }),
  );
});

afterEach(() => {
  scope.stop();
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe("usePlayerControls", () => {
  it("shows a press at once, and the next one goes on from it", async () => {
    const c = setup();
    c.togglePause();
    expect(c.paused.value).toBe(true);
    expect(sent()).toEqual([{ pause: true }]);
    c.togglePause();
    expect(c.paused.value).toBe(false);
    c.togglePause();
    expect(c.paused.value).toBe(true);

    // one command at a time, then only the last state asked for
    expect(sent()).toHaveLength(1);
    await answers[0].ok();
    expect(sent()).toEqual([{ pause: true }, { pause: true }]);
    await answers[1].ok();
    expect(sent()).toHaveLength(2);
  });

  it("doesn't flicker when the answer or a late report still has the old state", async () => {
    const c = setup();
    c.togglePause();
    await answers[0].ok();
    expect(c.paused.value).toBe(true);
    report({ positionSeconds: 100.2 });
    expect(c.paused.value).toBe(true);
    report({ paused: true });
    await vi.advanceTimersByTimeAsync(500);
    expect(c.paused.value).toBe(true);

    // from here mpv's own changes show
    report({ paused: false });
    expect(c.paused.value).toBe(false);
  });

  it("goes back to what mpv says when it never does what was asked", async () => {
    const c = setup();
    c.toggleMute();
    await answers[0].ok();
    await vi.advanceTimersByTimeAsync(1500);
    expect(c.muted.value).toBe(true);
    await vi.advanceTimersByTimeAsync(600);
    expect(c.muted.value).toBe(false);
  });

  it("puts the control back and says why when the command fails", async () => {
    const c = setup();
    c.setSpeed(1.5);
    expect(c.speed.value).toBe(1.5);
    await answers[0].fail("mpv is gone");
    expect(c.speed.value).toBe(1);
    expect(c.error.value).toBe("mpv is gone");
    c.setSpeed(2);
    await answers[1].ok();
    expect(c.error.value).toBeNull();
  });

  it("sends a dragged volume as it goes, never more than one behind", async () => {
    const c = setup();
    for (let v = 51; v <= 70; v++) c.setVolume(v);
    expect(c.volume.value).toBe(70);
    expect(sent()).toEqual([{ volume: 51 }]);
    await answers[0].ok();
    expect(sent()).toEqual([{ volume: 51 }, { volume: 70 }]);
    c.setVolume(500);
    expect(c.volume.value).toBe(130);
  });

  it("unmutes when the volume is set", async () => {
    session.value = make({ muted: true });
    const c = setup();
    c.setVolume(60);
    expect(c.muted.value).toBe(false);
    await answers[0].ok();
    expect(Object.assign({}, ...sent())).toEqual({ mute: false, volume: 60 });
  });

  it("adds up jumps, and sends them as exact positions", async () => {
    const c = setup();
    c.seekBy(10);
    expect(c.position.value).toBe(110);
    c.seekBy(10);
    c.seekBy(10);
    expect(c.position.value).toBe(130);
    await answers[0].ok();
    expect(sent()).toEqual([{ seekTo: 110 }, { seekTo: 130 }]);
    // mpv reports the first jump: the clock stays on the last one
    report({ positionSeconds: 110 });
    expect(c.position.value).toBe(130);
    await answers[1].ok();
    report({ positionSeconds: 130.04 });
    expect(c.position.value).toBeCloseTo(130.04);
    // and moves on from there
    await vi.advanceTimersByTimeAsync(1000);
    expect(c.position.value).toBeCloseTo(131.04, 0);
  });

  it("stays within the video, and off a video whose position isn't known", async () => {
    const c = setup();
    c.seekBy(-500);
    expect(c.position.value).toBe(0);
    c.seekTo(9999);
    expect(c.position.value).toBe(1400);

    session.value = make({ id: "s2", positionSeconds: null });
    ops.playbackControl.mockClear();
    c.seekBy(10);
    c.stepChapter(1);
    expect(c.position.value).toBeNull();
    expect(sent()).toEqual([]);
  });

  it("says a jump is loading once it takes long", async () => {
    const c = setup();
    c.seekBy(85);
    expect(c.seeking.value).toBe(false);
    await answers[0].ok();
    await vi.advanceTimersByTimeAsync(1000);
    expect(c.seeking.value).toBe(true);
    expect(c.position.value).toBe(185);
    report({ positionSeconds: 185 });
    expect(c.seeking.value).toBe(false);
  });

  it("follows mpv when it plays on somewhere else", async () => {
    const c = setup();
    c.seekTo(800);
    await answers[0].ok();
    report({ positionSeconds: 100.9 });
    expect(c.position.value).toBe(800);
    await vi.advanceTimersByTimeAsync(1200);
    report({ positionSeconds: 102 });
    expect(c.position.value).toBe(102);
  });

  it("stops the clock with the press on Pause", async () => {
    const c = setup();
    await vi.advanceTimersByTimeAsync(500);
    c.togglePause();
    const at = c.position.value;
    expect(at).toBeCloseTo(100.5);
    await vi.advanceTimersByTimeAsync(1000);
    expect(c.position.value).toBe(at);
    report({ paused: true, positionSeconds: 100.6 });
    expect(c.position.value).toBe(100.6);
  });

  it("goes to chapters by their time", async () => {
    session.value = make({
      chapters: [
        { title: "Opening", timeSeconds: 0 },
        { title: "Part A", timeSeconds: 90 },
        { title: "Part B", timeSeconds: 700 },
      ],
    });
    const c = setup();
    expect(c.chapter.value).toBe(1);
    c.stepChapter(1);
    expect(c.chapter.value).toBe(2);
    expect(c.position.value).toBe(700);
    c.stepChapter(1);
    expect(c.position.value).toBe(700);
    c.stepChapter(-1);
    expect(c.position.value).toBe(90);
  });

  it("chooses and turns off subtitles", async () => {
    session.value = make({ subtitleTrackId: 1 });
    const c = setup();
    c.setSubtitleTrack(null);
    expect(c.subtitleTrackId.value).toBeNull();
    await answers[0].ok();
    c.setSubtitleTrack(2);
    expect(c.subtitleTrackId.value).toBe(2);
    expect(sent()).toEqual([{ subtitlesOff: true }, { subtitleTrack: 2 }]);
  });

  it("waits for mpv to connect", async () => {
    session.value = make({ volume: null, positionSeconds: null });
    const c = setup();
    c.togglePause();
    expect(c.paused.value).toBe(true);
    expect(sent()).toEqual([]);
    report({ volume: 50 });
    await vi.advanceTimersByTimeAsync(0);
    expect(sent()).toEqual([{ pause: true }]);
  });

  it("starts over with another session, and does nothing without one", async () => {
    const c = setup();
    c.togglePause();
    c.seekBy(10);
    session.value = make({ id: "s2", positionSeconds: 3 });
    expect(c.paused.value).toBe(false);
    expect(c.position.value).toBe(3);
    await answers[0].ok();
    expect(sent()).toEqual([{ pause: true }]);

    session.value = null;
    c.togglePause();
    c.setVolume(3);
    expect(sent()).toHaveLength(1);
  });
});
