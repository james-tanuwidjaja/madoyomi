import { ref, watch } from "vue";

/** The site's theme: follows Windows (`system`) unless chosen; index.html applies it before the first paint. */
export type Theme = "system" | "dark" | "light";

const KEY = "madoyomi-docs.theme";

function stored(): Theme {
  try {
    const v = localStorage.getItem(KEY);
    return v === "dark" || v === "light" ? v : "system";
  } catch {
    return "system";
  }
}

export const theme = ref<Theme>(stored());

watch(
  theme,
  (t) => {
    const root = document.documentElement;
    if (t === "system") delete root.dataset.theme;
    else root.dataset.theme = t;
    try {
      if (t === "system") localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, t);
    } catch {
      // storage disabled: kept for this visit
    }
  },
  { immediate: true },
);

const ORDER: Theme[] = ["system", "dark", "light"];

export function nextTheme() {
  theme.value = ORDER[(ORDER.indexOf(theme.value) + 1) % ORDER.length]!;
}
