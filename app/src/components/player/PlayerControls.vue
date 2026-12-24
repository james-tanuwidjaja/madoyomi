<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import { RouterLink } from "vue-router";
import type { Episode, PlaybackTrack } from "../../api/types";
import type { usePlayerControls } from "../../composables/usePlayerControls";
import { usePlayerPrefsStore } from "../../stores/playerPrefs";
import { useShortcutsStore } from "../../stores/shortcuts";
import {
  formatClock,
  formatDelay,
  LOOK_LABELS,
  MAX_VOLUME,
  PLAYER_LOOKS,
  SEEK_LARGE,
  SKIP_SECONDS,
  SPEEDS,
  SUB_DELAY_STEP,
  trackLabel,
  type PlayerLook,
  type PlayerShortcutId,
} from "../../utils/player";
import { withKeys } from "../../utils/shortcuts";
import PlayerIcon, { type PlayerIconName } from "../PlayerIcon.vue";
import PlayerSeekBar from "./PlayerSeekBar.vue";

/**
 * The player's controls below the picture or over it (`look`): the seek bar, then one row of buttons. Both looks have
 * the same buttons in another order; the classic one has the times beside its seek bar, and Stop. The menus open above
 * their buttons (`menu`, v-model: the open one). What the buttons do goes through `controls` (usePlayerControls) or up.
 */
type PlayerMenu = "speed" | "subtitles" | "audio" | "chapters" | "episodes" | "settings";

const props = defineProps<{
  controls: ReturnType<typeof usePlayerControls>;
  look: PlayerLook;
  /** A session runs: without one (the next episode is on its way) the buttons rest. */
  enabled: boolean;
  tracks: readonly PlaybackTrack[];
  episodes: readonly Episode[];
  episodeId: number | null;
  hasPrevious: boolean;
  hasNext: boolean;
  fullscreen: boolean;
}>();
const emit = defineEmits<{
  episode: [step: 1 | -1];
  playEpisode: [id: number];
  stop: [];
  toggleFullscreen: [];
}>();
const menu = defineModel<PlayerMenu | null>("menu", { default: null });
const dragAt = defineModel<number | null>("dragAt", { default: null });

type Item =
  | "previous"
  | "pause"
  | "stop"
  | "next"
  | "replay"
  | "forward"
  | "skip"
  | "mute"
  | "volume"
  | "time"
  | "fullscreen"
  | PlayerMenu;

const prefs = usePlayerPrefsStore();
const shortcuts = useShortcutsStore();

const {
  paused,
  muted,
  volume,
  speed,
  subtitleDelay,
  subtitleTrackId,
  audioTrackId,
  duration,
  position,
  chapters,
  chapter,
} = props.controls;

const shownPosition = computed(() => dragAt.value ?? position.value);
const subtitleTracks = computed(() => props.tracks.filter((t) => t.type === "sub"));
const audioTracks = computed(() => props.tracks.filter((t) => t.type === "audio"));

/** The buttons of each look, in groups: at the left, then at the right. */
const layout = computed<{ left: Item[][]; right: Item[][] }>(() => {
  const menus: Item[] = [
    "speed",
    "subtitles",
    "audio",
    ...(chapters.value.length > 0 ? ["chapters" as const] : []),
  ];
  return props.look === "classic"
    ? {
        left: [
          ["pause"],
          ["previous", "stop", "next"],
          ["replay", "forward", "skip"],
          ["fullscreen", "episodes", "settings"],
        ],
        right: [menus, ["mute", "volume"]],
      }
    : {
        left: [["previous", "pause", "next", "replay", "forward", "time", "skip"]],
        right: [["mute", "volume", ...menus, "episodes", "settings", "fullscreen"]],
      };
});

