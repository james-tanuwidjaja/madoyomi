<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import type { Chapter } from "../../api/types";
import { useShortcutsStore } from "../../stores/shortcuts";
import { AUTO_SCROLL_SPEED, PAGE_TIMER } from "../../utils/autoScroll";
import type { ReadingDirection } from "../../utils/pagedNav";
import {
  isStrip,
  MODE_LABELS,
  READER_MODES,
  type ReaderLook,
  type ReaderMode,
} from "../../utils/readerSettings";
import type { ReaderShortcutId } from "../../utils/readerShortcuts";
import { withKeys } from "../../utils/shortcuts";
import PlayerIcon, { type PlayerIconName } from "../PlayerIcon.vue";
import PageSlider from "./PageSlider.vue";

/**
 * The reader's controls below the page or over it (`look`), laid out as the player's: the page slider and a row of
 * icon buttons, or in the classic look all of it in one row, so the bar takes little of the page's height. Each
 * button's tooltip names it, with its keys. The chapters and the pace (auto-scroll's speed in the strips, seconds per
 * page in Single and Double) open above their buttons (`menu`, v-model: the open one).
 *
 * Reading right to left, the slider fills from the right and the next chapter's button is the left one, where the
 * reading goes. The direction is the paged modes' only, Shift is Double's. The mode and the direction are the manga's
 * own (the reader saves them); Shift stays for the session.
 */
type ReaderMenu = "chapters" | "pace";

const props = defineProps<{
  look: ReaderLook;
  /** The page index shown; a transition panel shows as the nearest page. */
  position: number;
  pageCount: number;
  direction: ReadingDirection;
  mode: ReaderMode;
  /** The double-page "shift by one". */
  shift: boolean;
  /** The spread shown (its first and last page), in the double-page mode. */
  spread?: readonly [number, number] | null;
  /** In reading order. */
  chapters: readonly Chapter[];
  chapterId: number;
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
  seek: [index: number];
  previousChapter: [];
  nextChapter: [];
  openChapter: [id: number];
  toggleDirection: [];
  setMode: [mode: ReaderMode];
  toggleShift: [];
  toggleFullscreen: [];
  openSettings: [];
  toggleAutoScroll: [];
  setSpeed: [pxPerSecond: number];
  setPageSeconds: [seconds: number];
}>();
const menu = defineModel<ReaderMenu | null>("menu", { default: null });

const shortcuts = useShortcutsStore();

const MODE_ICONS: Record<ReaderMode, PlayerIconName> = {
  paged: "single",
  double: "double",
  webtoon: "strip",
  "longstrip-manga": "stripGap",
};

const paged = computed(() => !isStrip(props.mode));
/** The slider's and the chapter buttons' order: the reading direction in the paged modes, left to right in the strips. */
const flow = computed(() => (paged.value ? props.direction : "ltr"));

const page = computed(() =>
  props.pageCount === 0 ? 0 : Math.min(Math.max(props.position, 0), props.pageCount - 1) + 1,
);
const label = computed(() => {
  if (props.position >= props.pageCount && props.pageCount > 0) {
    return `End \u00b7 ${props.pageCount} pages`;
  }
  const s = props.spread;
  const shown = s && s[1] > s[0] ? `${s[0] + 1}\u2013${s[1] + 1}` : `${page.value}`;
  return `${shown} / ${props.pageCount}`;
});

function title(name: string, ...ids: ReaderShortcutId[]): string {
  return withKeys(
    name,
    ids.flatMap((id) => shortcuts.keys("reader", id)),
  );
}

/** The two chapter buttons, left and right. */
const chapterButtons = computed(() => {
  const previous = {
    action: "previous-chapter",
    label: "Previous chapter",
    title: title("Previous chapter", "previousChapter"),
    disabled: !props.hasPrevious,
    run: () => emit("previousChapter"),
  };
  const next = {
    action: "next-chapter",
    label: "Next chapter",
    title: title("Next chapter", "nextChapter"),
    disabled: !props.hasNext,
    run: () => emit("nextChapter"),
  };
  return flow.value === "rtl" ? { left: next, right: previous } : { left: previous, right: next };
});

