<script setup lang="ts">
import { computed, ref, shallowRef } from "vue";
import { RadioGroupItem, RadioGroupRoot, type AcceptableValue } from "reka-ui";
import { COLOR_THEMES, useThemeStore } from "../stores/theme";
import { themeStyle, type CustomTheme } from "../utils/customTheme";
import AppIcon from "./AppIcon.vue";
import ConfirmMenuItem from "./ConfirmMenuItem.vue";
import PopMenu from "./PopMenu.vue";
import ThemeCodeDialog from "./ThemeCodeDialog.vue";
import ThemeEditor from "./ThemeEditor.vue";

/**
 * The colour themes as a radio group: each option shows a small window in that theme's colours (in the dark or light
 * mode in use) with its name under it. The arrow keys move and choose, as in any radio group. Below the built-in ones
 * are the user's own, each with a menu (Edit, Rename, Share, Delete), and New theme and Import.
 */
defineProps<{ labelledby: string }>();

const theme = useThemeStore();

function choose(v: AcceptableValue | undefined) {
  if (typeof v === "string") theme.setColor(v);
}

const own = computed(() => theme.custom.map((t) => ({ theme: t, style: themeStyle(t) })));

const editing = ref(false);
const start = shallowRef<CustomTheme | null>(null);
const focusName = ref(false);
function edit(t: CustomTheme, name = false) {
  start.value = t;
  focusName.value = name;
  editing.value = true;
}

const codeOpen = ref(false);
const sharing = shallowRef<CustomTheme | null>(null);
function openCode(t: CustomTheme | null) {
  sharing.value = t;
  codeOpen.value = true;
}
</script>

<template>
  <RadioGroupRoot
    class="picker"
    :aria-labelledby="labelledby"
    :model-value="theme.color"
    data-testid="color-theme-picker"
    @update:model-value="choose"
  >
    <div class="themes">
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
    </div>

    <div class="own-header">
      <span class="own-title">Your themes</span>
      <button
        type="button"
        class="btn btn-small btn-plain"
        data-action="import-theme"
        @click="openCode(null)"
      >
        Import&hellip;
      </button>
    </div>
    <div class="themes" data-testid="own-themes">
      <div v-for="t in own" :key="t.theme.id" class="own" :data-own-theme="t.theme.id">
        <RadioGroupItem :value="t.theme.id" class="option" :data-color-choice="t.theme.id">
          <span class="theme-preview" :style="t.style" aria-hidden="true">
            <span class="side"><span class="mark" /></span>
            <span class="page">
              <span class="line" />
              <span class="box" />
              <span class="button" />
            </span>
          </span>
          <span class="name" :title="t.theme.name">{{ t.theme.name }}</span>
        </RadioGroupItem>
        <div class="own-menu">
          <PopMenu icon="more" :label="`${t.theme.name}: edit, share or delete`" variant="soft">
            <button type="button" class="menu-item" data-action="edit-theme" @click="edit(t.theme)">
              <AppIcon name="edit" :size="18" />Edit
            </button>
            <button
              type="button"
              class="menu-item"
              data-action="rename-theme"
              @click="edit(t.theme, true)"
            >
              <AppIcon name="rename" :size="18" />Rename
            </button>
            <button
              type="button"
              class="menu-item"
              data-action="share-theme"
              @click="openCode(t.theme)"
            >
              <AppIcon name="external" :size="18" />Share&hellip;
            </button>
            <ConfirmMenuItem
              label="Delete"
              ask="Click again to delete"
              data-action="delete-theme"
              @confirm="theme.remove(t.theme.id)"
            />
          </PopMenu>
        </div>
      </div>
      <button
        type="button"
        class="option"
        data-action="new-theme"
        @click="edit(theme.draft(), true)"
      >
        <span class="new"><AppIcon name="plus" :size="22" /></span>
        <span class="name">New theme</span>
      </button>
    </div>
  </RadioGroupRoot>

  <ThemeEditor v-model:open="editing" :start="start" :focus-name="focusName" />
  <ThemeCodeDialog v-model:open="codeOpen" :theme="sharing" @imported="(t) => edit(t)" />
</template>

<style scoped>
.picker {
  display: grid;
  gap: 14px;
}

.themes {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(122px, 1fr));
  gap: var(--space-3);
}

.own-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
}

.own-title {
  font-weight: var(--font-weight-semibold);
}

.own {
  position: relative;
  min-width: 0;
}

.own .option {
  width: 100%;
}

.own-menu {
  position: absolute;
  top: 5px;
  right: 5px;
}

.own-menu :deep(.btn) {
  width: 28px;
  min-height: 28px;
  border-color: var(--color-border-strong);
  background: var(--color-surface-raised);
}

.name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.new {
  display: grid;
  place-items: center;
  height: 62px;
  border: 1.5px dashed var(--color-control-border);
  border-radius: var(--radius-sm);
}

.option:hover .new {
  background: var(--color-surface-hover);
}

.option {
  display: grid;
  min-width: 0;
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

/*
 * A window in the theme's own colours: styles/themes.css sets the variables on .theme-preview, or the style of one of
 * the user's own. The text is tokens.css's, whatever text the theme in use has.
 */
.theme-preview {
  --color-text-secondary: light-dark(rgb(0 0 0 / 71%), rgb(255 255 255 / 76%));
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
