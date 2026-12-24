<script setup lang="ts">
import { computed } from "vue";
import {
  NEUTRALS,
  colorsFor,
  deriveTheme,
  type CustomTheme,
  type ThemeMode,
} from "../utils/customTheme";
import AppIcon from "./AppIcon.vue";

/**
 * A small Madoyomi window in a theme's colours, for one mode whatever the app shows: the sidebar, a page with an
 * episode, a button, and a menu.
 */
const props = defineProps<{ theme: CustomTheme; mode: ThemeMode }>();

const style = computed(() => {
  const n = NEUTRALS[props.mode];
  const ink = (alpha: number) => `rgb(${n.ink.join(" ")} / ${alpha * 100}%)`;
  return {
    "--color-text": n.text,
    "--color-text-secondary": ink(n.secondary),
    "--color-text-tertiary": ink(n.tertiary),
    "--color-border": ink(n.border),
    "--color-border-strong": ink(n.borderStrong),
    ...deriveTheme(colorsFor(props.theme, props.mode), props.mode),
  };
});
</script>

<template>
  <span class="window" :style="style" aria-hidden="true">
    <span class="rail">
      <span class="nav active"><AppIcon name="library" :size="14" /></span>
      <span class="nav"><AppIcon name="history" :size="14" /></span>
      <span class="nav"><AppIcon name="browse" :size="14" /></span>
    </span>
    <span class="page">
      <span class="title">Library</span>
      <span class="item">
        <span>Episode 8</span>
        <span class="muted">9:40 left</span>
      </span>
      <span class="button">Continue</span>
      <span class="flyout-box">A menu, <span class="link">a link</span></span>
    </span>
  </span>
</template>

<style scoped>
.window {
  display: flex;
  height: 162px;
  overflow: hidden;
  border: 1px solid var(--color-border-strong);
  border-radius: 14px;
  background: var(--color-surface);
  color: var(--color-text);
  font-size: var(--font-size-caption);
  font-weight: var(--font-weight-regular);
  line-height: 1.35;
  text-align: left;
}

.rail {
  display: grid;
  flex: none;
  align-content: start;
  justify-items: center;
  gap: 9px;
  width: 34px;
  padding-top: 12px;
  border-right: 1px solid var(--color-border);
  background: var(--color-bg);
  color: var(--color-text-secondary);
}

.nav {
  display: grid;
  place-items: center;
  width: 26px;
  height: 17px;
  border-radius: var(--radius-pill);
}

.nav.active {
  background: var(--color-accent-soft);
  color: var(--color-accent-text);
}

.page {
  display: grid;
  flex: 1;
  align-content: start;
  gap: 7px;
  min-width: 0;
  padding: 11px 10px;
}

.title {
  font-size: 13px;
  font-weight: var(--font-weight-bold);
}

.item {
  display: grid;
  padding: 7px 8px;
  border-radius: 9px;
  background: var(--color-surface-sunken);
}

.muted {
  color: var(--color-text-tertiary);
}

.button {
  justify-self: start;
  padding: 3px 9px;
  border-radius: var(--radius-pill);
  background: var(--color-accent);
  color: var(--color-on-accent);
  font-weight: var(--font-weight-semibold);
}

.flyout-box {
  padding: 6px 8px;
  border: 1px solid var(--color-border);
  border-radius: 9px;
  background: var(--color-surface-raised);
  color: var(--color-text-secondary);
}

.link {
  color: var(--color-accent-text);
  font-weight: var(--font-weight-semibold);
}
</style>
