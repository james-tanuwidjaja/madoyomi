<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useTemplateRef, watch } from "vue";
import {
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogPortal,
  DialogRoot,
  DialogTitle,
  SwitchRoot,
  SwitchThumb,
  ToggleGroupItem,
  ToggleGroupRoot,
  type AcceptableValue,
} from "reka-ui";
import { useThemeStore } from "../stores/theme";
import {
  THEME_MODES,
  THEME_NAME_MAX,
  colorsFor,
  modeOf,
  partColor,
  splitModes,
  themeChanges,
  type CustomTheme,
  type EXTRA_PARTS,
  type ThemeColors,
  type ThemeMode,
  type ThemePart,
} from "../utils/customTheme";
import AppIcon from "./AppIcon.vue";
import ColorField from "./ColorField.vue";
import ThemePreview from "./ThemePreview.vue";

/**
 * The editor of one of the user's own colour themes: a side sheet without the usual veil, because the app behind it
 * shows the draft (`theme.preview`), in the mode of the preview that is picked. Simple has two colours and Advanced
 * every part, for both modes or for each. Save keeps the draft and uses it; Cancel and Escape bring back what was in
 * use. A click outside does nothing, so a slip doesn't lose the draft.
 */
const props = defineProps<{ start: CustomTheme | null; focusName?: boolean }>();
const open = defineModel<boolean>("open", { required: true });

const theme = useThemeStore();

const clone = (t: CustomTheme): CustomTheme => JSON.parse(JSON.stringify(t)) as CustomTheme;
const draft = ref<CustomTheme>(theme.draft());
const mode = ref<ThemeMode>("dark");
/** Advanced's colours for each mode while Simple is on, to go back to them if Simple changed nothing. */
let aside: Pick<CustomTheme, "colors" | "modes"> | null = null;

