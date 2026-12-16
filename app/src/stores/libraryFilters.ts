import { defineStore } from "pinia";
import { reactive, watch } from "vue";
import type { LibraryEntry, MediaKind } from "../api/types";

/** `localStorage` key of the Library's filters, per kind. */
export const LIBRARY_FILTERS_KEY = "madoyomi.libraryFilters";

/**
 * The Library's "show only" filters (since 0.4.0); each one on narrows the grid, and they combine:
 * - `unread`: titles with unread chapters or unwatched episodes (`unreadCount`);
 * - `downloaded`: titles with a downloaded chapter or episode (`downloadCount`);
 * - `started`: titles read or watched at some point (`lastReadAt`).
 */
export interface LibraryFilters {
  unread: boolean;
  downloaded: boolean;
  started: boolean;
}

export const LIBRARY_FILTER_KEYS: readonly (keyof LibraryFilters)[] = [
  "unread",
  "downloaded",
  "started",
];

export const NO_LIBRARY_FILTERS: LibraryFilters = {
  unread: false,
  downloaded: false,
  started: false,
};

function stored(): Record<MediaKind, LibraryFilters> {
  const filters = { anime: { ...NO_LIBRARY_FILTERS }, manga: { ...NO_LIBRARY_FILTERS } };
  try {
    const raw = JSON.parse(localStorage.getItem(LIBRARY_FILTERS_KEY) ?? "{}") as Record<
      string,
      unknown
    >;
    for (const kind of ["anime", "manga"] as const) {
      const f = raw[kind] as Partial<Record<keyof LibraryFilters, unknown>> | undefined;
      if (!f || typeof f !== "object") continue;
      for (const key of LIBRARY_FILTER_KEYS) {
        if (typeof f[key] === "boolean") filters[kind][key] = f[key];
      }
    }
  } catch {
    // unreadable: none on
  }
  return filters;
}

/** The Library's filters, per kind, kept across sessions on this device. */
export const useLibraryFiltersStore = defineStore("libraryFilters", () => {
  const filters = reactive(stored());

  watch(
    filters,
    (f) => {
      try {
        localStorage.setItem(LIBRARY_FILTERS_KEY, JSON.stringify(f));
      } catch {
        // storage full or disabled: kept for this session
      }
    },
    { deep: true, flush: "sync" },
  );

  function set(kind: MediaKind, next: LibraryFilters) {
    filters[kind] = { ...next };
  }

  function clear(kind: MediaKind) {
    filters[kind] = { ...NO_LIBRARY_FILTERS };
  }

  return { filters, set, clear };
});

export function activeLibraryFilters(filters: LibraryFilters): number {
  return LIBRARY_FILTER_KEYS.filter((key) => filters[key]).length;
}

/** Lower case without accents (NFD, combining marks dropped), so "cafe" finds "Caf\u00e9". */
export function searchKey(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
}

/** The entries whose title holds every word of [search] (any order), and that pass every filter that is on. */
export function filterLibrary(
  entries: readonly LibraryEntry[],
  filters: LibraryFilters,
  search: string,
): LibraryEntry[] {
  const words = searchKey(search).split(/\s+/).filter(Boolean);
  return entries.filter((e) => {
    if (filters.unread && !(e.unreadCount > 0)) return false;
    if (filters.downloaded && !((e.downloadCount ?? 0) > 0)) return false;
    if (filters.started && !(e.lastReadAt > 0)) return false;
    if (!words.length) return true;
    const title = searchKey(e.title);
    return words.every((w) => title.includes(w));
  });
}
