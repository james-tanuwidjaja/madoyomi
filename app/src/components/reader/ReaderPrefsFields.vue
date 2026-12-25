<script setup lang="ts">
import { computed } from "vue";
import { useReaderStore } from "../../stores/reader";
import { AUTO_SCROLL_SPEED, PAGE_TIMER } from "../../utils/autoScroll";
import type { ReadingDirection } from "../../utils/pagedNav";
import {
  BACKGROUND_LABELS,
  DETECTION_HINTS,
  DETECTION_LABELS,
  DIRECTION_LABELS,
  FIT_LABELS,
  modeOptionLabel,
  PAGE_FITS,
  PRELOAD_COUNTS,
  READER_BACKGROUNDS,
  READER_LOOK_LABELS,
  READER_LOOKS,
  READER_MODES,
  READING_DIRECTIONS,
  STRIP_WIDTHS,
  stripWidthLabel,
  WEBTOON_DETECTIONS,
  type PageFit,
  type ReaderBackground,
  type ReaderLook,
  type ReaderMode,
  type WebtoonDetection,
} from "../../utils/readerSettings";
import NewBadge from "../NewBadge.vue";

/**
 * The reader's global settings, kept on this device (`stores/reader.ts`): in Settings -> Reader and
 * in the reader's settings sheet ("All manga"). A manga's own mode and direction come first (its meta). Without its own
 * mode, it opens in the mode for webtoons when it is detected as one, else in the mode for manga.
 */
const props = defineProps<{ idPrefix: string }>();
const reader = useReaderStore();
const detects = computed(() => reader.prefs.webtoonDetection !== "off");

const id = (name: string) => `${props.idPrefix}-${name}`;
const value = (e: Event) => (e.target as HTMLSelectElement | HTMLInputElement).value;
</script>

