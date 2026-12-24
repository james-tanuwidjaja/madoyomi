import { defineStore } from "pinia";
import { ref, watch } from "vue";

/**
 * `localStorage` key of the theme. index.html reads it too, before the first paint, so a dark or light choice
 * doesn't flash the other theme while the app loads.
 */
export const THEME_KEY = "madoyomi.theme";

/** `system` follows Windows (`prefers-color-scheme`); the others override it. */
export type ThemeChoice = "system" | "dark" | "light";

export const THEME_CHOICES: readonly ThemeChoice[] = ["system", "dark", "light"];

/**
 * `localStorage` key of the colour theme, apart from {@link THEME_KEY}: a choice made before 0.6.0 stays as it is.
 * index.html reads it too.
 */
export const COLOR_THEME_KEY = "madoyomi.colorTheme";

/**
 * The colour themes, in the picker's order, each with a dark and a light version (styles/themes.css). index.html
 * repeats the ids, because it runs before any module.
 */
export const COLOR_THEMES = [
  { id: "default", name: "Default" },
  { id: "midnight", name: "Midnight" },
  { id: "plum", name: "Plum" },
  { id: "lagoon", name: "Lagoon" },
  { id: "camellia", name: "Camellia" },
  { id: "indigo", name: "Indigo" },
  { id: "graphite", name: "Graphite" },
] as const;

export type ColorTheme = (typeof COLOR_THEMES)[number]["id"];

function isColorTheme(v: unknown): v is ColorTheme {
  return COLOR_THEMES.some((t) => t.id === v);
}

function stored(): ThemeChoice {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return v === "dark" || v === "light" ? v : "system";
  } catch {
    return "system";
  }
}

function storedColor(): ColorTheme {
  try {
    const v = localStorage.getItem(COLOR_THEME_KEY);
    return isColorTheme(v) ? v : "default";
  } catch {
    return "default";
  }
}

/** Sets `<html data-theme>`, which styles/tokens.css reads, or removes it for `system`. */
export function applyTheme(choice: ThemeChoice) {
  const root = document.documentElement;
  if (choice === "system") delete root.dataset.theme;
  else root.dataset.theme = choice;
}

/** Sets `<html data-color-theme>`, which styles/themes.css reads, or removes it for the default. */
export function applyColorTheme(theme: ColorTheme) {
  const root = document.documentElement;
  if (theme === "default") delete root.dataset.colorTheme;
  else root.dataset.colorTheme = theme;
}

/** Keeps `value` under `key`, or removes the key for the default (null). */
function keep(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // storage full or disabled: kept for this session
  }
}

/**
 * The app's theme, kept across sessions: dark or light (following Windows unless chosen), and the colour theme, which
 * works with either.
 */
export const useThemeStore = defineStore("theme", () => {
  const choice = ref<ThemeChoice>(stored());
  const color = ref<ColorTheme>(storedColor());

  watch(
    choice,
    (c) => {
      applyTheme(c);
      keep(THEME_KEY, c === "system" ? null : c);
    },
    { immediate: true, flush: "sync" },
  );

  watch(
    color,
    (c) => {
      applyColorTheme(c);
      keep(COLOR_THEME_KEY, c === "default" ? null : c);
    },
    { immediate: true, flush: "sync" },
  );

  function set(next: ThemeChoice) {
    if (THEME_CHOICES.includes(next)) choice.value = next;
  }

  function setColor(next: ColorTheme) {
    if (isColorTheme(next)) color.value = next;
  }

  return { choice, set, color, setColor };
});
