import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia, type Pinia } from "pinia";
import { flushPromises, type VueWrapper } from "@vue/test-utils";
import type { QueryClient } from "@tanstack/vue-query";
import { createMemoryHistory, createRouter, type Router } from "vue-router";
import { defineComponent, h } from "vue";

import { createQueryClient } from "../../api/realtime";
import type { PlaybackSession } from "../../api/types";
import { makeEpisodes, makePlaybackEvent, makePlaybackSession } from "../../test/fixtures";
import { useInAppPlayerStore } from "../../stores/inAppPlayer";
import { usePlaybackStore } from "../../stores/playback";
import { mountView, setBackendReady } from "../../test/mountView";

const shell = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock("@tauri-apps/api/core", () => ({ isTauri: () => false, invoke: shell.invoke }));

const ops = vi.hoisted(() => ({
  fetchEpisodes: vi.fn(),
  playbackControl: vi.fn(),
  movePlayback: vi.fn(),
  stopPlayback: vi.fn(),
}));
vi.mock("../../api/operations", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  ...ops,
}));

import PlayerView from "../PlayerView.vue";

/*
 * The player view (episodes in the Madoyomi window) against mocked operations: the controls as typed changes, the
 * keys, the menus, the previous and next episode, popping out, and when it goes back and what it stops.
 */
const Empty = defineComponent({ render: () => h("div") });

let pinia: Pinia;
let queryClient: QueryClient;
let router: Router;
let wrapper: VueWrapper;
let session: PlaybackSession;

const episodes = makeEpisodes(3);

function appSession(over: Partial<PlaybackSession> = {}): PlaybackSession {
  return makePlaybackSession({
    id: "s1",
    episodeId: episodes[1].id,
    animeId: 12,
    window: "APP",
    positionSeconds: 83,
    durationSeconds: 1440,
    chapters: [
      { title: "Opening", timeSeconds: 0 },
      { title: "Part A", timeSeconds: 90 },
    ],
    tracks: [
      { id: 1, type: "video", title: null, lang: null, selected: true, external: false },
      { id: 1, type: "audio", title: null, lang: "jpn", selected: true, external: false },
      { id: 2, type: "audio", title: "English", lang: null, selected: false, external: true },
      { id: 1, type: "sub", title: "English", lang: null, selected: true, external: true },
    ],
    subtitleTrackId: 1,
    audioTrackId: 1,
    ...over,
  });
}

async function mountPlayer() {
  router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/anime/:id", component: Empty },
      { path: "/anime/:id/watch", name: "watch", component: Empty },
      { path: "/:any(.*)*", component: Empty },
    ],
  });
  await router.push("/anime/12");
  await router.push("/anime/12/watch");
  wrapper = mountView(PlayerView, { pinia, queryClient, router }, { id: 12 });
  await flushPromises();
}

const find = (sel: string) => document.body.querySelector<HTMLElement>(sel);
async function click(sel: string) {
  find(sel)!.click();
  await flushPromises();
}
async function press(key: string, mods: KeyboardEventInit = {}) {
  window.dispatchEvent(new KeyboardEvent("keydown", { key, cancelable: true, ...mods }));
  await flushPromises();
}

beforeEach(() => {
  pinia = createPinia();
  setActivePinia(pinia);
  queryClient = createQueryClient();
  setBackendReady();
  session = appSession();
  usePlaybackStore().started(session);
  ops.fetchEpisodes.mockResolvedValue(episodes);
  ops.playbackControl.mockImplementation(async () => session);
  ops.stopPlayback.mockResolvedValue(null);
  ops.movePlayback.mockImplementation(async () => appSession({ id: "s2", window: "SEPARATE" }));
});