<template>
  <div class="prefs" data-testid="reader-prefs">
    <div class="row">
      <label class="text" :for="id('look')">
        <span>Look of the reader</span>
        <span class="summary">
          Over the page: the controls lie on the page and hide while you read. Classic: a bar below
          the page, always there except in fullscreen.
        </span>
      </label>
      <select
        :id="id('look')"
        class="field"
        data-pref="look"
        :value="reader.prefs.look"
        @change="reader.set({ look: value($event) as ReaderLook })"
      >
        <option v-for="l in READER_LOOKS" :key="l" :value="l">{{ READER_LOOK_LABELS[l] }}</option>
      </select>
    </div>
    <div class="row">
      <label class="text" :for="id('webtoon-detection')">
        <span>Webtoon detection<NewBadge feature="webtoon-detection" /></span>
        <span class="summary" data-testid="detection-summary">
          {{ DETECTION_HINTS[reader.prefs.webtoonDetection] }}
        </span>
      </label>
      <select
        :id="id('webtoon-detection')"
        class="field"
        data-pref="webtoonDetection"
        :value="reader.prefs.webtoonDetection"
        @change="reader.set({ webtoonDetection: value($event) as WebtoonDetection })"
      >
        <option v-for="d in WEBTOON_DETECTIONS" :key="d" :value="d">
          {{ DETECTION_LABELS[d] }}
        </option>
      </select>
    </div>
    <div class="row mode">
      <label class="text" :for="id('mode')">
        <span>Reading mode for manga</span>
        <span class="summary" data-testid="manga-mode-summary">
          For every title with no mode of its own{{
            detects ? " that isn't detected as a webtoon" : ""
          }}.
        </span>
      </label>
      <select
        :id="id('mode')"
        class="field"
        data-pref="mode"
        :value="reader.prefs.mode"
        @change="reader.set({ mode: value($event) as ReaderMode })"
      >
        <option v-for="m in READER_MODES" :key="m" :value="m">{{ modeOptionLabel(m) }}</option>
      </select>
    </div>
    <div class="row mode">
      <label class="text" :for="id('webtoon-mode')">
        <span>Reading mode for webtoons</span>
        <span class="summary" data-testid="webtoon-mode-summary">
          <template v-if="detects">
            For titles detected as webtoons, with no mode of their own.
          </template>
          <template v-else>
            Off, because webtoons aren't detected: they open in the mode for manga.
          </template>
        </span>
      </label>
      <select
        :id="id('webtoon-mode')"
        class="field"
        data-pref="webtoonMode"
        :value="reader.prefs.webtoonMode"
        :disabled="!detects"
        @change="reader.set({ webtoonMode: value($event) as ReaderMode })"
      >
        <option v-for="m in READER_MODES" :key="m" :value="m">{{ modeOptionLabel(m) }}</option>
      </select>
    </div>
    <div class="row">
      <label class="text" :for="id('direction')">
        <span>Default direction</span>
        <span class="summary"
          >Single and Double pages, for a manga with no direction of its own (or, with Smart
          detection, from its source).</span
        >
      </label>
      <select
        :id="id('direction')"
        class="field"
        data-pref="direction"
        :value="reader.prefs.direction"
        @change="reader.set({ direction: value($event) as ReadingDirection })"
      >
        <option v-for="d in READING_DIRECTIONS" :key="d" :value="d">
          {{ DIRECTION_LABELS[d] }}
        </option>
      </select>
    </div>
    <div class="row">
      <label class="text" :for="id('fit')">
        <span>Page fit</span>
        <span class="summary">
          Single and Double pages. A page bigger than the window scrolls before the next one.
        </span>
      </label>
      <select
        :id="id('fit')"
        class="field"
        data-pref="fit"
        :value="reader.prefs.fit"
        @change="reader.set({ fit: value($event) as PageFit })"
      >
        <option v-for="f in PAGE_FITS" :key="f" :value="f">{{ FIT_LABELS[f] }}</option>
      </select>
    </div>
    <div class="row">
      <label class="text" :for="id('strip-width')">
        <span>Strip width</span>
        <span class="summary">
          Long Strip: how wide the pages get; narrower windows fit them. In Long Strip (Manga), a
          two-page spread can be wider, up to the window's width.
        </span>
      </label>
      <select
        :id="id('strip-width')"
        class="field"
        data-pref="stripWidth"
        :value="reader.prefs.stripWidth"
        @change="reader.set({ stripWidth: Number(value($event)) })"
      >
        <option v-for="w in STRIP_WIDTHS" :key="w" :value="w">{{ stripWidthLabel(w) }}</option>
      </select>
    </div>
    <div class="row">
      <label class="text" :for="id('background')">
        <span>Background</span>
        <span class="summary">Around and between the pages.</span>
      </label>
      <select
        :id="id('background')"
        class="field"
        data-pref="background"
        :value="reader.prefs.background"
        @change="reader.set({ background: value($event) as ReaderBackground })"
      >
        <option v-for="b in READER_BACKGROUNDS" :key="b" :value="b">
          {{ BACKGROUND_LABELS[b] }}
        </option>
      </select>
    </div>
    <div class="row">
      <label class="text" :for="id('preload')">
        <span>Pages to preload</span>
        <span class="summary"
          >Loaded ahead of the page you're on; the backend fetches more after them.</span
        >
      </label>
      <select
        :id="id('preload')"
        class="field"
        data-pref="preload"
        :value="reader.prefs.preload"
        @change="reader.set({ preload: Number(value($event)) })"
      >
        <option v-for="n in PRELOAD_COUNTS" :key="n" :value="n">{{ n }} pages</option>
      </select>
    </div>
    <div class="row">
      <label class="text" :for="id('auto-scroll-speed')">
        <span>Auto-scroll speed</span>
        <span class="summary">Long Strip: how fast its pages scroll by themselves.</span>
      </label>
      <span class="range">
        <input
          :id="id('auto-scroll-speed')"
          type="range"
          data-pref="autoScrollSpeed"
          :min="AUTO_SCROLL_SPEED.min"
          :max="AUTO_SCROLL_SPEED.max"
          :step="AUTO_SCROLL_SPEED.step"
          :value="reader.prefs.autoScrollSpeed"
          :aria-valuetext="`${reader.prefs.autoScrollSpeed} pixels per second`"
          @input="reader.set({ autoScrollSpeed: Number(value($event)) })"
        />
        <span class="amount">{{ reader.prefs.autoScrollSpeed }} px/s</span>
      </span>
    </div>
    <div class="row">
      <label class="text" :for="id('page-seconds')">
        <span>Page timer</span>
        <span class="summary">
          Single and Double pages: how long each page shows before the next one.
        </span>
      </label>
      <span class="range">
        <input
          :id="id('page-seconds')"
          type="range"
          data-pref="pageSeconds"
          :min="PAGE_TIMER.min"
          :max="PAGE_TIMER.max"
          :step="PAGE_TIMER.step"
          :value="reader.prefs.pageSeconds"
          :aria-valuetext="`${reader.prefs.pageSeconds} seconds per page`"
          @input="reader.set({ pageSeconds: Number(value($event)) })"
        />
        <span class="amount">{{ reader.prefs.pageSeconds }} s</span>
      </span>
    </div>
    <div class="row">
      <label class="text" :for="id('auto-next-chapter')">
        <span>Go on into the next chapter</span>
        <span class="summary">
          Auto-scroll and the page timer wait a moment at a chapter's end, then open the next one.
          Off, they stop there.
        </span>
      </label>
      <input
        :id="id('auto-next-chapter')"
        type="checkbox"
        class="check"
        data-pref="autoNextChapter"
        :checked="reader.prefs.autoNextChapter"
        @change="reader.set({ autoNextChapter: ($event.target as HTMLInputElement).checked })"
      />
    </div>
    <div class="row">
      <div class="text">
        <span>Reset</span>
        <span class="summary">These settings back to their defaults. Each manga's own stay.</span>
      </div>
      <button type="button" class="btn" data-action="reset-reader-prefs" @click="reader.reset()">
        Reset to defaults
      </button>
    </div>
  </div>
</template>

<style scoped>
.prefs {
  display: grid;
}

.row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-4);
  padding: 14px 20px;
}

.row + .row {
  border-top: 1px solid var(--color-border);
}

/* The modes' names are long: the dropdown goes below its label when they don't fit side by side. */
.row.mode {
  flex-wrap: wrap;
  gap: var(--space-2) var(--space-4);
}

.row.mode .text {
  flex: 1 1 200px;
}

.text {
  display: grid;
  gap: 2px;
  min-width: 0;
}

.summary {
  color: var(--color-text-secondary);
  font-size: var(--font-size-caption);
}

.field {
  flex: none;
}

.range {
  display: flex;
  flex: none;
  align-items: center;
  gap: var(--space-2);
}

.range input {
  width: 120px;
  accent-color: var(--color-accent);
}

.amount {
  min-width: 8ch;
  font-variant-numeric: tabular-nums;
  text-align: right;
}
</style>
