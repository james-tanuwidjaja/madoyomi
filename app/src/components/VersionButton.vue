<script setup lang="ts">
import { useChangelogStore } from "../stores/changelog";

/** Madoyomi's version (the slot, or "v1.0.0"), which opens the changelog. */
defineProps<{ version: string }>();
const changelog = useChangelogStore();
</script>

<template>
  <button
    type="button"
    class="version-button"
    data-action="show-changelog"
    title="See what's new in Madoyomi"
    @click="changelog.show()"
  >
    <slot>v{{ version }}</slot>
  </button>
</template>

<style scoped>
.version-button {
  padding: 0;
  border: 0;
  border-radius: var(--radius-xs);
  background: none;
  color: inherit;
  font: inherit;
  cursor: pointer;
  text-decoration: underline;
  text-decoration-color: var(--color-border-strong);
  text-underline-offset: 3px;
}

.version-button:hover {
  color: var(--color-text);
  text-decoration-color: currentcolor;
}
</style>
