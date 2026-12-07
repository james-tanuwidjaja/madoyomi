<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { movePlayback, playbackControl, stopPlayback } from "../api/operations";
import type { PlaybackControl, PlaybackSession } from "../api/types";
import { useBack } from "../composables/useBack";
import { useEpisodes } from "../composables/useEntries";
import { useFullscreen } from "../composables/useFullscreen";
import { useInAppPlayerStore } from "../stores/inAppPlayer";
import { usePlaybackStore } from "../stores/playback";
import {
  adjacentEpisodes,
  CONTROLS_HIDE_MS,
  formatClock,
  formatDelay,
  playerKeyAction,
  SEEK_LARGE,
  SKIP_SECONDS,
  SPEEDS,
  stepSpeed,
  stepVolume,
  SUB_DELAY_STEP,
  trackLabel,
  MAX_VOLUME,
  type PlayerAction,
} from "../utils/player";
import PlayerIcon from "../components/PlayerIcon.vue";

/*
 * The player view: episodes in the Madoyomi window (`/anime/:id/watch`, a child of the anime's details page, which
 * stays mounted under it with its next-episode offer and video picker). mpv draws into the shell's video window
 * (src-tauri/src/video_host.rs), under the page: this view shows that window, makes the page transparent, and draws
 * the controls over the picture, which reach mpv through the backend (`playbackControl`, typed changes only). The
 * backend owns the session as before: progress, the watched mark, retries and the next episode don't change.
 *
 * It shows the anime's session that plays in the app's window. It goes back (to the details page, or where the
 * episode was played from) when that session is over, unless the details page offers the next episode or the
 * episode plays on in a new session (a retry, a move); when the picker opens; and when the episode moves to a
 * separate window ("Pop out"). Leaving it (back, the mouse's back button, Alt+←, another page, the app closing)
 * stops its session.
 *
 * Keys (utils/player.ts): Space/K, ←/→, J/L, S (skip 85 s), ↑/↓, M, F, Esc, Shift+N/P, Page Up/Down, Z/X, [ ],
 * Backspace, the media keys. A click on the picture pauses, a double-click toggles fullscreen, the wheel sets the
 * volume. The controls and the cursor hide after 3 s without the mouse or a key while it plays.
 */
const props = defineProps<{ id: number }>();

const playback = usePlaybackStore();
const inAppPlayer = useInAppPlayerStore();
const fullscreen = useFullscreen();
const { back } = useBack();
const episodes = useEpisodes(() => props.id);

/** The anime's session that plays in the app's window, while it runs. */
const current = computed<PlaybackSession | null>(() => {
  const s = playback.session;
  return s && s.animeId === props.id && s.window === "APP" && s.state === "RUNNING" ? s : null;
});
/** The session this view shows (the last one it had): what leaving stops. */
const shownId = ref<string | null>(current.value?.id ?? null);
const shown = ref<PlaybackSession | null>(current.value);
/** Its CLOSED came, and nothing plays on. */
const over = ref(false);
let moveTimer: ReturnType<typeof setTimeout> | null = null;
let leaving = false;

watch(current, (s) => {
  if (!s) return;
  shownId.value = s.id;
  shown.value = s;
  over.value = false;
  if (moveTimer) clearTimeout(moveTimer);
  moveTimer = null;
});

watch(
  () => playback.closed,
  (event) => {
    if (!event || event.session.id !== shownId.value) return;
    if (event.reason === "moved") {
      // a new session follows (the other window, or a separate one when this one couldn't show the picture)
      moveTimer = setTimeout(() => (over.value = true), 20_000);
      return;
    }
    over.value = true;
  },
);

/** The episode plays in a separate window now (popped out, or the app's window couldn't show it). */
const movedOut = computed(() => {
  const s = playback.session;
  return s !== null && s.animeId === props.id && s.window === "SEPARATE" && s.state === "RUNNING";
});

const shouldLeave = computed(
  () =>
    inAppPlayer.pickerOpen ||
    movedOut.value ||
    (over.value && current.value === null && !inAppPlayer.upNext),
);
watch(shouldLeave, (v) => {
  if (v) leave();
});

