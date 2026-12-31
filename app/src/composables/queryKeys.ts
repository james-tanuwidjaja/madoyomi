import type { BrowseType, FilterChange, MediaKind } from "../api/types";

/** What identifies one paged browse: everything but the page. */
export interface BrowseKey {
  kind: MediaKind;
  sourceId: string;
  type: BrowseType;
  query: string | null;
  filters: FilterChange[] | null;
}

/**
 * Every vue-query key of the app, under `["api", …]`. A prefix invalidates everything below it, e.g.
 * `queryKeys.extensions()` both kinds' lists.
 */
export const queryKeys = {
  all: ["api"] as const,
  extensionStores: () => ["api", "extensionStores"] as const,
  extensions: (kind?: MediaKind) =>
    kind ? (["api", "extensions", kind] as const) : (["api", "extensions"] as const),
  sources: (kind?: MediaKind) =>
    kind ? (["api", "sources", kind] as const) : (["api", "sources"] as const),
  sourceFilters: (kind: MediaKind, sourceId: string) =>
    ["api", "sources", kind, sourceId, "filters"] as const,
  sourcePreferences: (kind: MediaKind, sourceId: string) =>
    ["api", "sources", kind, sourceId, "preferences"] as const,
  browse: (key: BrowseKey | null) => ["api", "browse", key] as const,
  /** Global search: page 1 of one source's search. `globalSearch()` alone is the prefix of all of them. */
  globalSearch: (kind?: MediaKind, sourceId?: string, query?: string) =>
    kind && sourceId !== undefined && query !== undefined
      ? (["api", "globalSearch", kind, sourceId, query] as const)
      : (["api", "globalSearch"] as const),
  anime: (id: number) => ["api", "anime", id] as const,
  episodes: (animeId: number) => ["api", "anime", animeId, "episodes"] as const,
  manga: (id: number) => ["api", "manga", id] as const,
  chapters: (mangaId: number) => ["api", "manga", mangaId, "chapters"] as const,
  seasons: (animeId: number) => ["api", "anime", animeId, "seasons"] as const,
  playerSettings: () => ["api", "player", "settings"] as const,
  playerLanguages: () => ["api", "player", "languages"] as const,
  playerWindowSupport: () => ["api", "player", "windowSupport"] as const,
  readerSettings: () => ["api", "reader", "settings"] as const,
  mangaReaderMeta: (mangaId: number) => ["api", "manga", mangaId, "readerMeta"] as const,
  pageCache: () => ["api", "reader", "pageCache"] as const,
  chapterPages: (chapterId: number) => ["api", "reader", "pages", chapterId] as const,
  categories: (kind: MediaKind) => ["api", "categories", kind] as const,
  library: (kind?: MediaKind) =>
    kind ? (["api", "library", kind] as const) : (["api", "library"] as const),
  history: (kind?: MediaKind) =>
    kind ? (["api", "history", kind] as const) : (["api", "history"] as const),
  libraryCheck: () => ["api", "libraryCheck"] as const,
  libraryUpdateSettings: () => ["api", "libraryUpdateSettings"] as const,
  updates: (kind?: MediaKind) =>
    kind ? (["api", "updates", kind] as const) : (["api", "updates"] as const),
  updateMarks: (kind?: MediaKind) =>
    kind ? (["api", "updateMarks", kind] as const) : (["api", "updateMarks"] as const),
  downloads: () => ["api", "downloads"] as const,
  downloadQueue: () => ["api", "downloads", "queue"] as const,
  completedDownloads: (kind?: MediaKind) =>
    kind
      ? (["api", "downloads", "completed", kind] as const)
      : (["api", "downloads", "completed"] as const),
  downloadSettings: () => ["api", "downloads", "settings"] as const,
  downloadsFolder: () => ["api", "downloads", "folder"] as const,
  localVideoFolders: () => ["api", "localVideoFolders"] as const,
  localVideosSync: () => ["api", "localVideosSync"] as const,
  extensionSafety: () => ["api", "extensionSafety"] as const,
  sourceBrowser: () => ["api", "sourceBrowser"] as const,
  backups: () => ["api", "backups"] as const,
  backupFiles: () => ["api", "backups", "files"] as const,
  backupSettings: () => ["api", "backups", "settings"] as const,
  restoreStatus: () => ["api", "backups", "restore"] as const,
};
