import { LOCAL_VIDEOS_SOURCE_ID } from "../api/types";
import type {
  Anime,
  Chapter,
  DownloadItem,
  DownloadQueue,
  Episode,
  Extension,
  ExtensionStore,
  LibraryCategory,
  LibraryCheck,
  LibraryEntry,
  Manga,
  MediaKind,
  PlaybackEvent,
  PlaybackSession,
  Source,
} from "../api/types";

/** A repo as `ExtensionStoreFields` returns it. */
export function makeStore(overrides: Partial<ExtensionStore> = {}): ExtensionStore {
  return {
    indexUrl: "https://example.com/manga-repo/index.pb",
    name: "Keystone",
    badgeLabel: "",
    type: "MANGA",
    format: "AUTO",
    signingKey: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
    signingKeyTrusted: true,
    isPlainHttp: false,
    lastRefreshedAt: "1762480000",
    lastError: null,
    contactWebsite: "",
    extensions: { totalCount: 1469 },
    ...overrides,
  };
}

export const ANIME_STORE_URL = "https://example.com/anime-repo/index.pb";

/** An extension as `ExtensionFields` returns it: an anime listing, not installed. */
export function makeExtension(overrides: Partial<Extension> = {}): Extension {
  return {
    pkgName: "eu.kanade.tachiyomi.animeextension.en.aspenanime",
    name: "Aspen Anime",
    type: "ANIME",
    lang: "en",
    versionName: "14.3",
    versionCodeLong: "3",
    contentWarning: "SAFE",
    iconUrl: "/api/v1/extension/icon/aspenanime.apk",
    storeIndexUrl: ANIME_STORE_URL,
    isInstalled: false,
    hasUpdate: false,
    updateOffer: null,
    isObsolete: false,
    isLoaded: false,
    isTorrent: false,
    signatureHash: null,
    isTrusted: false,
    compatIssues: [],
    ...overrides,
  };
}

/** The same extension installed and trusted (loaded). */
export function installed(e: Extension, overrides: Partial<Extension> = {}): Extension {
  return {
    ...e,
    isInstalled: true,
    isTrusted: true,
    isLoaded: true,
    signatureHash: "fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210",
    ...overrides,
  };
}

/** A source as `SourceFields` returns it: Aspen Anime, trusted and loaded. */
export function makeSource(overrides: Partial<Source> = {}): Source {
  return {
    kind: "anime",
    id: "2499283573021220255",
    name: "Aspen Anime",
    lang: "en",
    contentWarning: "SAFE",
    iconUrl: "/api/v1/extension/icon/aspenanime.apk",
    baseUrl: "https://anime.example.com",
    supportsLatest: true,
    isConfigurable: false,
    extension: {
      pkgName: "eu.kanade.tachiyomi.animeextension.en.aspenanime",
      name: "Aspen Anime",
      isTrusted: true,
      isLoaded: true,
    },
    ...overrides,
  };
}

/** The built-in Local videos source, as the backend lists it. */
export function makeLocalVideos(): Source {
  return makeSource({
    id: LOCAL_VIDEOS_SOURCE_ID,
    name: "Local videos",
    lang: "localsourcelang",
    iconUrl: "",
    baseUrl: null,
    extension: {
      pkgName: "madoyomi.core.local",
      name: "Local videos",
      isTrusted: false,
      isLoaded: true,
    },
  });
}

/** One browse page of `n` cards with ids from `from`. */
export function makePage(from: number, n: number, hasNextPage: boolean, kind: MediaKind = "anime") {
  return {
    items: Array.from({ length: n }, (_, i) => ({
      kind,
      id: from + i,
      title: `Entry ${from + i}`,
      thumbnailUrl: `/api/v1/${kind}/${from + i}/thumbnail`,
      inLibrary: false,
    })),
    hasNextPage,
  };
}

/** A stored anime of Aspen Anime (see {@link makeSource}), fetched (`initialized`) and not in the library. */
export function makeAnime(overrides: Partial<Anime> = {}): Anime {
  return {
    id: 12,
    sourceId: "2499283573021220255",
    url: "/series/harbor-of-small-stars",
    title: "Harbor of Small Stars",
    thumbnailUrl: "/api/v1/anime/12/thumbnail",
    initialized: true,
    inLibrary: false,
    inLibraryAt: "0",
    artist: null,
    author: "Studio Example",
    description: "Pirates.",
    genre: ["Action", "Adventure"],
    status: "ONGOING",
    fetchType: "Episodes",
    seasonNumber: -1,
    parentId: null,
    ...overrides,
  };
}

/** A stored manga of Maple Manga, fetched and not in the library. */
export function makeManga(overrides: Partial<Manga> = {}): Manga {
  return {
    id: 34,
    sourceId: "3436757651215440337",
    url: "/manga/2/harbor-of-small-stars",
    title: "Harbor of Small Stars",
    thumbnailUrl: "/api/v1/manga/34/thumbnail",
    initialized: true,
    inLibrary: false,
    inLibraryAt: "0",
    artist: "A. N. Author",
    author: "A. N. Author",
    description: "Pirates.",
    genre: ["Action"],
    status: "ONGOING",
    ...overrides,
  };
}

/** `n` episodes of `animeId`, episode i (from 1) uploaded on day i, in the source's order (oldest = 1). */
export function makeEpisodes(n: number, animeId = 12, from = 1): Episode[] {
  return Array.from({ length: n }, (_, k) => {
    const i = from + k;
    return {
      id: 1000 + i,
      animeId,
      url: `/ep/${i}`,
      name: `Episode ${i}`,
      episodeNumber: i,
      scanlator: null,
      uploadDate: String(Date.UTC(2024, 0, i)),
      sourceOrder: i,
      isWatched: false,
      isBookmarked: false,
      fillermark: false,
      lastSecondSeen: "0",
      totalSeconds: "0",
      summary: null,
      previewUrl: null,
    };
  });
}