function leave() {
  if (leaving) return;
  leaving = true;
  back(`/anime/${props.id}`);
}

// Nothing to show when it opens (a reload, an old history entry): back after a moment.
let emptyTimer: ReturnType<typeof setTimeout> | null = null;

onMounted(() => {
  inAppPlayer.active = true;
  document.documentElement.classList.add("player-active");
  if (isTauri()) {
    invoke("set_video_host", { visible: true }).catch((e) => console.warn("video window:", e));
  }
  window.addEventListener("keydown", onKey);
  if (!current.value) {
    emptyTimer = setTimeout(() => {
      if (!current.value && !inAppPlayer.upNext) leave();
    }, 3000);
  }
  wake();
});

onBeforeUnmount(() => {
  leaving = true;
  inAppPlayer.active = false;
  document.documentElement.classList.remove("player-active");
  if (isTauri()) {
    invoke("set_video_host", { visible: false }).catch((e) => console.warn("video window:", e));
  }
  window.removeEventListener("keydown", onKey);
  for (const t of [moveTimer, emptyTimer, hideTimer, volumeTimer]) if (t) clearTimeout(t);
  clearInterval(ticker);
  // leaving stops this view's session (never one that replaced it, nor one moved to a separate window)
  const id = shownId.value;
  if (id && current.value?.id === id) void stopPlayback(id).catch(() => null);
});

// ---------------------------------------------------------------------------------------------------------------
// The position: mpv reports it about once a second; between reports it moves with the clock while playing.

const now = ref(Date.now());
const ticker = setInterval(() => (now.value = Date.now()), 250);
let reportedAt = Date.now();
watch(
  () => [shown.value?.positionSeconds, shown.value?.paused] as const,
  () => (reportedAt = Date.now()),
);

const duration = computed(() => shown.value?.durationSeconds ?? null);
const position = computed(() => {
  const s = shown.value;
  if (!s || s.positionSeconds == null) return null;
  if (s.paused || s.buffering || !current.value) return s.positionSeconds;
  const moved = ((now.value - reportedAt) / 1000) * s.speed;
  const at = s.positionSeconds + Math.min(Math.max(moved, 0), 2);
  return duration.value ? Math.min(at, duration.value) : at;
});

// ---------------------------------------------------------------------------------------------------------------
// The controls

const error = ref<string | null>(null);

async function send(control: PlaybackControl) {
  const id = current.value?.id;
  if (!id) return;
  try {
    error.value = null;
    const session = await playbackControl(id, control);
    playback.apply({
      type: "STATE",
      session,
      nextEpisodeId: null,
      reason: null,
      message: null,
      httpStatus: null,
      retried: false,
      failedVideo: null,
      nextVideo: null,
    });
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  }
}

const paused = computed(() => shown.value?.paused ?? false);
const togglePause = () => send({ pause: !paused.value });
const seekBy = (seconds: number) => send({ seekBy: seconds });
const seekTo = (seconds: number) => send({ seekTo: Math.max(0, seconds) });

// The volume: the slider shows what it is set to at once, and sends at most every 100 ms.
const volumeDraft = ref<number | null>(null);
const volume = computed(() => volumeDraft.value ?? shown.value?.volume ?? 100);
const muted = computed(() => shown.value?.muted ?? false);
let volumeTimer: ReturnType<typeof setTimeout> | null = null;
function setVolume(value: number) {
  volumeDraft.value = Math.min(MAX_VOLUME, Math.max(0, Math.round(value)));
  if (volumeTimer) return;
  volumeTimer = setTimeout(async () => {
    volumeTimer = null;
    const v = volumeDraft.value;
    if (v === null) return;
    await send({ volume: v, ...(muted.value && v > 0 ? { mute: false } : {}) });
    if (volumeDraft.value === v) volumeDraft.value = null;
  }, 100);
}
const toggleMute = () => send({ mute: !muted.value });

const speed = computed(() => shown.value?.speed ?? 1);
const setSpeed = (s: number) => send({ speed: s });
const subtitleDelay = computed(() => shown.value?.subtitleDelay ?? 0);
const setSubtitleDelay = (s: number) => send({ subtitleDelay: Math.round(s * 10) / 10 });

