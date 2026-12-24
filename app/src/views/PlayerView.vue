<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { movePlayback, stopPlayback } from "../api/operations";
import type { PlaybackSession } from "../api/types";
import { useAutoHide } from "../composables/useAutoHide";
import { useBack } from "../composables/useBack";
import { useEpisodes } from "../composables/useEntries";
import { useFullscreen } from "../composables/useFullscreen";
import { usePlayerControls } from "../composables/usePlayerControls";
import { useInAppPlayerStore } from "../stores/inAppPlayer";
import { usePlaybackStore } from "../stores/playback";
import { usePlayerPrefsStore } from "../stores/playerPrefs";
import { useShortcutsStore } from "../stores/shortcuts";
import {
  adjacentEpisodes,
  CONTROLS_HIDE_MS,
  fixedKeyAction,
  shortcutAction,
  stepSpeed,
  stepVolume,
  VOLUME_STEP,
  type PlayerAction,
} from "../utils/player";
import PlayerIcon from "../components/PlayerIcon.vue";
import PlayerControls from "../components/player/PlayerControls.vue";

/*
 * The player view: episodes in the Madoyomi window (`/anime/:id/watch`, a child of the anime's details page, which
 * stays mounted under it with its next-episode offer and video picker). mpv draws into the shell's video window
 * (src-tauri/src/video_host.rs), under the page: this view shows that window, makes the page transparent, and draws
 * the controls, which reach mpv through the backend (composables/usePlayerControls.ts, typed changes only). The
 * backend owns the session as before: progress, the watched mark, retries and the next episode don't change.
 *
 * Two looks (stores/playerPrefs.ts): the controls over the picture, always dark; or the classic one, in the app's
 * colours, with a strip above the picture and a bar below it. The picture's element says where the video window goes.
 * In fullscreen the classic strip and bar slide over the picture's edges.
 *
 * It shows the anime's session that plays in the app's window. It goes back (to the details page, or where the
 * episode was played from) when that session is over, unless the details page offers the next episode or the
 * episode plays on in a new session (a retry, a move); when the picker opens; and when the episode moves to a
 * separate window ("Pop out"). Leaving it (back, the mouse's back button, Alt+←, another page, the app closing)
 * stops its session.
 *
 * Keys: the player's shortcuts (utils/player.ts, changed in Settings), Esc and the media keys. A click on the picture
 * pauses at once, a double-click toggles fullscreen (its two clicks pause and play again), the wheel sets the volume.
 * The controls and the cursor hide after 3 s without the mouse or a key while it plays; the classic look's, out of
 * fullscreen, always show.
 */
const props = defineProps<{ id: number }>();

const playback = usePlaybackStore();
const inAppPlayer = useInAppPlayerStore();
const prefs = usePlayerPrefsStore();
const shortcuts = useShortcutsStore();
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
  placeVideo();
  window.addEventListener("keydown", onKey);
  window.addEventListener("resize", placeVideo);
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
  window.removeEventListener("resize", placeVideo);
  resizes?.disconnect();
  document.documentElement.style.removeProperty("--player-bottom");
  for (const t of [moveTimer, emptyTimer]) if (t) clearTimeout(t);
  // leaving stops this view's session (never one that replaced it, nor one moved to a separate window)
  const id = shownId.value;
  if (id && current.value?.id === id) void stopPlayback(id).catch(() => null);
});

// ---------------------------------------------------------------------------------------------------------------
// The controls

const controls = usePlayerControls(
  () => current.value,
  () => shown.value,
);
const popError = ref<string | null>(null);
const error = computed(() => popError.value ?? controls.error.value);

const inOrder = computed(() =>
  [...(episodes.data.value ?? [])].sort((a, b) => a.sourceOrder - b.sourceOrder),
);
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
  popError.value = null;
  try {
    const session = await movePlayback(id, "SEPARATE");
    playback.started(session);
  } catch (e) {
    popError.value = e instanceof Error ? e.message : String(e);
  } finally {
    popping.value = false;
  }
}

// ---------------------------------------------------------------------------------------------------------------
// The video window goes where the picture's element is (whole pixels of the screen, not of the page).

const picture = ref<HTMLElement | null>(null);
const footer = ref<HTMLElement | null>(null);
let placed = "";
function placeVideo() {
  if (!picture.value || !footer.value) return;
  // the next-episode offer goes above the controls
  document.documentElement.style.setProperty("--player-bottom", `${footer.value.offsetHeight}px`);
  const r = picture.value.getBoundingClientRect();
  const px = (v: number) => Math.max(0, Math.round(v * window.devicePixelRatio));
  const insets = { top: px(r.top), bottom: px(window.innerHeight - r.bottom) };
  const key = `${insets.top} ${insets.bottom}`;
  if (key === placed || !isTauri()) return;
  placed = key;
  invoke("set_video_insets", insets).catch((e) => console.warn("video window:", e));
}
const resizes = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(placeVideo);
onMounted(() => {
  if (picture.value) resizes?.observe(picture.value);
  if (footer.value) resizes?.observe(footer.value);
});
// the picture can move without another size
watch([() => prefs.look, fullscreen.active], placeVideo, { flush: "post" });

