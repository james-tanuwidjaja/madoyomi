import { defineStore } from "pinia";
import { reactive, watch } from "vue";
import type { MediaKind } from "../api/types";

/** `localStorage` key of global search's toggles: `{"anime": {pinnedOnly, hideEmpty}, "manga": {...}}`. */
export const GLOBAL_SEARCH_KEY = "madoyomi.globalSearch";

export interface GlobalSearchOptions {
  /** Search only the pinned sources. */
  pinnedOnly: boolean;
  /** Hide the rows of sources that answered with nothing. */
  hideEmpty: boolean;
}

const initial = (): GlobalSearchOptions => ({ pinnedOnly: false, hideEmpty: false });

function stored(): Record<MediaKind, GlobalSearchOptions> {
  const out = { anime: initial(), manga: initial() };
  try {
    const raw = JSON.parse(localStorage.getItem(GLOBAL_SEARCH_KEY) ?? "{}") as Record<
      string,
      unknown
    >;
    for (const kind of ["anime", "manga"] as const) {
      const o = raw[kind] as Partial<GlobalSearchOptions> | undefined;
      if (o && typeof o === "object") {
        out[kind] = { pinnedOnly: o.pinnedOnly === true, hideEmpty: o.hideEmpty === true };
      }
    }
  } catch {
    // unreadable or disabled storage: both off
  }
  return out;
}

/** Global search's "Pinned only" and "Hide sources with no results", per kind, kept on this device. */
export const useGlobalSearchStore = defineStore("globalSearch", () => {
  const options = reactive(stored());

  watch(
    options,
    (o) => {
      try {
        localStorage.setItem(GLOBAL_SEARCH_KEY, JSON.stringify(o));
      } catch {
        // storage full or disabled: kept for this session
      }
    },
    { deep: true, flush: "sync" },
  );

  function set(kind: MediaKind, patch: Partial<GlobalSearchOptions>) {
    options[kind] = { ...options[kind], ...patch };
  }

  return { options, set };
});
