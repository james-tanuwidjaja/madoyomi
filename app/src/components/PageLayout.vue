<script setup lang="ts">
import type { RouteLocationRaw } from "vue-router";
import { useBack } from "../composables/useBack";

/**
 * A page: the title row (with optional actions) and the content below it. With `fill`, the page takes the window's
 * height and its last child gets what's left, for a page with its own scroll area (a virtualized list). Without a
 * title or actions there is no title row (a details page has its own heading). With `back`, a page below a section
 * (a details page, a source) has a Back button above it: to the page before, else to `back`. A page takes the window's
 * width, so lists and grids use a maximized window; a `narrow` one (a form, Settings) stays at most 1200 px wide.
 */
const props = defineProps<{
  title?: string;
  subtitle?: string;
  fill?: boolean;
  narrow?: boolean;
  back?: RouteLocationRaw;
}>();

const nav = useBack();
</script>

<template>
  <section class="page" :class="{ fill, narrow }">
    <div v-if="props.back !== undefined" class="back-row">
      <button type="button" class="back" data-action="back" @click="nav.back(props.back)">
        <svg
          width="16"
          height="16"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          stroke-width="1.4"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M13 8H3M7.5 3.5L3 8l4.5 4.5" />
        </svg>
        <span>Back</span>
      </button>
    </div>
    <header v-if="title || $slots.actions" class="page-header">
      <div>
        <h1 v-if="title">{{ title }}</h1>
        <p v-if="subtitle" class="subtitle">{{ subtitle }}</p>
      </div>
      <div v-if="$slots.actions" class="actions"><slot name="actions" /></div>
    </header>
    <slot />
  </section>
</template>

<style scoped>
.page {
  display: grid;
  align-content: start;
  gap: var(--space-4);
  padding: var(--space-5) var(--space-6);
}

.page.narrow {
  max-width: 1200px;
}

.page.fill {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  padding-bottom: 0;
}

.page.fill > :deep(:last-child) {
  flex: 1;
  min-height: 0;
}

.back-row {
  display: flex;
  flex: none;
  /* Close to the content below it, the button's own padding lines its arrow up with the page's edge */
  margin: calc(-1 * var(--space-2)) 0 calc(-1 * var(--space-2)) calc(-1 * var(--space-2));
}

.back {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  min-height: var(--control-height);
  padding: 0 var(--space-2);
  border: 0;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--color-text-secondary);
  font: inherit;
  cursor: pointer;
  transition: background-color var(--duration-fast) var(--easing-standard);
}

.back:hover {
  background: var(--color-surface-hover);
  color: var(--color-text);
}

.back:active {
  background: var(--color-surface-pressed);
}

.page-header {
  display: flex;
  flex: none;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--space-4);
}

h1 {
  margin: 0;
  font-family: var(--font-family-display);
  font-size: var(--font-size-title);
  font-weight: var(--font-weight-semibold);
}

.subtitle {
  margin: var(--space-1) 0 0;
  color: var(--color-text-secondary);
}

.actions {
  display: flex;
  gap: var(--space-2);
}
</style>
