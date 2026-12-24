<script setup lang="ts">
import AppIcon from "./AppIcon.vue";

/**
 * A details page's library button: "Add to library", or "In library", which offers "Remove" while it is pointed at or
 * focused, so it is clear what a click does. `main`: adding is the page's main action (nothing to continue).
 */
defineProps<{ inLibrary: boolean; disabled?: boolean; main?: boolean }>();
const emit = defineEmits<{ toggle: [] }>();
</script>

<template>
  <button
    v-if="inLibrary"
    type="button"
    class="btn btn-tonal saved"
    :disabled="disabled"
    data-action="library"
    aria-label="Remove from library"
    title="Remove from library"
    @click="emit('toggle')"
  >
    <span class="now" data-testid="in-library"><AppIcon name="check" :size="18" />In library</span>
    <span class="then"><AppIcon name="trash" :size="18" />Remove</span>
  </button>
  <button
    v-else
    type="button"
    class="btn"
    :class="{ 'btn-accent': main }"
    :disabled="disabled"
    data-action="library"
    @click="emit('toggle')"
  >
    <AppIcon name="plus" :size="18" />Add to library
  </button>
</template>

<style scoped>
/* Both labels take the same place, so the button keeps its width */
.saved {
  display: inline-grid;
}

.now,
.then {
  display: inline-flex;
  grid-area: 1 / 1;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
}

.then {
  visibility: hidden;
}

.saved:is(:hover, :focus-visible):not(:disabled) {
  background: var(--color-danger-surface);
  color: var(--color-danger);
}

.saved:is(:hover, :focus-visible):not(:disabled) .now {
  visibility: hidden;
}

.saved:is(:hover, :focus-visible):not(:disabled) .then {
  visibility: visible;
}
</style>