/** What auto-scroll's button and its pace are about: the strip's speed, or the page timer's seconds. */
const pace = computed(() =>
  paged.value
    ? {
        range: PAGE_TIMER,
        value: props.pageSeconds,
        what: "the page timer",
        label: "Seconds per page",
        text: `${props.pageSeconds} s`,
        spoken: `${props.pageSeconds} seconds per page`,
      }
    : {
        range: AUTO_SCROLL_SPEED,
        value: props.speed,
        what: "auto-scroll",
        label: "Auto-scroll speed",
        text: `${props.speed} px/s`,
        spoken: `${props.speed} pixels per second`,
      },
);
const autoLabel = computed(() => `${props.running ? "Pause" : "Start"} ${pace.value.what}`);

const directionLabel = computed(() =>
  props.direction === "rtl"
    ? "Right to left, switch to left to right"
    : "Left to right, switch to right to left",
);
const fullscreenLabel = computed(() => (props.fullscreen ? "Exit fullscreen" : "Fullscreen"));

function onPace(event: Event) {
  const v = Number((event.target as HTMLInputElement).value);
  if (paged.value) emit("setPageSeconds", v);
  else emit("setSpeed", v);
}

function toggleMenu(m: ReaderMenu) {
  menu.value = menu.value === m ? null : m;
}

function onChapter(id: number) {
  menu.value = null;
  if (id !== props.chapterId) emit("openChapter", id);
}

/** Once a pointer lets the slider go, the keys are the reader's again (Tab still focuses the slider). */
function releaseSlider(event: Event) {
  (event.target as HTMLElement).blur();
}

// A long list opens at the chapter that is read
const list = ref<HTMLElement | null>(null);
watch(menu, async (m) => {
  if (m !== "chapters") return;
  await nextTick();
  list.value?.querySelector('[aria-checked="true"]')?.scrollIntoView?.({ block: "center" });
});
</script>

