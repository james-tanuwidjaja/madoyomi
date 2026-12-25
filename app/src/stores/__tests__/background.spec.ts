import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { flushPromises } from "@vue/test-utils";

const shell = vi.hoisted(() => ({
  isTauri: vi.fn(() => true),
  invoke: vi.fn(),
  events: {} as Record<string, () => void>,
}));
vi.mock("@tauri-apps/api/core", () => ({ isTauri: shell.isTauri, invoke: shell.invoke }));
vi.mock("@tauri-apps/api/event", () => ({
  listen: async (event: string, cb: () => void) => {
    shell.events[event] = cb;
    return () => {};
  },
}));
const ops = vi.hoisted(() => ({ playbackControl: vi.fn() }));
vi.mock("../../api/operations", () => ops);

import type { PlaybackSession } from "../../api/types";
import { useBackgroundStore } from "../background";
import { usePlaybackStore } from "../playback";

const session = (over: Partial<PlaybackSession>) =>
  ({ id: "s1", window: "APP", paused: false, ...over }) as PlaybackSession;

beforeEach(() => {
  vi.clearAllMocks();
  shell.isTauri.mockReturnValue(true);
  shell.events = {};
  ops.playbackControl.mockResolvedValue(null);
  setActivePinia(createPinia());
});

describe("the background store", () => {
  it("opens the question when the shell asks, and sends the answer", async () => {
    const background = useBackgroundStore();
    await background.start();
    expect(background.asking).toBe(false);
    shell.events["close-asked"]!();
    expect(background.asking).toBe(true);
    await background.answer("quit");
    expect(background.asking).toBe(false);
    expect(shell.invoke.mock.calls).toEqual([["answer_close", { answer: "quit" }]]);
  });

  it("shows the answer in Settings when it is open", async () => {
    shell.invoke.mockResolvedValue({ keepRunning: false, startWithWindows: true });
    const background = useBackgroundStore();
    await background.loadSettings();
    shell.invoke.mockResolvedValue({ keepRunning: true, startWithWindows: true });
    await background.answer("background");
    expect(background.settings).toEqual({ keepRunning: true, startWithWindows: true });
  });

  it("pauses an episode in the window when it goes to the tray", async () => {
    await useBackgroundStore().start();
    const hide = shell.events["window-hidden"]!;
    hide();
    usePlaybackStore().session = session({ paused: true });
    hide();
    // a window of its own is still there to watch
    usePlaybackStore().session = session({ window: "SEPARATE" });
    hide();
    expect(ops.playbackControl).not.toHaveBeenCalled();

    usePlaybackStore().session = session({});
    hide();
    await flushPromises();
    expect(ops.playbackControl.mock.calls).toEqual([["s1", { pause: true }]]);
  });

  it("does nothing in a browser", async () => {
    shell.isTauri.mockReturnValue(false);
    await useBackgroundStore().start();
    expect(shell.events).toEqual({});
  });
});