function currentMode(): ThemeMode {
  if (theme.choice !== "system") return theme.choice;
  return window.matchMedia?.("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

watch(
  open,
  (isOpen) => {
    if (!isOpen) return;
    draft.value = clone(props.start ?? theme.draft());
    mode.value = currentMode();
    aside = null;
  },
  { immediate: true },
);
watch(
  [open, draft, mode],
  () => (theme.preview = open.value ? { theme: clone(draft.value), mode: mode.value } : null),
  { immediate: true, deep: true },
);
onBeforeUnmount(() => (theme.preview = null));

const title = computed(() => (draft.value.id ? "Edit theme" : "New theme"));
const MODE_LABELS: Record<ThemeMode, string> = { dark: "Dark", light: "Light" };

const ACCENTS = [
  "#0a6cff",
  "#cfabf9",
  "#6adacd",
  "#f79ec5",
  "#ff8a5c",
  "#ffd166",
  "#8fd14f",
  "#e5484d",
];
const BACKGROUNDS = [
  "#18181b",
  "#000000",
  "#1a1623",
  "#0f1b1e",
  "#241a14",
  "#152016",
  "#f8f8f9",
  "#fff6ea",
];
const EXTRAS: { part: (typeof EXTRA_PARTS)[number]; label: string; hint: string; reset: string }[] =
  [
    {
      part: "sidebar",
      label: "Sidebar",
      hint: "The bar at the left",
      reset: "Match the page again",
    },
    {
      part: "menus",
      label: "Menus and dialogs",
      hint: "What opens over a page",
      reset: "Match the page again",
    },
    {
      part: "text",
      label: "Text",
      hint: "Titles, and the greys made from it",
      reset: "Use the usual text again",
    },
  ];

/** The colours being picked: the mode's own, or the ones for both. */
const colors = computed<ThemeColors>(() => draft.value.modes?.[mode.value] ?? draft.value.colors);

function setPart(part: ThemePart, color: string) {
  colors.value[part] = color;
}

function setLevel(v: AcceptableValue | AcceptableValue[] | undefined) {
  const advanced = v === "advanced";
  // a click on the chosen one unsets a single toggle group: keep the choice
  if (typeof v !== "string" || advanced === draft.value.advanced) return;
  if (advanced) {
    const same = aside && JSON.stringify(aside.colors) === JSON.stringify(draft.value.colors);
    draft.value.modes = same ? aside!.modes : null;
  } else {
    const shown = { ...colors.value };
    aside = { colors: shown, modes: draft.value.modes };
    draft.value.colors = { ...shown };
    draft.value.modes = null;
  }
  draft.value.advanced = advanced;
}

function setSplit(on: boolean) {
  if (on) draft.value.modes = splitModes(draft.value);
  else {
    draft.value.colors = { ...colors.value };
    draft.value.modes = null;
  }
}

const changes = computed(() => themeChanges(draft.value, mode.value));
/** The other mode than the one shown is the one this background is for. */
const otherMode = computed(() => {
  const fits = modeOf(colorsFor(draft.value, mode.value).background);
  return draft.value.modes || fits === mode.value ? null : fits;
});

const nameField = useTemplateRef<HTMLInputElement>("nameField");
function onOpenFocus(event: Event) {
  if (!props.focusName) return;
  event.preventDefault();
  nameField.value?.focus();
  nameField.value?.select();
}

function save() {
  theme.save(clone(draft.value));
  open.value = false;
}
</script>

<template>
  <DialogRoot v-model:open="open">
    <DialogPortal>
      <DialogContent
        class="sheet"
        data-testid="theme-editor"
        @open-auto-focus="onOpenFocus"
        @interact-outside.prevent
      >
        <header class="sheet-header">
          <DialogTitle class="dialog-title">{{ title }}</DialogTitle>
          <DialogClose class="btn btn-icon" aria-label="Close" title="Close">
            <AppIcon name="close" :size="18" />
          </DialogClose>
        </header>
        <DialogDescription class="sr-only">
          The app shows these colours while you pick. They are kept when you save.
        </DialogDescription>

        <div class="sheet-body body">
          <label class="part">
            <span class="heading">Name</span>
            <input
              ref="nameField"
              v-model="draft.name"
              class="field"
              :maxlength="THEME_NAME_MAX"
              autocomplete="off"
              data-testid="theme-name"
              @keydown.enter="save"
            />
          </label>

          <div class="part">
            <span id="theme-editor-preview" class="heading">Preview</span>
            <div class="previews" role="group" aria-labelledby="theme-editor-preview">
              <button
                v-for="m in THEME_MODES"
                :key="m"
                type="button"
                class="preview"
                :aria-pressed="m === mode"
                :title="`Show the app in ${m} mode`"
                :data-preview-mode="m"
                @click="mode = m"
              >
                <ThemePreview :theme="draft" :mode="m" />
                {{ MODE_LABELS[m] }}
              </button>
            </div>
          </div>

          <div class="part">
            <span id="theme-editor-colors" class="heading">Colours</span>
            <ToggleGroupRoot
              type="single"
              class="segmented"
              aria-labelledby="theme-editor-colors"
              :model-value="draft.advanced ? 'advanced' : 'simple'"
              @update:model-value="setLevel"
            >
              <ToggleGroupItem value="simple" class="segment" data-level="simple">
                Simple
              </ToggleGroupItem>
              <ToggleGroupItem value="advanced" class="segment" data-level="advanced">
                Advanced
              </ToggleGroupItem>
            </ToggleGroupRoot>
            <span class="summary" data-testid="theme-level-summary">
              <template v-if="!draft.advanced">
                Two colours, and Madoyomi makes the rest.
              </template>
              <template v-else-if="draft.modes">
                You are picking the {{ mode }} mode's colours.
              </template>
              <template v-else>Every part. One you leave alone follows the page.</template>
            </span>
          </div>

          <ColorField
            :model-value="colors.accent"
            label="Accent"
            :swatches="ACCENTS"
            data-part="accent"
            @update:model-value="(c: string) => setPart('accent', c)"
          >
            Buttons, links and marks
          </ColorField>
          <ColorField
            :model-value="colors.background"
            :label="draft.advanced ? 'Page' : 'Background'"
            :swatches="BACKGROUNDS"
            data-part="background"
            @update:model-value="(c: string) => setPart('background', c)"
          >
            {{ draft.advanced ? "Behind everything" : "Pages, sidebar and menus" }}
          </ColorField>

          <template v-if="draft.advanced">
            <ColorField
              v-for="e in EXTRAS"
              :key="e.part"
              :model-value="partColor(draft, mode, e.part)"
              :label="e.label"
              :data-part="e.part"
              @update:model-value="(c: string) => setPart(e.part, c)"
            >
              <button
                v-if="colors[e.part]"
                type="button"
                class="reset"
                :data-reset="e.part"
                @click="delete colors[e.part]"
              >
                {{ e.reset }}
              </button>
              <template v-else>{{ e.hint }}</template>
            </ColorField>

            <div class="split">
              <div class="part-text">
                <span id="theme-editor-split">Different colours for dark and light</span>
                <span class="summary">
                  {{
                    draft.modes
                      ? "Pick Dark or Light in the preview to change that mode."
                      : "Off: the other mode is made from these."
                  }}
                </span>
              </div>
              <SwitchRoot
                :model-value="draft.modes !== null"
                class="switch"
                aria-labelledby="theme-editor-split"
                data-testid="theme-split"
                @update:model-value="setSplit"
              >
                <SwitchThumb class="switch-thumb" />
              </SwitchRoot>
            </div>
          </template>

          <div class="note" role="status" data-testid="theme-note">
            <p v-if="changes.length === 0">Text and buttons are easy to read with these colours.</p>
            <template v-else>
              <p>Changed so text and buttons stay readable:</p>
              <ul>
                <li v-for="c in changes" :key="c.part">
                  <span class="chip" :style="{ background: c.from }" />
                  <span>
                    The {{ draft.advanced && c.part === "background" ? "page" : c.part }} is shown
                    as
                    {{ c.to }}
                  </span>
                  <span class="chip" :style="{ background: c.to }" />
                </li>
              </ul>
            </template>
            <p v-if="otherMode" data-testid="theme-other-mode">
              This background is for {{ otherMode }} mode. {{ MODE_LABELS[mode] }} mode uses a
              {{ mode }} version of it.
            </p>
          </div>
        </div>

        <footer class="sheet-actions">
          <DialogClose class="btn" data-action="cancel-theme">Cancel</DialogClose>
          <button type="button" class="btn btn-accent" data-action="save-theme" @click="save">
            {{ draft.id ? "Save changes" : "Save theme" }}
          </button>
        </footer>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>

<style scoped>
.body {
  display: grid;
  align-content: start;
  gap: 18px;
}

.part {
  display: grid;
  gap: var(--space-2);
}

.part-text {
  display: grid;
  gap: 2px;
}

.heading {
  font-weight: var(--font-weight-semibold);
}

.summary {
  color: var(--color-text-tertiary);
  font-size: 13px;
}

.previews {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--space-3);
}

.preview {
  display: grid;
  gap: 6px;
  min-width: 0;
  padding: 0;
  border: 0;
  border-radius: 14px;
  background: none;
  color: var(--color-text-secondary);
  font: inherit;
  font-size: var(--font-size-caption);
  cursor: pointer;
}

.preview[aria-pressed="true"] {
  color: var(--color-text);
  font-weight: var(--font-weight-semibold);
}

.preview[aria-pressed="true"] > :first-child {
  outline: 2px solid var(--color-accent);
  outline-offset: 2px;
}

.reset {
  padding: 0;
  border: 0;
  background: none;
  color: var(--color-accent-text);
  font: inherit;
  text-align: left;
  text-decoration: underline;
  cursor: pointer;
}

.split {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
}

.note {
  display: grid;
  gap: 6px;
  color: var(--color-text-secondary);
  font-size: 13px;
}

.note p,
.note ul {
  margin: 0;
  padding: 0;
}

.note ul {
  display: grid;
  gap: 4px;
  list-style: none;
}

.note li {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}

.chip {
  flex: none;
  width: 14px;
  height: 14px;
  border: 1px solid var(--color-control-border);
  border-radius: 4px;
}
</style>