afterEach(() => {
  wrapper?.unmount();
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe("PlayerView", () => {
  it("shows the session over a transparent page, and the video window while it is open", async () => {
    await mountPlayer();
    expect(find('[data-testid="player-title"]')!.textContent).toBe(
      "Harbor of Small Stars - Episode 1",
    );
    expect(find('[data-testid="player-time"]')!.textContent).toContain("1:23 / 24:00");
    expect(document.documentElement.classList.contains("player-active")).toBe(true);
    expect(useInAppPlayerStore().active).toBe(true);
    // two chapter marks on the seek bar
    expect(document.body.querySelectorAll(".seek .mark")).toHaveLength(2);

    wrapper.unmount();
    expect(document.documentElement.classList.contains("player-active")).toBe(false);
    expect(useInAppPlayerStore().active).toBe(false);
  });

  it("sends the buttons and the keys as typed changes for its session", async () => {
    await mountPlayer();
    await click('[data-action="player-pause"]');
    expect(ops.playbackControl).toHaveBeenLastCalledWith("s1", { pause: true });
    await click('[data-action="player-forward"]');
    expect(ops.playbackControl).toHaveBeenLastCalledWith("s1", { seekBy: 10 });
    await click('[data-action="player-skip"]');
    expect(ops.playbackControl).toHaveBeenLastCalledWith("s1", { seekBy: 85 });
    await click('[data-action="player-mute"]');
    expect(ops.playbackControl).toHaveBeenLastCalledWith("s1", { mute: true });

    await press(" ");
    expect(ops.playbackControl).toHaveBeenLastCalledWith("s1", { pause: true });
    await press("ArrowLeft");
    expect(ops.playbackControl).toHaveBeenLastCalledWith("s1", { seekBy: -5 });
    await press("PageDown");
    expect(ops.playbackControl).toHaveBeenLastCalledWith("s1", { chapterStep: 1 });
    await press("x");
    expect(ops.playbackControl).toHaveBeenLastCalledWith("s1", { subtitleDelay: 0.1 });
    await press("]");
    expect(ops.playbackControl).toHaveBeenLastCalledWith("s1", { speed: 1.25 });

    // Alt+← is the app's back gesture, not a seek
    ops.playbackControl.mockClear();
    await press("ArrowLeft", { altKey: true });
    expect(ops.playbackControl).not.toHaveBeenCalled();
  });

  it("sends the volume at most every 100 ms, the last value set", async () => {
    vi.useFakeTimers();
    await mountPlayer();
    await press("ArrowUp");
    await press("ArrowUp");
    expect(ops.playbackControl).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(150);
    expect(ops.playbackControl).toHaveBeenCalledTimes(1);
    expect(ops.playbackControl).toHaveBeenLastCalledWith("s1", { volume: 110 });
  });

  it("chooses tracks, the speed and a chapter from its menus", async () => {
    await mountPlayer();
    await click('[data-action="player-subtitles"]');
    const subs = [
      ...document.body.querySelectorAll(
        '[data-testid="player-subtitles-menu"] [role="menuitemradio"]',
      ),
    ];
    expect(subs.map((b) => b.textContent?.trim())).toEqual(["Off", "English"]);
    (subs[0] as HTMLElement).click();
    await flushPromises();
    expect(ops.playbackControl).toHaveBeenLastCalledWith("s1", { subtitlesOff: true });

    await click('[data-action="player-audio"]');
    const audio = [...document.body.querySelectorAll('[data-testid="player-audio-menu"] button')];
    expect(audio.map((b) => b.textContent?.trim())).toEqual(["jpn", "English"]);
    (audio[1] as HTMLElement).click();
    await flushPromises();
    expect(ops.playbackControl).toHaveBeenLastCalledWith("s1", { audioTrack: 2 });

    await click('[data-action="player-speed"]');
    const speeds = [...document.body.querySelectorAll('[data-testid="player-speed-menu"] button')];
    (speeds.find((b) => b.textContent?.trim() === "1.5×") as HTMLElement).click();
    await flushPromises();
    expect(ops.playbackControl).toHaveBeenLastCalledWith("s1", { speed: 1.5 });

    await click('[data-action="player-chapters"]');
    const chapters = [
      ...document.body.querySelectorAll('[data-testid="player-chapters-menu"] button'),
    ];
    (chapters[1] as HTMLElement).click();
    await flushPromises();
    expect(ops.playbackControl).toHaveBeenLastCalledWith("s1", { chapter: 1 });
  });

  it("asks the details page for the previous and next episode", async () => {
    await mountPlayer();
    const player = useInAppPlayerStore();
    await click('[data-action="player-next"]');
    expect(player.request).toEqual({ episodeId: episodes[2].id });
    player.request = null;
    await press("P", { shiftKey: true });
    expect(player.request).toEqual({ episodeId: episodes[0].id });
  });

  it("goes back when its session is over, and stays while the next episode is offered", async () => {
    await mountPlayer();
    const playback = usePlaybackStore();
    const player = useInAppPlayerStore();
    player.upNext = true;
    playback.apply(makePlaybackEvent("ENDED", { session, nextEpisodeId: episodes[2].id }));
    playback.apply(makePlaybackEvent("CLOSED", { session }));
    await flushPromises();
    expect(router.currentRoute.value.path).toBe("/anime/12/watch");

    // the next episode plays here
    playback.started(appSession({ id: "s3", episodeId: episodes[2].id }));
    player.upNext = false;
    await flushPromises();
    expect(router.currentRoute.value.path).toBe("/anime/12/watch");

    // it ends with nothing offered: back
    playback.apply(makePlaybackEvent("CLOSED", { session: appSession({ id: "s3" }) }));
    await flushPromises();
    expect(router.currentRoute.value.path).toBe("/anime/12");
  });

  it("waits for the new session of a moved one, and makes room for the picker", async () => {
    await mountPlayer();
    const playback = usePlaybackStore();
    playback.apply(makePlaybackEvent("CLOSED", { session, reason: "moved" }));
    await flushPromises();
    expect(router.currentRoute.value.path).toBe("/anime/12/watch");
    playback.started(appSession({ id: "s4" }));
    await flushPromises();
    expect(find('[data-action="player-pause"]')!.hasAttribute("disabled")).toBe(false);

    useInAppPlayerStore().pickerOpen = true;
    await flushPromises();
    expect(router.currentRoute.value.path).toBe("/anime/12");
  });

  it("pops out to a separate window, goes back and stops nothing", async () => {
    await mountPlayer();
    await click('[data-action="player-pop-out"]');
    expect(ops.movePlayback).toHaveBeenCalledWith("s1", "SEPARATE");
    // the backend's CLOSED for the old session follows the answer
    usePlaybackStore().apply(makePlaybackEvent("CLOSED", { session, reason: "moved" }));
    await flushPromises();
    expect(router.currentRoute.value.path).toBe("/anime/12");
    wrapper.unmount();
    expect(ops.stopPlayback).not.toHaveBeenCalled();
  });

  it("stops its own session when it is left", async () => {
    await mountPlayer();
    await router.push("/library");
    wrapper.unmount();
    expect(ops.stopPlayback).toHaveBeenCalledWith("s1");
  });
});
