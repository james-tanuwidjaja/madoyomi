<script setup lang="ts">
import type { RouteLocationRaw } from "vue-router";
import { useBack } from "../composables/useBack";
import AppIcon from "./AppIcon.vue";
import ShellSlot from "./ShellSlot.vue";

/**
 * A page: the title row (with optional actions) and the content below it. With `fill`, the page takes the window's
 * height and its last child gets what's left, for a page with its own scroll area (a virtualized list). Without a
 * title or actions there is no title row (a details page has its own heading), and `hideTitle` keeps the title for
 * screen readers only (the Library's tabs say where you are). With `back`, a page below a section (a source, Migrate)
 * has a Back button before its title: to the page before, else to `back`. A page takes the window's width, so lists
 * and grids use a maximized window; a `narrow` one (a form, Settings) stays at most 1040 px wide.
 *
 * The `search` and `top` slots go to the shell's top bar: the page's search box, and its main action.
 */
const props = defineProps<{
  title?: string;
  subtitle?: string;
  fill?: boolean;
  narrow?: boolean;
  hideTitle?: boolean;
  back?: RouteLocationRaw;
}>();

defineSlots<{
  default(): unknown;
  actions(): unknown;
  search(): unknown;
  top(): unknown;
}>();

const nav = useBack();
</script>

<template>
  <section class="page" :class="{ fill, narrow }">
    <ShellSlot v-if="$slots.search" name="search"><slot name="search" /></ShellSlot>
    <ShellSlot v-if="$slots.top" name="actions"><slot name="top" /></ShellSlot>
    <div v-if="title && hideTitle" class="sr-only">
      <h1>{{ title }}</h1>
      <p v-if="subtitle">{{ subtitle }}</p>
    </div>
    <header v-else-if="title || $slots.actions || props.back !== undefined" class="page-header">
      <button
        v-if="props.back !== undefined"
        type="button"
        class="btn btn-icon back"
        data-action="back"
        title="Back"
        @click="nav.back(props.back)"
      >
        <AppIcon name="back" />
        <span class="sr-only">Back</span>
      </button>
      <div class="titles">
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
  gap: 20px;
  min-width: 0;
  padding: 10px 36px var(--space-6);
}

.page > * {
  min-width: 0;
}

.page.narrow {
  max-width: 1112px;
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

.page-header {
  display: flex;
  flex: none;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-3) var(--space-4);
}

.titles {
  flex: 1;
  min-width: 200px;
}

h1 {
  margin: 0;
  font-family: var(--font-family-display);
  font-size: var(--font-size-title);
  font-weight: var(--font-weight-bold);
  letter-spacing: -0.01em;
  line-height: 1.25;
  overflow-wrap: anywhere;
}

.subtitle {
  margin: 2px 0 0;
  color: var(--color-text-tertiary);
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}
</style>
