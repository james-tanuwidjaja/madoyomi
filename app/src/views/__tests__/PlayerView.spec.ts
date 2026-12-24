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
import { usePlayerPrefsStore } from "../../stores/playerPrefs";
import { useShortcutsStore } from "../../stores/shortcuts";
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
  localStorage.clear();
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
    // the next ones go on from what was asked, whatever mpv has reported
    await click('[data-action="player-forward"]');
    expect(ops.playbackControl).toHaveBeenLastCalledWith("s1", { seekTo: 93 });
    await click('[data-action="player-skip"]');
    expect(ops.playbackControl).toHaveBeenLastCalledWith("s1", { seekTo: 178 });
    await click('[data-action="player-mute"]');
    expect(ops.playbackControl).toHaveBeenLastCalledWith("s1", { mute: true });

    await press(" ");
    expect(ops.playbackControl).toHaveBeenLastCalledWith("s1", { pause: false });
    await press("ArrowLeft");
    expect(ops.playbackControl).toHaveBeenLastCalledWith("s1", { seekTo: 173 });
    await press("PageUp");
    expect(ops.playbackControl).toHaveBeenLastCalledWith("s1", { seekTo: 90 });
    await press("x");
    expect(ops.playbackControl).toHaveBeenLastCalledWith("s1", { subtitleDelay: 0.1 });
    await press("]");
    expect(ops.playbackControl).toHaveBeenLastCalledWith("s1", { speed: 1.25 });
    await press("ArrowUp");
    await press("ArrowUp");
    expect(ops.playbackControl).toHaveBeenLastCalledWith("s1", { volume: 110 });

    // Alt+Left is the app's back gesture, not a seek
    ops.playbackControl.mockClear();
    await press("ArrowLeft", { altKey: true });
    expect(ops.playbackControl).not.toHaveBeenCalled();
  });

  it("uses the keys set in Settings, and names them on the buttons", async () => {
    await mountPlayer();
    const pause = () => find('[data-action="player-pause"]')!;
    expect(pause().title).toBe("Pause (Space or K)");
    useShortcutsStore().setKeys("player", "pause", ["Q"]);
    await flushPromises();
    expect(pause().title).toBe("Pause (Q)");
    await press(" ");
    expect(ops.playbackControl).not.toHaveBeenCalled();
    await press("q");
    expect(ops.playbackControl).toHaveBeenLastCalledWith("s1", { pause: true });
    // the media key stays what it is
    await press("MediaPlayPause");
    expect(ops.playbackControl).toHaveBeenLastCalledWith("s1", { pause: false });
  });

  it("pauses with a click on the picture at once; one with a menu open only closes it", async () => {
    await mountPlayer();
    const picture = '[data-testid="player-picture"]';
    await click('[data-action="player-speed"]');
    await click(picture);
    expect(find('[data-testid="player-speed-menu"]')).toBeNull();
    expect(ops.playbackControl).not.toHaveBeenCalled();
    find(picture)!.click();
    expect(ops.playbackControl).toHaveBeenCalledWith("s1", { pause: true });
  });

  it("leaves a focused slider its arrows, and takes the other keys", async () => {
    await mountPlayer();
    const slider = find('[data-testid="player-volume"]')!;
    const key = async (k: string) => {
      slider.dispatchEvent(
        new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true }),
      );
      await flushPromises();
    };
    await key("ArrowLeft");
    expect(ops.playbackControl).not.toHaveBeenCalled();
    await key(" ");
    expect(ops.playbackControl).toHaveBeenLastCalledWith("s1", { pause: true });
  });

  it("hides the controls over the picture at rest, and never the classic bar", async () => {
    vi.useFakeTimers();
    await mountPlayer();
    const layer = () => find('[data-testid="player"]')!.classList;
    expect(layer().contains("over")).toBe(true);
    await vi.advanceTimersByTimeAsync(3100);
    expect(layer().contains("hide-controls")).toBe(true);
    await press("m");
    expect(layer().contains("hide-controls")).toBe(false);

    // paused: they stay
    const report = (paused: boolean) =>
      usePlaybackStore().apply(
        makePlaybackEvent("STATE", { session: appSession({ paused, positionSeconds: 90 }) }),
      );
    await press(" ");
    report(true);
    await vi.advanceTimersByTimeAsync(3100);
    expect(layer().contains("hide-controls")).toBe(false);
    await press(" ");
    report(false);

    usePlayerPrefsStore().look = "classic";
    await vi.advanceTimersByTimeAsync(3100);
    expect(layer().contains("classic")).toBe(true);
    expect(layer().contains("hide-controls")).toBe(false);
  });

  it("has the classic look: the times beside the seek bar, and Stop, which goes back", async () => {
    usePlayerPrefsStore().look = "classic";
    await mountPlayer();
    expect(find('[data-testid="player-time"]')!.textContent).toBe("1:23");
    expect(find('[data-testid="player-duration"]')!.textContent).toBe("24:00");
    expect(find('[data-testid="player-volume-value"]')!.textContent).toBe("100%");
    await click('[data-action="player-stop"]');
    expect(router.currentRoute.value.path).toBe("/anime/12");
  });

  it("changes the look and auto-play from its settings menu", async () => {
    await mountPlayer();
    expect(find('[data-action="player-stop"]')).toBeNull();
    await click('[data-action="player-settings"]');
    const menu = '[data-testid="player-settings-menu"]';
    await click(`${menu} input[type="checkbox"]`);
    expect(usePlayerPrefsStore().autoPlayNext).toBe(false);
    await click(`${menu} [data-look="classic"]`);
    expect(find(menu)).toBeNull();
    expect(usePlayerPrefsStore().look).toBe("classic");
    expect(find('[data-action="player-stop"]')).not.toBeNull();
  });

  it("opens the shortcuts from its settings menu, and Back skips the player", async () => {
    await mountPlayer();
    await click('[data-action="player-settings"]');
    await click('[data-testid="player-settings-menu"] a[href="/settings#settings-shortcuts"]');
    expect(router.currentRoute.value.fullPath).toBe("/settings#settings-shortcuts");
    router.back();
    await flushPromises();
    expect(router.currentRoute.value.path).toBe("/anime/12");
  });

  it("plays another episode from its list, in the source's order", async () => {
    await mountPlayer();
    await click('[data-action="player-episodes"]');
    const items = [
      ...document.body.querySelectorAll<HTMLElement>('[data-testid="player-episodes-menu"] button'),
    ];
    const order = [...episodes].sort((a, b) => a.sourceOrder - b.sourceOrder);
    expect(items.map((b) => b.textContent?.trim())).toEqual(order.map((e) => e.name));
    const on = items.findIndex((b) => b.getAttribute("aria-checked") === "true");
    expect(order[on].id).toBe(session.episodeId);
    items[order.findIndex((e) => e.id === episodes[2].id)].click();
    expect(useInAppPlayerStore().request).toEqual({ episodeId: episodes[2].id });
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
    (speeds.find((b) => b.textContent?.trim() === "1.5\u00d7") as HTMLElement).click();
    await flushPromises();
    expect(ops.playbackControl).toHaveBeenLastCalledWith("s1", { speed: 1.5 });

    await click('[data-action="player-chapters"]');
    const chapters = [
      ...document.body.querySelectorAll('[data-testid="player-chapters-menu"] button'),
    ];
    (chapters[1] as HTMLElement).click();
    await flushPromises();
    expect(ops.playbackControl).toHaveBeenLastCalledWith("s1", { seekTo: 90 });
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
