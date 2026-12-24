<script setup lang="ts">
import { RadioGroupItem, RadioGroupRoot, type AcceptableValue } from "reka-ui";
import { COLOR_THEMES, useThemeStore, type ColorTheme } from "../stores/theme";

/**
 * The colour themes as a radio group: each option shows a small window in that theme's colours (in the dark or light
 * mode in use) with its name under it. The arrow keys move and choose, as in any radio group.
 */
defineProps<{ labelledby: string }>();

const theme = useThemeStore();

function choose(v: AcceptableValue | undefined) {
  if (typeof v === "string") theme.setColor(v as ColorTheme);
}
</script>

<template>
  <RadioGroupRoot
    class="themes"
    :aria-labelledby="labelledby"
    :model-value="theme.color"
    data-testid="color-theme-picker"
    @update:model-value="choose"
  >
    <RadioGroupItem
      v-for="t in COLOR_THEMES"
      :key="t.id"
      :value="t.id"
      class="option"
      :data-color-choice="t.id"
    >
      <span class="theme-preview" :data-color-theme="t.id" aria-hidden="true">
        <span class="side"><span class="mark" /></span>
        <span class="page">
          <span class="line" />
          <span class="box" />
          <span class="button" />
        </span>
      </span>
      <span class="name">{{ t.name }}</span>
    </RadioGroupItem>
  </RadioGroupRoot>
</template>

<style scoped>
.themes {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(104px, 1fr));
  gap: var(--space-3);
}

.option {
  display: grid;
  gap: var(--space-2);
  padding: 0;
  border: 0;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--color-text-secondary);
  font: inherit;
  text-align: center;
  cursor: pointer;
}

.option:hover {
  color: var(--color-text);
}

.option[data-state="checked"] {
  color: var(--color-text);
  font-weight: var(--font-weight-semibold);
}

/* A window in the theme's own colours: styles/themes.css sets the variables on .theme-preview. */
.theme-preview {
  display: flex;
  height: 62px;
  overflow: hidden;
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-sm);
  background: var(--color-surface);
}

.side {
  flex: none;
  width: 26%;
  padding: 8px 5px;
  border-right: 1px solid var(--color-border);
  background: var(--color-bg);
}

.mark {
  display: block;
  height: 7px;
  border-radius: var(--radius-pill);
  background: var(--color-accent-soft);
}

.page {
  display: flex;
  flex: 1;
  flex-direction: column;
  align-items: flex-start;
  gap: 5px;
  padding: 8px;
}

.line {
  width: 55%;
  height: 5px;
  border-radius: var(--radius-pill);
  background: var(--color-text-secondary);
}

.box {
  align-self: stretch;
  flex: 1;
  border-radius: 6px;
  background: var(--color-surface-sunken);
}

.button {
  width: 45%;
  height: 11px;
  border-radius: var(--radius-pill);
  background: var(--color-accent);
}

.option[data-state="checked"] .theme-preview {
  outline: 2px solid var(--color-accent);
  outline-offset: 2px;
}
</style>
