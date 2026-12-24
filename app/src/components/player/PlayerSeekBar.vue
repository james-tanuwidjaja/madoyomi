<script setup lang="ts">
import { computed, ref, watch } from "vue";
import type { PlaybackChapter } from "../../api/types";
import { chapterAt, formatClock } from "../../utils/player";

/**
 * The player's seek bar: where the video is, a mark where each chapter starts, and the time under the mouse. A drag
 * previews and the release jumps; `dragAt` (v-model) is the time being dragged to, else null.
 */
const props = defineProps<{
  position: number | null;
  duration: number | null;
  chapters: readonly PlaybackChapter[];
}>();
const emit = defineEmits<{ seek: [seconds: number] }>();
const dragAt = defineModel<number | null>("dragAt", { default: null });

const bar = ref<HTMLElement | null>(null);
const hoverAt = ref<number | null>(null);
const at = computed(() => dragAt.value ?? props.position);

function timeOf(e: PointerEvent): number {
  const r = bar.value?.getBoundingClientRect();
  if (!r || r.width === 0 || !props.duration) return 0;
  return Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * props.duration;
}
function onDown(e: PointerEvent) {
  if (!props.duration || e.button !== 0) return;
  bar.value?.setPointerCapture?.(e.pointerId);
  dragAt.value = timeOf(e);
}
function onMove(e: PointerEvent) {
  if (!props.duration) return;
  hoverAt.value = timeOf(e);
  if (dragAt.value !== null) dragAt.value = hoverAt.value;
}
function onUp() {
  const to = dragAt.value;
  dragAt.value = null;
  if (to !== null) emit("seek", to);
}
// another episode's bar: the time dragged to was the last one's
watch(
  () => props.duration,
  () => (dragAt.value = null),
);

const percent = (seconds: number | null) =>
  seconds != null && props.duration ? `${Math.min(100, (seconds / props.duration) * 100)}%` : "0%";
const hoverChapter = computed(() => {
  const at = chapterAt(props.chapters, hoverAt.value);
  return at === null ? "" : props.chapters[at].title;
});
</script>

<template>
  <div
    ref="bar"
    class="seek"
    role="slider"
    aria-label="Position"
    :aria-valuemin="0"
    :aria-valuemax="duration ?? 0"
    :aria-valuenow="Math.floor(at ?? 0)"
    :aria-valuetext="`${formatClock(at)} of ${formatClock(duration)}`"
    data-testid="player-seek"
    @pointerdown="onDown"
    @pointermove="onMove"
    @pointerup="onUp"
    @pointercancel="dragAt = null"
    @pointerleave="hoverAt = null"
  >
    <div class="track"><div class="fill" :style="{ width: percent(at) }" /></div>
    <span
      v-for="(c, i) in chapters"
      :key="i"
      class="mark"
      :style="{ left: percent(c.timeSeconds) }"
      :title="c.title"
    />
    <span v-if="duration" class="knob" :style="{ left: percent(at) }" />
    <span v-if="hoverAt !== null" class="hover" :style="{ left: percent(hoverAt) }">
      {{ formatClock(hoverAt)
      }}<template v-if="hoverChapter"> &middot; {{ hoverChapter }}</template>
    </span>
  </div>
</template>

<style scoped>
.seek {
  position: relative;
  flex: 1;
  min-width: 0;
  height: 22px;
  cursor: pointer;
  touch-action: none;
}

.track {
  position: absolute;
  inset: 8px 0;
  overflow: hidden;
  border-radius: var(--radius-pill);
  background: var(--color-border-strong);
}

.seek:hover .track {
  inset: 7px 0;
}

.fill {
  height: 100%;
  background: var(--color-accent);
}

.mark {
  position: absolute;
  top: 7px;
  width: 3px;
  height: 8px;
  margin-left: -1px;
  background: var(--color-text);
  opacity: 0.6;
}

.knob {
  position: absolute;
  top: 3px;
  width: 16px;
  height: 16px;
  margin-left: -8px;
  border-radius: 50%;
  background: #ffffff;
  box-shadow:
    0 0 0 1px rgb(0 0 0 / 12%),
    0 1px 4px rgb(0 0 0 / 45%);
  pointer-events: none;
}

.hover {
  position: absolute;
  bottom: 28px;
  z-index: 1;
  padding: 3px 10px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-xs);
  background: var(--color-surface-raised);
  color: var(--color-text);
  font-size: var(--font-size-caption);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  transform: translateX(-50%);
  pointer-events: none;
}
</style>
