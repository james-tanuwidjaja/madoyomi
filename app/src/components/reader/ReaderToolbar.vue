<script setup lang="ts">
import { computed } from "vue";
import { AUTO_SCROLL_SPEED, PAGE_TIMER } from "../../utils/autoScroll";
import type { ReadingDirection } from "../../utils/pagedNav";
import {
  isStrip,
  MODE_LABELS,
  MODE_SHORT_LABELS,
  READER_MODES,
  type ReaderMode,
} from "../../utils/readerSettings";

/**
 * The reader's toolbar (a first step 11): back to the manga and the chapter's name at the top; the
 * previous and next chapter, the page slider with "12 / 92", the reading direction and fullscreen at the bottom.
 * Reading right to left, the slider fills from the right and the chapter buttons swap sides, as in Mihon. The
 * direction is the paged modes' only; in the strips the slider fills from the left. Settings opens the settings sheet.
 *
 * The four modes in a segmented control, the strips under short names (the full one is the tooltip and the accessible
 * name): with the full ones, Double's buttons don't fit one row in the default window (1280 px). The direction in both
 * paged modes, and in the double-page one "Shift" and a spread's label ("4-5 / 92"). A mouse click on a button leaves
 * the focus where it was (the reader), so Space then starts or pauses auto-scroll instead of pressing the button again;
 * Tab still reaches every button, and Space or Enter presses the focused one. The sliders give the focus back once a
 * pointer lets them go.
 *
 * Auto-scroll is at the end of the top bar, where there is room: its speed (px per second in the strips, seconds per
 * page in Single and Double, where it is the page timer) and its start and pause.
 *
 * The mode and the direction are the manga's (the reader saves a switch as this manga's own);
 * Shift stays for the session. "Settings" opens the reader's settings sheet.
 */
const props = defineProps<{
  mangaTitle: string;
  chapterName: string;
  /** The page index shown; a transition panel shows as the nearest page. */
  position: number;
  pageCount: number;
  direction: ReadingDirection;
  mode: ReaderMode;
  /** The double-page "shift by one". */
  shift: boolean;
  /** The spread shown (its first and last page), in the double-page mode. */
  spread?: readonly [number, number] | null;
  hasPrevious: boolean;
  hasNext: boolean;
  fullscreen: boolean;
  /** Whether auto-scroll (or the page timer) runs. */
  running: boolean;
  /** Its speed in the strips, px per second. */
  speed: number;
  /** Its time per page in Single and Double, seconds. */
  pageSeconds: number;
}>();

const emit = defineEmits<{
  back: [];
  seek: [index: number];
  previousChapter: [];
  nextChapter: [];
  toggleDirection: [];
  setMode: [mode: ReaderMode];
  toggleShift: [];
  toggleFullscreen: [];
  openSettings: [];
  toggleAutoScroll: [];
  setSpeed: [pxPerSecond: number];
  setPageSeconds: [seconds: number];
}>();

const paged = computed(() => !isStrip(props.mode));
/** The slider's and the buttons' order: the reading direction in the paged modes, top to bottom (left) in the strip. */
const flow = computed(() => (paged.value ? props.direction : "ltr"));

const page = computed(() =>
  props.pageCount === 0 ? 0 : Math.min(Math.max(props.position, 0), props.pageCount - 1) + 1,
);
const label = computed(() => {
  if (props.position >= props.pageCount && props.pageCount > 0) {
    return `End · ${props.pageCount} pages`;
  }
  const s = props.spread;
  const shown = s && s[1] > s[0] ? `${s[0] + 1}–${s[1] + 1}` : `${page.value}`;
  return `${shown} / ${props.pageCount}`;
});

function onSlider(event: Event) {
  emit("seek", Number((event.target as HTMLInputElement).value) - 1);
}

/** The auto-scroll slider: the strip's speed, or the page timer's seconds. */
const pace = computed(() =>
  paged.value
    ? {
        range: PAGE_TIMER,
        value: props.pageSeconds,
        name: "Page timer",
        label: "Seconds per page",
        text: `${props.pageSeconds} s`,
        spoken: `${props.pageSeconds} seconds per page`,
      }
    : {
        range: AUTO_SCROLL_SPEED,
        value: props.speed,
        name: "Auto-scroll",
        label: "Auto-scroll speed",
        text: `${props.speed} px/s`,
        spoken: `${props.speed} pixels per second`,
      },
);

function onPace(event: Event) {
  const v = Number((event.target as HTMLInputElement).value);
  if (paged.value) emit("setPageSeconds", v);
  else emit("setSpeed", v);
}

/** A mouse click on a button doesn't take the focus from the reader (keyboard focus still reaches it). */
function keepFocus(event: MouseEvent) {
  if ((event.target as Element | null)?.closest("button")) event.preventDefault();
}

/** Once a pointer lets the slider go, the keys are the reader's again (Tab still focuses the slider). */
function releaseSlider(event: Event) {
  (event.target as HTMLElement).blur();
}
</script>