// ---------------------------------------------------------------------------------------------------------------
// Menus, auto-hide, keys and the mouse

const menu = ref<InstanceType<typeof PlayerControls>["$props"]["menu"]>(null);
const dragAt = ref<number | null>(null);

const { idle, wake, onMove, onEnter, onLeave } = useAutoHide(CONTROLS_HIDE_MS);
const resting = computed(
  () =>
    idle.value &&
    !controls.paused.value &&
    !menu.value &&
    dragAt.value === null &&
    current.value !== null &&
    error.value === null,
);
const controlsHidden = computed(
  () => resting.value && (prefs.look === "over" || fullscreen.active.value),
);

function run(action: PlayerAction) {
  switch (action.type) {
    case "togglePause":
      return controls.togglePause();
    case "seekBy":
      return controls.seekBy(action.seconds);
    case "volumeBy":
      return controls.setVolume(stepVolume(controls.volume.value, action.step));
    case "toggleMute":
      return controls.toggleMute();
    case "toggleFullscreen":
      return void fullscreen.toggle();
    case "escape":
      if (menu.value) menu.value = null;
      else if (fullscreen.active.value) void fullscreen.exit();
      return;
    case "episode":
      return playEpisode(action.step);
    case "chapter":
      return controls.stepChapter(action.step);
    case "subtitleDelayBy":
      return controls.setSubtitleDelay(controls.subtitleDelay.value + action.seconds);
    case "speedStep":
      return controls.setSpeed(stepSpeed(controls.speed.value, action.step));
    case "speedReset":
      return controls.setSpeed(1);
  }
}

/** The keys a focused control needs for itself: a slider's, a check box's. */
function keptByControl(e: KeyboardEvent): boolean {
  const target = e.target;
  if (!(target instanceof HTMLElement) || e.key === "Escape") return false;
  if (target instanceof HTMLInputElement && target.type === "range")
    return /^(Arrow|Page|Home|End)/.test(e.key);
  if (target instanceof HTMLInputElement && target.type === "checkbox") return e.key === " ";
  return target.matches("input, select, textarea");
}

function onKey(e: KeyboardEvent) {
  if (e.defaultPrevented || keptByControl(e)) return;
  const fixed = fixedKeyAction(e);
  const id = fixed ? null : shortcuts.find("player", e)?.id;
  const action = fixed ?? (id ? shortcutAction(id) : null);
  if (!action) return;
  e.preventDefault();
  wake();
  if (!fixed || !e.repeat) run(action);
}

function onPictureClick() {
  if (menu.value) menu.value = null;
  else controls.togglePause();
}
function onWheel(e: WheelEvent) {
  if (e.deltaY === 0) return;
  e.preventDefault();
  controls.setVolume(stepVolume(controls.volume.value, e.deltaY < 0 ? VOLUME_STEP : -VOLUME_STEP));
}

const title = computed(() => shown.value?.title ?? "");
</script>

<template>
  <Teleport to="body">
    <div
      class="player-layer"
      :class="[
        prefs.look,
        { full: fullscreen.active.value, resting, 'hide-controls': controlsHidden },
      ]"
      data-testid="player"
      @pointermove="onMove"
      @pointerdown="wake"
      @focusin="wake"
    >
      <header class="top controls" @pointerenter="onEnter" @pointerleave="onLeave">
        <button
          type="button"
          class="btn btn-icon btn-plain"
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
          class="btn btn-icon btn-plain"
          title="Pop out to a separate mpv window"
          aria-label="Pop out to a separate mpv window"
          data-action="player-pop-out"
          :disabled="popping"
          @click="popOut()"
        >
          <PlayerIcon name="popout" />
        </button>
      </header>

      <div
        ref="picture"
        class="picture"
        data-testid="player-picture"
        @click="onPictureClick"
        @dblclick="fullscreen.toggle()"
        @wheel="onWheel"
      >
        <div
          v-if="
            shown?.buffering ||
            controls.seeking.value ||
            (current && shown?.positionSeconds == null)
          "
          class="spinner"
          data-testid="player-buffering"
          aria-label="Loading"
        />
        <p v-if="!current && playback.retrying" class="status" data-testid="player-retrying">
          Fetching the video again&hellip;
        </p>
        <p v-if="error" class="error" role="alert" data-testid="player-error">{{ error }}</p>
      </div>

      <footer ref="footer" class="bottom controls" @pointerenter="onEnter" @pointerleave="onLeave">
        <PlayerControls
          v-model:menu="menu"
          v-model:drag-at="dragAt"
          :controls="controls"
          :look="prefs.look"
          :enabled="current !== null"
          :tracks="shown?.tracks ?? []"
          :episodes="inOrder"
          :episode-id="shown?.episodeId ?? null"
          :has-previous="adjacent.previous !== null"
          :has-next="adjacent.next !== null"
          :fullscreen="fullscreen.active.value"
          @episode="playEpisode"
          @play-episode="inAppPlayer.play($event)"
          @stop="leave()"
          @toggle-fullscreen="fullscreen.toggle()"
        />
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
  grid-template-rows: auto minmax(0, 1fr) auto;
  color: var(--color-text);
  background: transparent;
  user-select: none;
}

