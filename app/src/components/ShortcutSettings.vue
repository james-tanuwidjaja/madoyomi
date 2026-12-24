<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue";
import { SHORTCUT_SCOPES, useShortcutsStore, type ShortcutScope } from "../stores/shortcuts";
import {
  comboLabel,
  comboOf,
  MAX_KEYS,
  reservedReason,
  type ShortcutAction,
} from "../utils/shortcuts";

/**
 * The shortcuts of one place (`scope`: the player, the reader), each with its keys. A click on a key waits for the new
 * one; a key another shortcut has moves here only after a yes. The slot says where these shortcuts work.
 */
const props = defineProps<{ scope: ShortcutScope }>();

const shortcuts = useShortcutsStore();
const place = computed(() => SHORTCUT_SCOPES[props.scope]);
const actions = computed(() =>
  place.value.actions.map((a) => ({
    ...a,
    keys: shortcuts.keys(props.scope, a.id),
    changed: !shortcuts.isDefault(props.scope, a.id),
  })),
);
const anyChanged = computed(() => actions.value.some((a) => a.changed));

/** The key being set: the action, and which of its keys (`index` past the last one: a new key). */
const recording = ref<{ id: string; index: number } | null>(null);
/** Why the key just pressed can't be used. */
const refused = ref<string | null>(null);
/** The key just pressed belongs to another shortcut. */
const conflict = ref<{ combo: string; owner: ShortcutAction } | null>(null);
const confirmReset = ref(false);

const root = ref<HTMLElement | null>(null);
const isRecording = (id: string, index?: number) =>
  recording.value?.id === id && (index === undefined || recording.value.index === index);

function start(id: string, index: number) {
  if (isRecording(id, index)) return stop();
  confirmReset.value = false;
  refused.value = null;
  conflict.value = null;
  recording.value = { id, index };
}
function stop() {
  recording.value = null;
  refused.value = null;
  conflict.value = null;
}

function assign(combo: string) {
  const r = recording.value;
  if (!r) return;
  const keys = [...shortcuts.keys(props.scope, r.id)];
  keys[r.index] = combo;
  shortcuts.setKeys(props.scope, r.id, keys);
  stop();
}
function removeKey() {
  const r = recording.value;
  if (!r) return;
  const keys = shortcuts.keys(props.scope, r.id).filter((_, i) => i !== r.index);
  shortcuts.setKeys(props.scope, r.id, keys);
  stop();
}

/** While a key is being set, every key is for it: the page and the app get none. */
function onKey(e: KeyboardEvent) {
  const r = recording.value;
  if (!r) return;
  // the buttons of the question are used with the keyboard too
  if (conflict.value && (e.key === "Tab" || e.key === "Enter" || e.key === " ")) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  if (e.repeat) return;
  if (e.key === "Escape") return stop();
  const combo = comboOf(e);
  if (!combo) return;
  conflict.value = null;
  refused.value = reservedReason(combo);
  if (refused.value) return;
  const owner = shortcuts.owner(props.scope, combo);
  if (owner?.id === r.id) stop();
  else if (owner) conflict.value = { combo, owner };
  else assign(combo);
}
function onPointer(e: PointerEvent) {
  const row = root.value?.querySelector('[data-recording="true"]');
  if (!(e.target instanceof Node) || !row?.contains(e.target)) stop();
}
function unlisten() {
  window.removeEventListener("keydown", onKey, true);
  window.removeEventListener("pointerdown", onPointer, true);
  window.removeEventListener("blur", stop);
}
watch(
  () => recording.value !== null,
  (on) => {
    unlisten();
    if (!on) return;
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("pointerdown", onPointer, true);
    window.addEventListener("blur", stop);
  },
);
onBeforeUnmount(unlisten);

// What to do now is below the row, which can be the last one on the screen
watch([recording, conflict], async () => {
  await nextTick();
  root.value?.querySelector(".hint")?.scrollIntoView?.({ block: "nearest" });
});

function resetAll() {
  shortcuts.resetAll(props.scope);
  confirmReset.value = false;
}
</script>