<template>
  <div v-if="look === 'over'" class="line">
    <PageSlider :page="page" :page-count="pageCount" :flow="flow" @seek="emit('seek', $event)" />
  </div>

  <div class="row" :class="look">
    <button
      type="button"
      class="btn btn-icon btn-plain"
      :title="chapterButtons.left.title"
      :aria-label="chapterButtons.left.label"
      :data-action="chapterButtons.left.action"
      :disabled="chapterButtons.left.disabled"
      @click="chapterButtons.left.run"
    >
      <PlayerIcon name="previous" />
    </button>
    <button
      type="button"
      class="btn btn-icon btn-plain play"
      :title="title(autoLabel, 'autoScroll')"
      :aria-label="autoLabel"
      data-action="auto-scroll"
      @click="emit('toggleAutoScroll')"
    >
      <PlayerIcon :name="running ? 'pause' : 'play'" />
    </button>
    <button
      type="button"
      class="btn btn-icon btn-plain"
      :title="chapterButtons.right.title"
      :aria-label="chapterButtons.right.label"
      :data-action="chapterButtons.right.action"
      :disabled="chapterButtons.right.disabled"
      @click="chapterButtons.right.run"
    >
      <PlayerIcon name="next" />
    </button>
    <div class="anchor">
      <button
        type="button"
        class="btn btn-plain wide pace"
        :class="{ open: menu === 'pace' }"
        :title="title(pace.label, 'slower', 'faster')"
        :aria-label="`${pace.label}: ${pace.spoken}`"
        :aria-expanded="menu === 'pace'"
        data-action="pace"
        data-testid="auto-scroll-amount"
        @click="toggleMenu('pace')"
      >
        {{ pace.text }}
      </button>
      <label
        v-if="menu === 'pace'"
        class="flyout controls-menu pace-menu"
        data-state="open"
        data-testid="auto-scroll-menu"
      >
        <span>{{ pace.label }}</span>
        <input
          type="range"
          :min="pace.range.min"
          :max="pace.range.max"
          :step="pace.range.step"
          :value="pace.value"
          :aria-valuetext="pace.spoken"
          data-testid="auto-scroll-pace"
          @input="onPace"
          @pointerup="releaseSlider"
        />
      </label>
    </div>
    <span class="time count" data-testid="page-count">{{ label }}</span>
    <PageSlider
      v-if="look === 'classic'"
      :page="page"
      :page-count="pageCount"
      :flow="flow"
      @seek="emit('seek', $event)"
    />
    <span v-else class="spacer" />

    <div class="modes" role="group" aria-label="Reading mode" data-testid="reader-modes">
      <button
        v-for="m in READER_MODES"
        :key="m"
        type="button"
        class="btn btn-icon btn-plain mode"
        :title="MODE_LABELS[m]"
        :aria-label="MODE_LABELS[m]"
        :aria-pressed="mode === m"
        :data-action="`mode-${m}`"
        @click="emit('setMode', m)"
      >
        <PlayerIcon :name="MODE_ICONS[m]" />
      </button>
    </div>
    <button
      v-if="paged"
      type="button"
      class="btn btn-icon btn-plain"
      :title="directionLabel"
      :aria-label="directionLabel"
      data-action="direction"
      @click="emit('toggleDirection')"
    >
      <PlayerIcon :name="direction" />
    </button>
    <button
      v-if="mode === 'double'"
      type="button"
      class="btn btn-icon btn-plain mode"
      title="Shift the pairs by one page"
      aria-label="Shift the pairs by one page"
      :aria-pressed="shift"
      data-action="shift"
      @click="emit('toggleShift')"
    >
      <PlayerIcon name="shift" />
    </button>
    <div class="anchor">
      <button
        type="button"
        class="btn btn-icon btn-plain"
        :class="{ open: menu === 'chapters' }"
        title="Chapters"
        aria-label="Chapters"
        :aria-expanded="menu === 'chapters'"
        :disabled="chapters.length === 0"
        data-action="chapters"
        @click="toggleMenu('chapters')"
      >
        <PlayerIcon name="list" />
      </button>
      <div
        v-if="menu === 'chapters'"
        ref="list"
        class="flyout menu controls-menu chapters-menu"
        data-state="open"
        role="menu"
        aria-label="Chapters"
        data-testid="reader-chapters-menu"
      >
        <button
          v-for="c in chapters"
          :key="c.id"
          type="button"
          class="menu-item"
          :class="{ read: c.isRead }"
          role="menuitemradio"
          :aria-checked="c.id === chapterId"
          :data-state="c.id === chapterId ? 'checked' : undefined"
          :data-chapter="c.id"
          @click="onChapter(c.id)"
        >
          <span class="chapter-name">{{ c.name }}</span>
        </button>
      </div>
    </div>
    <button
      type="button"
      class="btn btn-icon btn-plain"
      title="Reader settings"
      aria-label="Reader settings"
      data-action="settings"
      @click="emit('openSettings')"
    >
      <PlayerIcon name="settings" />
    </button>
    <button
      type="button"
      class="btn btn-icon btn-plain"
      :title="title(fullscreenLabel, 'fullscreen')"
      :aria-label="fullscreenLabel"
      data-action="fullscreen"
      @click="emit('toggleFullscreen')"
    >
      <PlayerIcon :name="fullscreen ? 'fullscreenExit' : 'fullscreen'" />
    </button>
  </div>
</template>

<style scoped>
/* What the player's controls share is in styles/controls.css */
.classic .play {
  order: -1;
}

.count {
  min-width: 8ch;
  margin: 0 var(--space-2);
  text-align: center;
}

.pace {
  min-width: 76px;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}

.modes {
  display: flex;
  flex: none;
  gap: 2px;
  margin: 0 var(--space-1);
  border-radius: var(--radius-pill);
  background: var(--color-fill);
}

.over .mode[aria-pressed="true"] {
  background: #ffffff;
  color: #18181b;
}

.classic .mode[aria-pressed="true"] {
  background: var(--color-accent);
  color: var(--color-on-accent);
}

.pace-menu {
  left: 50%;
  display: grid;
  gap: var(--space-2);
  width: 260px;
  color: var(--color-text);
  font-weight: var(--font-weight-semibold);
  translate: -50% 0;
}

.chapters-menu {
  right: -40px;
}

.chapter-name {
  overflow: hidden;
  max-width: 340px;
  text-overflow: ellipsis;
}

.read:not([data-state="checked"]) {
  color: var(--color-text-tertiary);
}
</style>