/** `n` chapters of `mangaId`, like {@link makeEpisodes}. */
export function makeChapters(n: number, mangaId = 34): Chapter[] {
  return Array.from({ length: n }, (_, k) => {
    const i = k + 1;
    return {
      id: 5000 + i,
      mangaId,
      url: `/ch/${i}`,
      name: `Chapter ${i}`,
      chapterNumber: i,
      scanlator: null,
      uploadDate: String(Date.UTC(2024, 0, i)),
      sourceOrder: i,
      isRead: false,
      isBookmarked: false,
      lastPageRead: 0,
      lastReadAt: "0",
      pageCount: 0,
    };
  });
}

/** Maple Manga as a manga source. */
export function makeMangaSource(overrides: Partial<Source> = {}): Source {
  return makeSource({
    kind: "manga",
    id: "3436757651215440337",
    name: "Maple Manga",
    baseUrl: "https://manga.example.com",
    extension: {
      pkgName: "eu.kanade.tachiyomi.extension.en.maplemanga",
      name: "Maple Manga",
      isTrusted: true,
      isLoaded: true,
    },
    ...overrides,
  });
}

/** A running playback session of episode 1001 of anime 12 (as `makeEpisodes` numbers them). */
/** A session's window and media state as a fresh separate-window session has them. */
export const PLAYBACK_MEDIA_DEFAULTS = {
  window: "SEPARATE",
  windowFallback: null,
  volume: 100,
  muted: false,
  speed: 1,
  subtitleDelay: 0,
  subtitleTrackId: null,
  audioTrackId: null,
  chapter: null,
  chapters: [],
  tracks: [],
  buffering: false,
} satisfies Partial<PlaybackSession>;

export function makePlaybackSession(overrides: Partial<PlaybackSession> = {}): PlaybackSession {
  return {
    id: "s1",
    episodeId: 1001,
    animeId: 12,
    title: "Harbor of Small Stars - Episode 1",
    videoTitle: "1080p",
    state: "RUNNING",
    startedAt: "1",
    endedAt: null,
    exitCode: null,
    positionSeconds: null,
    durationSeconds: null,
    paused: false,
    ...PLAYBACK_MEDIA_DEFAULTS,
    ...overrides,
  };
}

/** A `playbackEvents` event of `type` for `session` (default: {@link makePlaybackSession}). */
export function makePlaybackEvent(
  type: PlaybackEvent["type"],
  overrides: Partial<PlaybackEvent> = {},
): PlaybackEvent {
  return {
    type,
    session: makePlaybackSession(),
    nextEpisodeId: null,
    reason: null,
    message: null,
    httpStatus: null,
    retried: false,
    failedVideo: null,
    nextVideo: null,
    ...overrides,
  };
}

/** A library category as `fetchCategories` returns it. */
export function makeCategory(overrides: Partial<LibraryCategory> = {}): LibraryCategory {
  return {
    id: 1,
    order: 1,
    name: "Watching",
    default: false,
    isDefaultCategory: false,
    includeInUpdate: "UNSET",
    includeInDownload: "UNSET",
    meta: [],
    ...overrides,
  };
}

/** A kind's Default category. */
export function makeDefaultCategory(id = 0): LibraryCategory {
  return makeCategory({ id, order: 0, name: "Default", isDefaultCategory: true });
}

/** A library card as `fetchLibrary` returns it. */
export function makeLibraryEntry(overrides: Partial<LibraryEntry> = {}): LibraryEntry {
  return {
    kind: "anime",
    id: 1,
    sourceId: "1",
    title: "Entry",
    thumbnailUrl: null,
    inLibrary: true,
    inLibraryAt: 0,
    categoryIds: [],
    unreadCount: 0,
    lastReadAt: 0,
    releasedAt: 0,
    releasedFromSource: false,
    ...overrides,
  };
}

/** A library update check as `libraryCheck` returns it: by default none has run yet. */
export function makeLibraryCheck(overrides: Partial<LibraryCheck> = {}): LibraryCheck {
  return {
    running: false,
    trigger: null,
    startedAt: "0",
    finishedAt: "0",
    total: 0,
    done: 0,
    skipped: 0,
    checking: [],
    failures: [],
    found: [],
    newEpisodes: 0,
    newChapters: 0,
    cancelled: false,
    nextScheduledAt: null,
    ...overrides,
  };
}

/** A download queue item as the app holds it: a queued chapter of manga 34 by default. */
export function makeDownloadItem(overrides: Partial<DownloadItem> = {}): DownloadItem {
  return {
    id: 1,
    kind: "manga",
    state: "QUEUED",
    entryId: 34,
    itemId: 5001,
    entryTitle: "Amber Tide",
    itemName: "Chapter 1",
    progressDone: 0,
    progressTotal: 0,
    progressUnit: "PAGES",
    bytes: 0,
    totalBytes: 0,
    tries: 0,
    error: null,
    addedAt: 1_700_000_000_000,
    finishedAt: 0,
    ...overrides,
  };
}

/** The download queue with `items` (empty by default) and nothing completed. */
export function makeDownloadQueue(
  items: DownloadItem[] = [],
  overrides: Partial<DownloadQueue> = {},
): DownloadQueue {
  return { items, mangaDone: 0, animeDone: 0, lastFinishedAt: 0, heldBecause: null, ...overrides };
}