<template>
  <div ref="root" class="card" :data-testid="`shortcuts-${scope}`">
    <div class="row head">
      <div class="text">
        <h3>{{ place.label }}</h3>
        <span class="summary">Click a key to change it. <slot /></span>
      </div>
      <div v-if="confirmReset" class="keys">
        <button type="button" class="btn" @click="confirmReset = false">Cancel</button>
        <button
          type="button"
          class="btn btn-accent"
          data-action="confirm-reset-shortcuts"
          @click="resetAll"
        >
          Reset them all
        </button>
      </div>
      <button
        v-else
        type="button"
        class="btn"
        data-action="reset-shortcuts"
        :disabled="!anyChanged"
        @click="confirmReset = true"
      >
        Reset all
      </button>
    </div>

    <div
      v-for="a in actions"
      :key="a.id"
      class="row"
      :data-shortcut="a.id"
      :data-recording="isRecording(a.id)"
    >
      <span class="name">{{ a.label }}</span>
      <div class="keys">
        <button
          v-if="a.changed"
          type="button"
          class="btn btn-small btn-plain"
          title="Back to the default"
          :aria-label="`Reset ${a.label}`"
          data-action="reset-shortcut"
          @click="
            stop();
            shortcuts.reset(scope, a.id);
          "
        >
          Reset
        </button>
        <button
          v-for="(k, i) in a.keys"
          :key="k"
          type="button"
          class="key"
          :class="{ on: isRecording(a.id, i) }"
          :aria-label="`${a.label}: ${comboLabel(k)}. Change this key`"
          @click="start(a.id, i)"
        >
          {{ isRecording(a.id, i) ? "Press a key" : comboLabel(k) }}
        </button>
        <button
          v-if="a.keys.length < MAX_KEYS"
          type="button"
          class="key add"
          :class="{ on: isRecording(a.id, a.keys.length) }"
          :aria-label="`${a.label}: add a key`"
          title="Add a key"
          data-action="add-key"
          @click="start(a.id, a.keys.length)"
        >
          {{ isRecording(a.id, a.keys.length) ? "Press a key" : a.keys.length ? "+" : "Set a key" }}
        </button>
      </div>

      <div
        v-if="isRecording(a.id)"
        class="hint callout"
        :class="{ warn: conflict || refused }"
        role="status"
        data-testid="shortcut-hint"
      >
        <template v-if="conflict">
          <span
            >{{ comboLabel(conflict.combo) }} is already used for &ldquo;{{
              conflict.owner.label
            }}&rdquo;, which would lose it.</span
          >
          <button type="button" class="btn btn-small" @click="stop()">Cancel</button>
          <button
            type="button"
            class="btn btn-small btn-accent"
            data-action="use-key-here"
            @click="assign(conflict.combo)"
          >
            Use it here
          </button>
        </template>
        <template v-else>
          <span>{{ refused ?? "Press the new key, with Ctrl, Alt or Shift if you like." }}</span>
          <button
            v-if="recording!.index < a.keys.length"
            type="button"
            class="btn btn-small"
            data-action="remove-key"
            @click="removeKey"
          >
            Remove this key
          </button>
          <button type="button" class="btn btn-small" @click="stop()">Cancel (Esc)</button>
        </template>
      </div>
    </div>
  </div>
</template>

<style scoped>
.card {
  display: grid;
}

.card > * + * {
  border-top: 1px solid var(--color-border);
}

.row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 20px;
  min-height: 56px;
  padding: 8px 24px;
}

.head {
  flex-wrap: nowrap;
  padding: 18px 24px;
}

.head .btn {
  flex: none;
}

.text {
  display: grid;
  gap: 2px;
}

h3 {
  margin: 0;
  font-size: var(--font-size-body);
  font-weight: var(--font-weight-semibold);
}

.summary {
  color: var(--color-text-tertiary);
  font-size: 13px;
}

.keys {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}

.key {
  min-width: 40px;
  min-height: 34px;
  padding: 0 14px;
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-xs);
  background: var(--color-fill);
  color: var(--color-text);
  font: inherit;
  font-size: 13px;
  font-weight: var(--font-weight-semibold);
  cursor: pointer;
}

.key:hover {
  background: var(--color-fill-hover);
}

.key.add {
  border-style: dashed;
  background: transparent;
  color: var(--color-text-secondary);
}

.key.on {
  border-color: var(--color-accent-text);
  background: var(--color-accent-soft);
  color: var(--color-accent-text);
}

.hint {
  display: flex;
  flex-basis: 100%;
  align-items: center;
  gap: var(--space-2);
  margin-bottom: 8px;
}

.hint span {
  flex: 1;
}
</style>