const subtitleTracks = computed(() => (shown.value?.tracks ?? []).filter((t) => t.type === "sub"));
const audioTracks = computed(() => (shown.value?.tracks ?? []).filter((t) => t.type === "audio"));
const chapters = computed(() => shown.value?.chapters ?? []);

const adjacent = computed(() => {
  const s = shown.value;
  return s
    ? adjacentEpisodes(episodes.data.value ?? [], s.episodeId)
    : { previous: null, next: null };
});
function playEpisode(step: 1 | -1) {
  const target = step > 0 ? adjacent.value.next : adjacent.value.previous;
  if (target) inAppPlayer.play(target.id);
}

const popping = ref(false);
async function popOut() {
  const id = current.value?.id;
  if (!id || popping.value) return;
  popping.value = true;
  try {
    const session = await movePlayback(id, "SEPARATE");
    playback.started(session);
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  } finally {
    popping.value = false;
  }
}

// ---------------------------------------------------------------------------------------------------------------
// The seek bar: a drag previews, the release seeks.

const bar = ref<HTMLElement | null>(null);
const dragAt = ref<number | null>(null);
const hoverAt = ref<number | null>(null);

function fractionOf(e: PointerEvent): number {
  const r = bar.value?.getBoundingClientRect();
  if (!r || r.width === 0) return 0;
  return Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
}
function onBarDown(e: PointerEvent) {
  if (!duration.value) return;
  (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  dragAt.value = fractionOf(e) * duration.value;
}
function onBarMove(e: PointerEvent) {
  if (!duration.value) return;
  const at = fractionOf(e) * duration.value;
  hoverAt.value = at;
  if (dragAt.value !== null) dragAt.value = at;
}
function onBarUp() {
  const at = dragAt.value;
  dragAt.value = null;
  if (at !== null) void seekTo(at);
}
const shownPosition = computed(() => dragAt.value ?? position.value);
const percent = (seconds: number | null) =>
  seconds != null && duration.value ? `${Math.min(100, (seconds / duration.value) * 100)}%` : "0%";

// ---------------------------------------------------------------------------------------------------------------
// Menus, auto-hide, keys and the mouse

type Menu = "speed" | "subtitles" | "audio" | "chapters";
const menu = ref<Menu | null>(null);
const toggleMenu = (m: Menu) => (menu.value = menu.value === m ? null : m);

const idle = ref(false);
let hideTimer: ReturnType<typeof setTimeout> | null = null;
function wake() {
  idle.value = false;
  if (hideTimer) clearTimeout(hideTimer);
  hideTimer = setTimeout(() => (idle.value = true), CONTROLS_HIDE_MS);
}
const controlsHidden = computed(
  () =>
    idle.value &&
    !paused.value &&
    menu.value === null &&
    dragAt.value === null &&
    current.value !== null &&
    error.value === null,
);

function run(action: PlayerAction) {
  switch (action.type) {
    case "togglePause":
      return void togglePause();
    case "seekBy":
      return void seekBy(action.seconds);
    case "volumeBy":
      return setVolume(stepVolume(volume.value, action.step));
    case "toggleMute":
      return void toggleMute();
    case "toggleFullscreen":
      return void fullscreen.toggle();
    case "escape":
      if (menu.value) menu.value = null;
      else if (fullscreen.active.value) void fullscreen.exit();
      return;
    case "episode":
      return playEpisode(action.step);
    case "chapter":
      return void send({ chapterStep: action.step });
    case "subtitleDelayBy":
      return void setSubtitleDelay(subtitleDelay.value + action.seconds);
    case "speedStep":
      return void setSpeed(stepSpeed(speed.value, action.step));
    case "speedReset":
      return void setSpeed(1);
  }
}

function onKey(e: KeyboardEvent) {
  // held keys repeat only for seeking
  if (e.defaultPrevented || (e.repeat && e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return;
  const target = e.target as HTMLElement | null;
  if (
    target &&
    (target.tagName === "INPUT" || target.tagName === "SELECT" || target.tagName === "TEXTAREA")
  ) {
    if (e.key !== "Escape") return;
  }
  const action = playerKeyAction(e);
  if (!action) return;
  e.preventDefault();
  wake();
  run(action);
}

let clickTimer: ReturnType<typeof setTimeout> | null = null;
function onPictureClick() {
  if (menu.value) {
    menu.value = null;
    return;
  }
  // a double-click is fullscreen, not two pauses
  if (clickTimer) return;
  clickTimer = setTimeout(() => {
    clickTimer = null;
    void togglePause();
  }, 220);
}
function onPictureDoubleClick() {
  if (clickTimer) clearTimeout(clickTimer);
  clickTimer = null;
  void fullscreen.toggle();
}
function onWheel(e: WheelEvent) {
  if (e.deltaY === 0) return;
  e.preventDefault();
  setVolume(stepVolume(volume.value, e.deltaY < 0 ? 5 : -5));
}

const title = computed(() => shown.value?.title ?? "");
</script>

<template>
  <Teleport to="body">
    <div
      class="player-layer"
      :class="{ 'hide-controls': controlsHidden }"
      data-testid="player"
      @pointermove="wake"
      @pointerdown="wake"
    >
      <div
        class="picture"
        data-testid="player-picture"
        @click="onPictureClick"
        @dblclick="onPictureDoubleClick"
        @wheel="onWheel"
      >
        <div
          v-if="shown?.buffering || (current && shown?.positionSeconds == null)"
          class="spinner"
          data-testid="player-buffering"
          aria-label="Loading"
        />
        <p v-if="!current && playback.retrying" class="status" data-testid="player-retrying">
          Fetching the video again…
        </p>
      </div>

      <header class="top controls">
        <button
          type="button"
          class="icon-btn"
          title="Back"
          aria-label="Back"
          data-action="player-back"
          @click="leave()"
        >
          <PlayerIcon name="back" />
        </button>
        <h1 class="title" data-testid="player-title">{{ title }}</h1>
        <button
          v-if="current"
          type="button"
          class="icon-btn"
          title="Pop out to a separate mpv window"
          aria-label="Pop out to a separate mpv window"
          data-action="player-pop-out"
          :disabled="popping"
          @click="popOut()"
        >
          <PlayerIcon name="popout" />
        </button>
      </header>

      <p v-if="error" class="error" role="alert" data-testid="player-error">{{ error }}</p>

      <footer class="bottom controls">
        <div
          ref="bar"
          class="seek"
          role="slider"
          aria-label="Position"
          :aria-valuemin="0"
          :aria-valuemax="duration ?? 0"
          :aria-valuenow="Math.floor(shownPosition ?? 0)"
          :aria-valuetext="`${formatClock(shownPosition)} of ${formatClock(duration)}`"
          data-testid="player-seek"
          @pointerdown="onBarDown"
          @pointermove="onBarMove"
          @pointerup="onBarUp"
          @pointerleave="hoverAt = null"
        >
          <div class="track"><div class="fill" :style="{ width: percent(shownPosition) }" /></div>
          <span
            v-for="(c, i) in chapters"
            :key="i"
            class="mark"
            :style="{ left: percent(c.timeSeconds) }"
            :title="c.title"
          />
          <span v-if="hoverAt !== null" class="hover" :style="{ left: percent(hoverAt) }">{{
            formatClock(hoverAt)
          }}</span>
        </div>

        <div class="row">
          <button
            type="button"
            class="icon-btn"
            title="Previous episode (Shift+P)"
            aria-label="Previous episode"
            data-action="player-previous"
            :disabled="!adjacent.previous"
            @click="playEpisode(-1)"
          >
            <PlayerIcon name="previous" />
          </button>
          <button
            type="button"
            class="icon-btn"
            :title="paused ? 'Play (Space)' : 'Pause (Space)'"
            :aria-label="paused ? 'Play' : 'Pause'"
            data-action="player-pause"
            :disabled="!current"
            @click="togglePause()"
          >
            <PlayerIcon :name="paused ? 'play' : 'pause'" />
          </button>
          <button
            type="button"
            class="icon-btn"
            :title="`Back ${SEEK_LARGE} s (J)`"
            :aria-label="`Back ${SEEK_LARGE} seconds`"
            data-action="player-replay"
            :disabled="!current"
            @click="seekBy(-SEEK_LARGE)"
          >
            <PlayerIcon name="replay10" />
          </button>
          <button
            type="button"
            class="icon-btn"
            :title="`Forward ${SEEK_LARGE} s (L)`"
            :aria-label="`Forward ${SEEK_LARGE} seconds`"
            data-action="player-forward"
            :disabled="!current"
            @click="seekBy(SEEK_LARGE)"
          >
            <PlayerIcon name="forward10" />
          </button>
          <button
            type="button"
            class="icon-btn"
            title="Next episode (Shift+N)"
            aria-label="Next episode"
            data-action="player-next"
            :disabled="!adjacent.next"
            @click="playEpisode(1)"
          >
            <PlayerIcon name="next" />
          </button>
          <span class="time" data-testid="player-time"
            >{{ formatClock(shownPosition) }} / {{ formatClock(duration) }}</span
          >
          <button
            type="button"
            class="text-btn"
            :title="`Skip ${SKIP_SECONDS} s (S)`"
            data-action="player-skip"
            :disabled="!current"
            @click="seekBy(SKIP_SECONDS)"
          >
            +{{ SKIP_SECONDS }} s
          </button>

          <span class="spacer" />

          <button
            type="button"
            class="icon-btn"
            :title="muted ? 'Unmute (M)' : 'Mute (M)'"
            :aria-label="muted ? 'Unmute' : 'Mute'"
            data-action="player-mute"
            :disabled="!current"
            @click="toggleMute()"
          >
            <PlayerIcon :name="muted || volume === 0 ? 'muted' : 'volume'" />
          </button>
          <input
            class="volume"
            type="range"
            min="0"
            :max="MAX_VOLUME"
            step="1"
            :value="volume"
            aria-label="Volume"
            data-testid="player-volume"
            :disabled="!current"
            @input="setVolume(Number(($event.target as HTMLInputElement).value))"
          />
          <span class="volume-value">{{ Math.round(volume) }}</span>

          <div class="menu-anchor">
            <button
              type="button"
              class="text-btn"
              title="Speed ([ and ])"
              data-action="player-speed"
              :disabled="!current"
              @click="toggleMenu('speed')"
            >
              {{ speed }}×
            </button>
            <div v-if="menu === 'speed'" class="menu" role="menu" data-testid="player-speed-menu">
              <button
                v-for="s in SPEEDS"
                :key="s"
                type="button"
                role="menuitemradio"
                :aria-checked="s === speed"
                :class="{ on: s === speed }"
                @click="
                  setSpeed(s);
                  menu = null;
                "
              >
                {{ s }}×
              </button>
            </div>
          </div>

          <div class="menu-anchor">
            <button
              type="button"
              class="icon-btn"
              title="Subtitles"
              aria-label="Subtitles"
              data-action="player-subtitles"
              :disabled="!current"
              @click="toggleMenu('subtitles')"
            >
              <PlayerIcon name="subtitles" />
            </button>
            <div
              v-if="menu === 'subtitles'"
              class="menu"
              role="menu"
              data-testid="player-subtitles-menu"
            >
              <button
                type="button"
                role="menuitemradio"
                :aria-checked="shown?.subtitleTrackId == null"
                :class="{ on: shown?.subtitleTrackId == null }"
                @click="send({ subtitlesOff: true })"
              >
                Off
              </button>
              <button
                v-for="t in subtitleTracks"
                :key="t.id"
                type="button"
                role="menuitemradio"
                :aria-checked="t.id === shown?.subtitleTrackId"
                :class="{ on: t.id === shown?.subtitleTrackId }"
                @click="send({ subtitleTrack: t.id })"
              >
                {{ trackLabel(t) }}
              </button>
              <div class="delay" data-testid="player-subtitle-delay">
                <span>Delay {{ formatDelay(subtitleDelay) }}</span>
                <button
                  type="button"
                  title="Earlier (Z)"
                  @click="setSubtitleDelay(subtitleDelay - SUB_DELAY_STEP)"
                >
                  −
                </button>
                <button
                  type="button"
                  title="Later (X)"
                  @click="setSubtitleDelay(subtitleDelay + SUB_DELAY_STEP)"
                >
                  +
                </button>
                <button type="button" :disabled="subtitleDelay === 0" @click="setSubtitleDelay(0)">
                  Reset
                </button>
              </div>
            </div>
          </div>

          <div class="menu-anchor">
            <button
              type="button"
              class="icon-btn"
              title="Audio"
              aria-label="Audio"
              data-action="player-audio"
              :disabled="!current || audioTracks.length < 2"
              @click="toggleMenu('audio')"
            >
              <PlayerIcon name="audio" />
            </button>
            <div v-if="menu === 'audio'" class="menu" role="menu" data-testid="player-audio-menu">
              <button
                v-for="t in audioTracks"
                :key="t.id"
                type="button"
                role="menuitemradio"
                :aria-checked="t.id === shown?.audioTrackId"
                :class="{ on: t.id === shown?.audioTrackId }"
                @click="
                  send({ audioTrack: t.id });
                  menu = null;
                "
              >
                {{ trackLabel(t) }}
              </button>
            </div>
          </div>

          <div v-if="chapters.length > 0" class="menu-anchor">
            <button
              type="button"
              class="icon-btn"
              title="Chapters (Page Up and Page Down)"
              aria-label="Chapters"
              data-action="player-chapters"
              :disabled="!current"
              @click="toggleMenu('chapters')"
            >
              <PlayerIcon name="chapters" />
            </button>
            <div
              v-if="menu === 'chapters'"
              class="menu"
              role="menu"
              data-testid="player-chapters-menu"
            >
              <button
                v-for="(c, i) in chapters"
                :key="i"
                type="button"
                role="menuitemradio"
                :aria-checked="i === shown?.chapter"
                :class="{ on: i === shown?.chapter }"
                @click="
                  send({ chapter: i });
                  menu = null;
                "
              >
                <span class="chapter-time">{{ formatClock(c.timeSeconds) }}</span>
                {{ c.title || `Chapter ${i + 1}` }}
              </button>
            </div>
          </div>

          <button
            type="button"
            class="icon-btn"
            :title="fullscreen.active.value ? 'Exit fullscreen (F)' : 'Fullscreen (F)'"
            :aria-label="fullscreen.active.value ? 'Exit fullscreen' : 'Fullscreen'"
            data-action="player-fullscreen"
            @click="fullscreen.toggle()"
          >
            <PlayerIcon :name="fullscreen.active.value ? 'fullscreenExit' : 'fullscreen'" />
          </button>
        </div>
      </footer>
    </div>
  </Teleport>
</template>

<style scoped>
.player-layer {
  position: fixed;
  inset: 0;
  z-index: 60;
  display: grid;
  grid-template-rows: auto 1fr auto;
  color: #fff;
  background: transparent;
  user-select: none;
}

.player-layer.hide-controls {
  cursor: none;
}

.picture {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
}

.controls {
  position: relative;
  z-index: 1;
  transition: opacity 0.2s ease;
}

.hide-controls .controls,
.hide-controls .error {
  opacity: 0;
  pointer-events: none;
}

.top {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-3) var(--space-4);
  background: linear-gradient(rgb(0 0 0 / 0.65), transparent);
}

.title {
  flex: 1;
  min-width: 0;
  margin: 0;
  overflow: hidden;
  font-size: var(--font-size-body);
  font-weight: var(--font-weight-semibold);
  text-overflow: ellipsis;
  white-space: nowrap;
  text-shadow: 0 1px 2px rgb(0 0 0 / 0.8);
}

.bottom {
  grid-row: 3;
  display: grid;
  gap: var(--space-2);
  padding: var(--space-6) var(--space-4) var(--space-3);
  background: linear-gradient(transparent, rgb(0 0 0 / 0.75));
}

.row {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}

.spacer {
  flex: 1;
}

.icon-btn,
.text-btn {
  display: grid;
  place-items: center;
  min-width: 36px;
  height: 36px;
  padding: 0 var(--space-2);
  border: 0;
  border-radius: var(--radius-md);
  color: inherit;
  background: transparent;
  font: inherit;
  cursor: pointer;
}

.icon-btn:hover:not(:disabled),
.text-btn:hover:not(:disabled) {
  background: rgb(255 255 255 / 0.15);
}

.icon-btn:disabled,
.text-btn:disabled {
  opacity: 0.4;
  cursor: default;
}

.icon-btn:focus-visible,
.text-btn:focus-visible {
  outline: 2px solid var(--color-accent, #fff);
}

.time,
.volume-value {
  font-variant-numeric: tabular-nums;
  font-size: var(--font-size-caption);
  white-space: nowrap;
}

.volume-value {
  min-width: 2.5em;
}

.volume {
  width: 96px;
  accent-color: var(--color-accent, #fff);
}

.seek {
  position: relative;
  height: 18px;
  cursor: pointer;
  touch-action: none;
}

.track {
  position: absolute;
  top: 7px;
  right: 0;
  left: 0;
  height: 4px;
  border-radius: 2px;
  background: rgb(255 255 255 / 0.3);
}

.seek:hover .track {
  top: 6px;
  height: 6px;
}

.fill {
  height: 100%;
  border-radius: inherit;
  background: var(--color-accent, #e44);
}

.mark {
  position: absolute;
  top: 5px;
  width: 2px;
  height: 8px;
  background: rgb(255 255 255 / 0.8);
}

.hover {
  position: absolute;
  bottom: 20px;
  padding: 2px 6px;
  border-radius: var(--radius-sm, 4px);
  background: rgb(0 0 0 / 0.8);
  font-size: var(--font-size-caption);
  transform: translateX(-50%);
  pointer-events: none;
}

.menu-anchor {
  position: relative;
}

.menu {
  position: absolute;
  right: 0;
  bottom: 44px;
  display: grid;
  min-width: 180px;
  max-height: 50vh;
  overflow-y: auto;
  padding: var(--space-1);
  border-radius: var(--radius-md);
  background: rgb(20 20 24 / 0.95);
  box-shadow: 0 4px 16px rgb(0 0 0 / 0.5);
}

.menu > button {
  padding: var(--space-2) var(--space-3);
  border: 0;
  border-radius: var(--radius-sm, 4px);
  color: inherit;
  background: transparent;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.menu > button:hover {
  background: rgb(255 255 255 / 0.12);
}

.menu > button.on {
  font-weight: var(--font-weight-semibold);
  background: rgb(255 255 255 / 0.18);
}

.chapter-time {
  font-variant-numeric: tabular-nums;
  opacity: 0.7;
}

.delay {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-2) var(--space-3);
  border-top: 1px solid rgb(255 255 255 / 0.15);
  font-size: var(--font-size-caption);
}

.delay span {
  flex: 1;
}

.delay button {
  min-width: 28px;
  padding: 2px 6px;
  border: 1px solid rgb(255 255 255 / 0.3);
  border-radius: var(--radius-sm, 4px);
  color: inherit;
  background: transparent;
  cursor: pointer;
}

.spinner {
  width: 48px;
  height: 48px;
  border: 4px solid rgb(255 255 255 / 0.25);
  border-top-color: #fff;
  border-radius: 50%;
  animation: spin 0.9s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

.status {
  margin: 0;
  text-shadow: 0 1px 2px rgb(0 0 0 / 0.8);
}

.error {
  position: absolute;
  bottom: 110px;
  left: 50%;
  z-index: 2;
  max-width: min(640px, 90vw);
  margin: 0;
  padding: var(--space-2) var(--space-3);
  border-radius: var(--radius-md);
  background: rgb(160 30 30 / 0.9);
  transform: translateX(-50%);
}

@media (prefers-reduced-motion: reduce) {
  .spinner {
    animation-duration: 3s;
  }

  .controls {
    transition: none;
  }
}
</style>