interface Button {
  icon?: PlayerIconName;
  /** Shown in place of an icon. */
  text?: string;
  label: string;
  keys?: PlayerShortcutId[];
  disabled?: boolean;
  /** Without one it opens the menu of its name. */
  run?: () => void;
}
const buttons = computed<Record<Exclude<Item, "volume" | "time">, Button>>(() => {
  const off = !props.enabled;
  return {
    previous: {
      icon: "previous",
      label: "Previous episode",
      keys: ["previousEpisode"],
      disabled: !props.hasPrevious,
      run: () => emit("episode", -1),
    },
    pause: {
      icon: paused.value ? "play" : "pause",
      label: paused.value ? "Play" : "Pause",
      keys: ["pause"],
      disabled: off,
      run: props.controls.togglePause,
    },
    stop: { icon: "stop", label: "Stop and go back", run: () => emit("stop") },
    next: {
      icon: "next",
      label: "Next episode",
      keys: ["nextEpisode"],
      disabled: !props.hasNext,
      run: () => emit("episode", 1),
    },
    replay: {
      icon: "replay10",
      label: `Back ${SEEK_LARGE} seconds`,
      keys: ["back10"],
      disabled: off,
      run: () => props.controls.seekBy(-SEEK_LARGE),
    },
    forward: {
      icon: "forward10",
      label: `Forward ${SEEK_LARGE} seconds`,
      keys: ["forward10"],
      disabled: off,
      run: () => props.controls.seekBy(SEEK_LARGE),
    },
    skip: {
      text: `+${SKIP_SECONDS} s`,
      label: `Skip ${SKIP_SECONDS} seconds`,
      keys: ["skip"],
      disabled: off,
      run: () => props.controls.seekBy(SKIP_SECONDS),
    },
    mute: {
      icon: muted.value || volume.value === 0 ? "muted" : "volume",
      label: muted.value ? "Unmute" : "Mute",
      keys: ["mute"],
      disabled: off,
      run: props.controls.toggleMute,
    },
    fullscreen: {
      icon: props.fullscreen ? "fullscreenExit" : "fullscreen",
      label: props.fullscreen ? "Exit fullscreen" : "Fullscreen",
      keys: ["fullscreen"],
      run: () => emit("toggleFullscreen"),
    },
    speed: {
      text: `${speed.value}\u00d7`,
      label: "Speed",
      keys: ["slower", "faster"],
      disabled: off,
    },
    subtitles: { icon: "subtitles", label: "Subtitles", disabled: off },
    audio: { icon: "audio", label: "Audio", disabled: off || audioTracks.value.length < 2 },
    chapters: {
      icon: "chapters",
      label: "Chapters",
      keys: ["previousChapter", "nextChapter"],
      disabled: off,
    },
    episodes: { icon: "episodes", label: "Episodes", disabled: props.episodes.length === 0 },
    settings: { icon: "settings", label: "Player settings" },
  };
});

function title(b: Button): string {
  return withKeys(
    b.label,
    (b.keys ?? []).flatMap((id) => shortcuts.keys("player", id)),
  );
}
function onButton(item: Exclude<Item, "volume" | "time">) {
  const run = buttons.value[item].run;
  if (run) return run();
  menu.value = menu.value === item ? null : (item as PlayerMenu);
}

/** A choice in a menu that closes it. */
function choose(f: () => void) {
  f();
  menu.value = null;
}

/** Once a pointer lets the slider go, the keys are the player's again (Tab still focuses the slider). */
function releaseSlider(e: Event) {
  (e.target as HTMLElement).blur();
}

// A long list opens at the item that is on
const row = ref<HTMLElement | null>(null);
watch(menu, async (m) => {
  if (m !== "episodes" && m !== "chapters") return;
  await nextTick();
  row.value?.querySelector('.player-menu [aria-checked="true"]')?.scrollIntoView?.({
    block: "center",
  });
});
</script>

