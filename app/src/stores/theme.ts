import { defineStore } from "pinia";
import { computed, ref, shallowRef, watch } from "vue";
import {
  readTheme,
  themeStyle,
  tidyTheme,
  type CustomTheme,
  type ThemeMode,
} from "../utils/customTheme";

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
 * repeats the ids, because it runs before any module. `accent` and `background` are the dark version's, which a new
 * theme of the user's own starts from.
 */
export const COLOR_THEMES = [
  { id: "default", name: "Default", accent: "#0a6cff", background: "#18181b" },
  { id: "midnight", name: "Midnight", accent: "#0a6cff", background: "#000000" },
  { id: "plum", name: "Plum", accent: "#cfabf9", background: "#1a1623" },
  { id: "lagoon", name: "Lagoon", accent: "#6adacd", background: "#0f1b1e" },
  { id: "camellia", name: "Camellia", accent: "#f79ec5", background: "#1f151c" },
  { id: "indigo", name: "Indigo", accent: "#9cb0fb", background: "#141826" },
  { id: "graphite", name: "Graphite", accent: "#c1ccd7", background: "#17181d" },
] as const;

export type BuiltInTheme = (typeof COLOR_THEMES)[number]["id"];

function isBuiltIn(v: unknown): v is BuiltInTheme {
  return COLOR_THEMES.some((t) => t.id === v);
}

/** `localStorage` key of the user's own themes, a list in the order they were made. */
export const CUSTOM_THEMES_KEY = "madoyomi.customThemes";

/**
 * `localStorage` key of the variables of the user's own theme in use, for index.html: it can set them before the
 * first paint without working them out again.
 */
export const CUSTOM_STYLE_KEY = "madoyomi.customThemeStyle";

function stored(): ThemeChoice {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return v === "dark" || v === "light" ? v : "system";
  } catch {
    return "system";
  }
}

function storedThemes(): CustomTheme[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(CUSTOM_THEMES_KEY) ?? "[]");
    if (!Array.isArray(list)) return [];
    const themes = list.map(readTheme).filter((t) => t !== null);
    return themes.filter((t, i) => themes.findIndex((o) => o.id === t.id) === i);
  } catch {
    return [];
  }
}

function storedColor(custom: readonly CustomTheme[]): string {
  try {
    const v = localStorage.getItem(COLOR_THEME_KEY);
    return isBuiltIn(v) || custom.some((t) => t.id === v) ? v! : "default";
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

/**
 * Sets the colours on `<html>`: a built-in theme by `data-color-theme`, which styles/themes.css reads (none for the
 * default), or one of the user's own by its variables, inline.
 */
export function applyColorTheme(theme: BuiltInTheme | CustomTheme) {
  const root = document.documentElement;
  if (typeof theme === "string" && theme !== "default") root.dataset.colorTheme = theme;
  else delete root.dataset.colorTheme;
  const vars = typeof theme === "string" ? {} : themeStyle(theme);
  for (const name of [...root.style])
    if (name.startsWith("--color-") && !(name in vars)) root.style.removeProperty(name);
  for (const [name, value] of Object.entries(vars)) root.style.setProperty(name, value);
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
 * works with either: a built-in one or one of the user's own (`custom`). While the theme editor is open, `preview`
 * has its draft, which the whole app shows in the mode it asks for; nothing of it is kept until it's saved.
 */
export const useThemeStore = defineStore("theme", () => {
  const choice = ref<ThemeChoice>(stored());
  const custom = shallowRef<CustomTheme[]>(storedThemes());
  const color = ref<string>(storedColor(custom.value));
  const preview = shallowRef<{ theme: CustomTheme; mode: ThemeMode } | null>(null);

  /** The user's own theme in use, or null with a built-in one. */
  const own = computed(() => custom.value.find((t) => t.id === color.value) ?? null);

  watch(
    () => preview.value?.mode ?? choice.value,
    (mode) => applyTheme(mode),
    { immediate: true, flush: "sync" },
  );
  watch(choice, (c) => keep(THEME_KEY, c === "system" ? null : c), {
    immediate: true,
    flush: "sync",
  });

  watch(
    () => preview.value?.theme ?? own.value ?? color.value,
    (theme) => applyColorTheme(theme as BuiltInTheme | CustomTheme),
    { immediate: true, flush: "sync" },
  );
  watch(
    [color, own],
    ([c, theme]) => {
      keep(COLOR_THEME_KEY, c === "default" ? null : c);
      keep(CUSTOM_STYLE_KEY, theme && JSON.stringify(themeStyle(theme)));
    },
    { immediate: true, flush: "sync" },
  );

  function set(next: ThemeChoice) {
    if (THEME_CHOICES.includes(next)) choice.value = next;
  }

  function setColor(next: string) {
    if (isBuiltIn(next) || custom.value.some((t) => t.id === next)) color.value = next;
  }

  function keepThemes(themes: CustomTheme[]) {
    custom.value = themes;
    keep(CUSTOM_THEMES_KEY, themes.length ? JSON.stringify(themes) : null);
  }

  /** Saves a theme and uses it: a changed one in place, one without an id (new or imported) at the end. */
  function save(theme: CustomTheme): CustomTheme {
    const numbers = custom.value.map((t) => Number(t.id.replace("custom-", "")));
    const id = theme.id || `custom-${Math.max(0, ...numbers) + 1}`;
    const saved = tidyTheme({ ...theme, id });
    keepThemes(
      custom.value.some((t) => t.id === id)
        ? custom.value.map((t) => (t.id === id ? saved : t))
        : [...custom.value, saved],
    );
    color.value = id;
    return saved;
  }

  /** Deletes one of the user's own themes; if it's in use, the app goes back to the default one. */
  function remove(id: string) {
    if (color.value === id) color.value = "default";
    keepThemes(custom.value.filter((t) => t.id !== id));
  }

  /** A new theme to edit, from the colours in use. */
  function draft(): CustomTheme {
    const names = new Set(custom.value.map((t) => t.name));
    let name = "My theme";
    for (let i = 2; names.has(name); i++) name = `My theme ${i}`;
    if (own.value) return { ...own.value, id: "", name };
    const { accent, background } = COLOR_THEMES.find((t) => t.id === color.value)!;
    return { id: "", name, advanced: false, colors: { accent, background }, modes: null };
  }

  return { choice, set, color, setColor, custom, own, preview, draft, save, remove };
});
