<script setup lang="ts">
import { computed, ref } from "vue";
import type { ReadingDirection } from "../../utils/pagedNav";

/**
 * The reader's page slider, drawn as the player's seek bar: a native range input (its keys, and Tab, work), filled from
 * the side the reading starts at, with the page under the mouse above it. Once a pointer lets it go, the keys are the
 * reader's again.
 */
const props = defineProps<{
  /** From 1. */
  page: number;
  pageCount: number;
  flow: ReadingDirection;
}>();
const emit = defineEmits<{ seek: [index: number] }>();

/** Half the knob: its centre goes from here to here from the other end. */
const KNOB = 8;
const last = computed(() => Math.max(props.pageCount, 1));
const filled = computed(() => (last.value > 1 ? (props.page - 1) / (last.value - 1) : 1));

const hover = ref<{ x: number; page: number } | null>(null);
function onMove(e: PointerEvent) {
  const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
  if (props.pageCount <= 1 || r.width <= 2 * KNOB) return;
  const x = Math.min(1, Math.max(0, (e.clientX - r.left - KNOB) / (r.width - 2 * KNOB)));
  const at = props.flow === "rtl" ? 1 - x : x;
  hover.value = { x: e.clientX - r.left, page: Math.round(at * (last.value - 1)) + 1 };
}
</script>

<template>
  <div class="pages" @pointermove="onMove" @pointerleave="hover = null">
    <input
      type="range"
      min="1"
      :max="last"
      :value="page"
      :dir="flow"
      :disabled="pageCount <= 1"
      :style="{
        '--to': flow === 'rtl' ? 'to left' : 'to right',
        '--filled': `calc(${KNOB}px + ${filled} * (100% - ${2 * KNOB}px))`,
      }"
      aria-label="Page"
      :aria-valuetext="`Page ${page} of ${pageCount}`"
      data-testid="page-slider"
      @input="emit('seek', Number(($event.target as HTMLInputElement).value) - 1)"
      @pointerup="($event.target as HTMLElement).blur()"
    />
    <span v-if="hover" class="hover" :style="{ left: `${hover.x}px` }">Page {{ hover.page }}</span>
  </div>
</template>

<style scoped>
.pages {
  position: relative;
  flex: 1;
  min-width: 80px;
  height: 22px;
}

input {
  display: block;
  width: 100%;
  height: 22px;
  margin: 0;
  background: transparent;
  cursor: pointer;
  appearance: none;
}

input:disabled {
  cursor: default;
}

input::-webkit-slider-runnable-track {
  height: 6px;
  border-radius: var(--radius-pill);
  background: linear-gradient(
    var(--to),
    var(--color-accent) var(--filled),
    var(--color-border-strong) var(--filled)
  );
}

input::-webkit-slider-thumb {
  width: 16px;
  height: 16px;
  margin-top: -5px;
  border-radius: 50%;
  background: #ffffff;
  box-shadow:
    0 0 0 1px rgb(0 0 0 / 12%),
    0 1px 4px rgb(0 0 0 / 45%);
  appearance: none;
}

input:focus-visible {
  border-radius: var(--radius-pill);
  outline: 2px solid var(--color-focus);
  outline-offset: 2px;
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