<template>
  <div class="line">
    <span v-if="look === 'classic'" class="time" data-testid="player-time">{{
      formatClock(shownPosition)
    }}</span>
    <PlayerSeekBar
      v-model:drag-at="dragAt"
      :position="position"
      :duration="duration"
      :chapters="chapters"
      @seek="controls.seekTo"
    />
    <span v-if="look === 'classic'" class="time" data-testid="player-duration">{{
      formatClock(duration)
    }}</span>
  </div>

  <div ref="row" class="row" :class="look">
    <template v-for="(groups, side) in layout" :key="side">
      <span v-if="side === 'right'" class="spacer" />
      <div v-for="(group, g) in groups" :key="`${side}-${g}`" class="buttons">
        <template v-for="item in group" :key="item">
          <span v-if="item === 'time'" class="time" data-testid="player-time"
            >{{ formatClock(shownPosition) }} / {{ formatClock(duration) }}</span
          >
          <template v-else-if="item === 'volume'">
            <input
              class="volume"
              type="range"
              min="0"
              :max="MAX_VOLUME"
              step="1"
              :value="muted ? 0 : volume"
              aria-label="Volume"
              data-testid="player-volume"
              :disabled="!enabled"
              @input="controls.setVolume(Number(($event.target as HTMLInputElement).value))"
              @pointerup="releaseSlider"
            />
            <span class="time volume-value" data-testid="player-volume-value"
              >{{ Math.round(muted ? 0 : volume) }}%</span
            >
          </template>
          <div v-else class="anchor" :class="side">
            <button
              type="button"
              class="btn btn-icon btn-plain"
              :class="{ play: item === 'pause', wide: buttons[item].text, open: menu === item }"
              :title="title(buttons[item])"
              :aria-label="buttons[item].label"
              :aria-expanded="buttons[item].run ? undefined : menu === item"
              :data-action="`player-${item}`"
              :disabled="buttons[item].disabled"
              @click="onButton(item)"
            >
              <PlayerIcon v-if="buttons[item].icon" :name="buttons[item].icon!" />
              <template v-else>{{ buttons[item].text }}</template>
            </button>

            <div
              v-if="menu === item"
              class="flyout menu player-menu"
              data-state="open"
              role="menu"
              :aria-label="buttons[item].label"
              :data-testid="`player-${item}-menu`"
            >
              <template v-if="item === 'speed'">
                <button
                  v-for="s in SPEEDS"
                  :key="s"
                  type="button"
                  class="menu-item"
                  role="menuitemradio"
                  :aria-checked="s === speed"
                  :data-state="s === speed ? 'checked' : undefined"
                  @click="choose(() => controls.setSpeed(s))"
                >
                  {{ s }}&times;
                </button>
              </template>

              <template v-else-if="item === 'subtitles'">
                <button
                  type="button"
                  class="menu-item"
                  role="menuitemradio"
                  :aria-checked="subtitleTrackId === null"
                  :data-state="subtitleTrackId === null ? 'checked' : undefined"
                  @click="controls.setSubtitleTrack(null)"
                >
                  Off
                </button>
                <button
                  v-for="t in subtitleTracks"
                  :key="t.id"
                  type="button"
                  class="menu-item"
                  role="menuitemradio"
                  :aria-checked="t.id === subtitleTrackId"
                  :data-state="t.id === subtitleTrackId ? 'checked' : undefined"
                  @click="controls.setSubtitleTrack(t.id)"
                >
                  {{ trackLabel(t) }}
                </button>
                <div class="delay" data-testid="player-subtitle-delay">
                  <span>Delay {{ formatDelay(subtitleDelay) }}</span>
                  <button
                    type="button"
                    class="btn btn-small btn-icon"
                    :title="withKeys('Earlier', shortcuts.keys('player', 'subtitlesEarlier'))"
                    aria-label="Earlier"
                    @click="controls.setSubtitleDelay(subtitleDelay - SUB_DELAY_STEP)"
                  >
                    &minus;
                  </button>
                  <button
                    type="button"
                    class="btn btn-small btn-icon"
                    :title="withKeys('Later', shortcuts.keys('player', 'subtitlesLater'))"
                    aria-label="Later"
                    @click="controls.setSubtitleDelay(subtitleDelay + SUB_DELAY_STEP)"
                  >
                    +
                  </button>
                  <button
                    type="button"
                    class="btn btn-small"
                    :disabled="subtitleDelay === 0"
                    @click="controls.setSubtitleDelay(0)"
                  >
                    Reset
                  </button>
                </div>
              </template>

              <template v-else-if="item === 'audio'">
                <button
                  v-for="t in audioTracks"
                  :key="t.id"
                  type="button"
                  class="menu-item"
                  role="menuitemradio"
                  :aria-checked="t.id === audioTrackId"
                  :data-state="t.id === audioTrackId ? 'checked' : undefined"
                  @click="choose(() => controls.setAudioTrack(t.id))"
                >
                  {{ trackLabel(t) }}
                </button>
              </template>

              <template v-else-if="item === 'chapters'">
                <button
                  v-for="(c, i) in chapters"
                  :key="i"
                  type="button"
                  class="menu-item"
                  role="menuitemradio"
                  :aria-checked="i === chapter"
                  :data-state="i === chapter ? 'checked' : undefined"
                  @click="choose(() => controls.seekTo(c.timeSeconds))"
                >
                  <span class="chapter-time">{{ formatClock(c.timeSeconds) }}</span>
                  {{ c.title || `Chapter ${i + 1}` }}
                </button>
              </template>

              <template v-else-if="item === 'episodes'">
                <button
                  v-for="e in episodes"
                  :key="e.id"
                  type="button"
                  class="menu-item"
                  role="menuitemradio"
                  :aria-checked="e.id === episodeId"
                  :data-state="e.id === episodeId ? 'checked' : undefined"
                  @click="
                    choose(() => {
                      if (e.id !== episodeId) emit('playEpisode', e.id);
                    })
                  "
                >
                  <span class="episode-name">{{ e.name }}</span>
                </button>
              </template>

              <template v-else-if="item === 'settings'">
                <p id="player-look-label" class="menu-label">Look</p>
                <button
                  v-for="l in PLAYER_LOOKS"
                  :key="l"
                  type="button"
                  class="menu-item"
                  role="menuitemradio"
                  :aria-checked="l === look"
                  :data-state="l === look ? 'checked' : undefined"
                  :data-look="l"
                  @click="choose(() => (prefs.look = l))"
                >
                  {{ LOOK_LABELS[l] }}
                </button>
                <hr />
                <label class="menu-item">
                  <input v-model="prefs.autoPlayNext" type="checkbox" />
                  Auto-play the next episode
                </label>
                <hr />
                <RouterLink class="menu-item" replace to="/settings#settings-shortcuts"
                  >Change the shortcuts</RouterLink
                >
                <RouterLink class="menu-item" replace to="/settings#settings-player"
                  >All player settings</RouterLink
                >
                <p class="menu-label">These two leave the episode.</p>
              </template>
            </div>
          </div>
        </template>
      </div>
    </template>
  </div>