/* Over the picture the controls are dark in every theme (tokens.css); the accent stays the theme's */
.player-layer.over {
  --color-surface-raised: #232327;
  --color-surface-hover: rgb(255 255 255 / 14%);
  --color-surface-pressed: rgb(255 255 255 / 9%);
  --color-fill: rgb(255 255 255 / 8%);
  --color-fill-hover: rgb(255 255 255 / 13%);
  --color-selected: rgb(255 255 255 / 12%);
  --color-border: rgb(255 255 255 / 10%);
  --color-border-strong: rgb(255 255 255 / 30%);
  --color-control-border: rgb(255 255 255 / 45%);
  --color-text: #fafafa;
  --color-text-secondary: rgb(255 255 255 / 76%);
  --color-text-tertiary: rgb(255 255 255 / 61%);
  --color-focus: #ffffff;
  --shadow-flyout: 0 12px 32px -8px rgb(0 0 0 / 50%), 0 2px 6px rgb(0 0 0 / 25%);

  color-scheme: dark;
}

.player-layer.resting {
  cursor: none;
}

.picture {
  position: relative;
  display: grid;
  grid-row: 2;
  place-items: center;
  color: #ffffff;
}

.over .picture,
.full .picture {
  position: absolute;
  /* the whole window, not its row */
  grid-row: auto;
  inset: 0;
}

.controls {
  position: relative;
  z-index: 1;
  transition:
    opacity 0.2s ease,
    transform 0.2s ease;
}

.hide-controls .controls {
  opacity: 0;
  pointer-events: none;
}

.classic.hide-controls .controls {
  opacity: 1;
}

.classic.hide-controls .top {
  transform: translateY(-100%);
}

.classic.hide-controls .bottom {
  transform: translateY(100%);
}

.top {
  display: flex;
  grid-row: 1;
  align-items: center;
  gap: var(--space-3);
}

.top .btn {
  color: var(--color-text);
}

.title {
  flex: 1;
  min-width: 0;
  margin: 0;
  overflow: hidden;
  font-family: inherit;
  font-size: 15px;
  font-weight: var(--font-weight-semibold);
  letter-spacing: normal;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.bottom {
  display: grid;
  grid-row: 3;
  gap: var(--space-2);
}

.over .top {
  padding: 14px 20px 40px;
  background: linear-gradient(rgb(0 0 0 / 70%), transparent);
  pointer-events: none;
}

.over .top > * {
  pointer-events: auto;
}

.over.hide-controls .top > * {
  pointer-events: none;
}

.over .title {
  text-shadow: 0 1px 3px rgb(0 0 0 / 80%);
}

.over .bottom {
  padding: 56px 20px 16px;
  background: linear-gradient(transparent, rgb(0 0 0 / 82%));
}

.classic .top {
  padding: 4px 10px;
  border-bottom: 1px solid var(--color-border);
  background: var(--color-bg);
}

.classic .title {
  font-size: var(--font-size-body);
}

.classic .bottom {
  gap: 6px;
  padding: 10px 14px 12px;
  border-top: 1px solid var(--color-border);
  background: var(--color-bg);
}

.spinner {
  width: 48px;
  height: 48px;
  border: 4px solid rgb(255 255 255 / 25%);
  border-top-color: #ffffff;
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
  text-shadow: 0 1px 2px rgb(0 0 0 / 80%);
}

.error {
  position: absolute;
  bottom: var(--space-4);
  max-width: min(640px, 90%);
  margin: 0;
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-sm);
  background: var(--color-danger-surface);
  color: var(--color-danger);
}

.over .error,
.full .error {
  bottom: calc(var(--player-bottom, 0px) + var(--space-2));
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