<template>
  <header class="bar top" data-testid="reader-top" @mousedown="keepFocus">
    <button type="button" class="btn" data-action="reader-back" @click="emit('back')">
      ← {{ mangaTitle }}
    </button>
    <span class="chapter" data-testid="reader-chapter">{{ chapterName }}</span>
    <div class="auto" role="group" :aria-label="pace.name" data-testid="auto-scroll">
      <input
        class="pace"
        type="range"
        :min="pace.range.min"
        :max="pace.range.max"
        :step="pace.range.step"
        :value="pace.value"
        :aria-label="pace.label"
        :aria-valuetext="pace.spoken"
        data-testid="auto-scroll-pace"
        @input="onPace"
        @pointerup="releaseSlider"
      />
      <span class="amount" data-testid="auto-scroll-amount">{{ pace.text }}</span>
      <button
        type="button"
        class="btn"
        data-action="auto-scroll"
        :aria-label="`${running ? 'Pause' : 'Start'} ${paged ? 'the page timer' : 'auto-scroll'}`"
        :title="`${running ? 'Pause' : 'Start'} (Space)`"
        @click="emit('toggleAutoScroll')"
      >
        {{ running ? "Pause" : pace.name }}
      </button>
    </div>
  </header>
  <footer class="bar bottom" :class="flow" data-testid="reader-bottom" @mousedown="keepFocus">
    <button
      type="button"
      class="btn"
      data-action="previous-chapter"
      :disabled="!hasPrevious"
      @click="emit('previousChapter')"
    >
      Previous chapter
    </button>
    <input
      class="slider"
      type="range"
      min="1"
      :max="Math.max(pageCount, 1)"
      :value="page"
      :dir="flow"
      :disabled="pageCount <= 1"
      aria-label="Page"
      data-testid="page-slider"
      @input="onSlider"
      @pointerup="releaseSlider"
    />
    <span class="count" data-testid="page-count">{{ label }}</span>
    <button
      type="button"
      class="btn"
      data-action="next-chapter"
      :disabled="!hasNext"
      @click="emit('nextChapter')"
    >
      Next chapter
    </button>
    <div class="modes" role="group" aria-label="Reading mode" data-testid="reader-modes">
      <button
        v-for="m in READER_MODES"
        :key="m"
        type="button"
        class="btn seg"
        :data-action="`mode-${m}`"
        :aria-pressed="mode === m"
        :aria-label="MODE_LABELS[m]"
        :title="MODE_SHORT_LABELS[m] === MODE_LABELS[m] ? undefined : MODE_LABELS[m]"
        @click="emit('setMode', m)"
      >
        {{ MODE_SHORT_LABELS[m] }}
      </button>
    </div>
    <button
      v-if="mode === 'double'"
      type="button"
      class="btn"
      data-action="shift"
      :aria-pressed="shift"
      title="Shift the pairs by one page"
      @click="emit('toggleShift')"
    >
      {{ shift ? "Shift: on" : "Shift: off" }}
    </button>
    <button
      v-if="paged"
      type="button"
      class="btn"
      data-action="direction"
      :aria-label="
        direction === 'rtl'
          ? 'Right to left, switch to left to right'
          : 'Left to right, switch to right to left'
      "
      @click="emit('toggleDirection')"
    >
      {{ direction === "rtl" ? "Right to left" : "Left to right" }}
    </button>
    <button type="button" class="btn" data-action="settings" @click="emit('openSettings')">
      Settings
    </button>
    <button type="button" class="btn" data-action="fullscreen" @click="emit('toggleFullscreen')">
      {{ fullscreen ? "Exit fullscreen" : "Fullscreen" }}
    </button>
  </footer>
</template>

<style scoped>
.bar {
  position: absolute;
  right: 0;
  left: 0;
  z-index: 1;
  display: flex;
  align-items: center;
  gap: var(--space-2) var(--space-3);
  padding: var(--space-2) var(--space-4);
  background: rgb(32 32 32 / 92%);
  color: #fff;

  /* The bars are dark in light mode too, so are their buttons */
  --color-text: #fff;
  --color-fill: rgb(255 255 255 / 10%);
  --color-fill-hover: rgb(255 255 255 / 16%);
  --color-focus: #fff;
}

.top {
  top: 0;
}

.bottom {
  bottom: 0;
  flex-wrap: wrap;
}

/* Right to left, the next chapter's button sits on the left, where the reading goes. */
.bottom.rtl [data-action="previous-chapter"] {
  order: 4;
}

.bottom.rtl [data-action="next-chapter"] {
  order: 0;
}

.bottom.rtl .slider {
  order: 1;
}

.bottom.rtl .count {
  order: 2;
}

.bottom.rtl .modes,
.bottom.rtl [data-action="shift"],
.bottom.rtl [data-action="direction"],
.bottom.rtl [data-action="settings"],
.bottom.rtl [data-action="fullscreen"] {
  order: 5;
}

.modes {
  display: inline-flex;
}

.seg {
  border-radius: 0;
}

.seg:first-child {
  border-radius: var(--radius-sm) 0 0 var(--radius-sm);
}

.seg:last-child {
  border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
}

.seg + .seg {
  margin-left: -1px;
}

.seg[aria-pressed="true"] {
  background: var(--color-accent);
  color: var(--color-on-accent);
}

.chapter {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.auto {
  display: flex;
  flex: none;
  align-items: center;
  gap: var(--space-2);
  margin-left: auto;
}

.pace {
  width: 120px;
  accent-color: var(--color-accent);
}

.amount {
  min-width: 8ch;
  font-variant-numeric: tabular-nums;
  text-align: right;
}

/* The same width for its two names, so the slider doesn't move when it starts. */
.auto .btn {
  min-width: 100px;
}

.slider {
  flex: 1;
  min-width: 160px;
  accent-color: var(--color-accent);
}

.count {
  min-width: 7ch;
  font-variant-numeric: tabular-nums;
  text-align: center;
}
</style>