</template>

<style scoped>
.line {
  display: flex;
  align-items: center;
  gap: 14px;
}

.row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.buttons {
  display: flex;
  flex: none;
  align-items: center;
  gap: 4px;
}

.classic .buttons + .buttons {
  margin-left: 10px;
}

.spacer {
  flex: 1;
}

.anchor {
  position: relative;
  flex: none;
}

.btn {
  color: var(--color-text);
}

.btn.btn-icon.play {
  width: 46px;
  height: 46px;
  margin: 0 4px;
}

.over .play {
  background: #ffffff;
  color: #18181b;
}

.over .play:hover:not(:disabled) {
  background: #e4e4e7;
}

.classic .play {
  background: var(--color-accent);
  color: var(--color-on-accent);
}

.classic .play:hover:not(:disabled) {
  background: var(--color-accent-hover);
}

.btn:active:not(:disabled) {
  transform: scale(0.94);
}

.btn.open {
  background: var(--color-selected);
}

.btn.wide {
  width: auto;
  min-width: var(--control-height);
  padding: 0 10px;
}

.time {
  font-size: 13px;
  font-variant-numeric: tabular-nums;
  font-weight: var(--font-weight-semibold);
  white-space: nowrap;
}

.buttons .time {
  margin: 0 var(--space-2);
}

.buttons .volume-value {
  min-width: 38px;
  margin: 0;
}

.volume {
  width: 96px;
}

@media (width < 1080px) {
  .volume {
    width: 64px;
  }

  .classic .buttons + .buttons {
    margin-left: 2px;
  }
}

.player-menu {
  position: absolute;
  bottom: calc(100% + 10px);
  z-index: 2;
  max-height: min(440px, 60vh);
}

.left .player-menu {
  left: -40px;
}

.right .player-menu {
  right: -40px;
}

.right:last-child .player-menu {
  right: 0;
}

.chapter-time {
  color: var(--color-text-tertiary);
  font-variant-numeric: tabular-nums;
}

.episode-name {
  overflow: hidden;
  max-width: 340px;
  text-overflow: ellipsis;
}

.menu-label {
  margin: 0;
  padding: 6px var(--space-3);
  color: var(--color-text-tertiary);
  font-size: var(--font-size-caption);
}

hr {
  margin: 6px;
  border: 0;
  border-top: 1px solid var(--color-border);
}

.delay {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 6px;
  padding: 6px 4px 2px var(--space-3);
  border-top: 1px solid var(--color-border);
  white-space: nowrap;
}

.delay span {
  flex: 1;
  margin-right: var(--space-2);
}
</style>
