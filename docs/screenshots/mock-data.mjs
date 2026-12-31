// Made-up data for the user guide's screenshots: one repo (the placeholder URL), "Sample Source" extensions and
// invented titles. Nothing here names a real repo, extension, source or title. The capture fixes the page clock to
// NOW, so dates and "2 hours ago" stay the same on every run.

export const NOW = Date.UTC(2026, 10, 28, 18, 30); // ms
const sec = (ms) => String(Math.floor(ms / 1000));
const HOUR = 3600_000;
const DAY = 24 * HOUR;

import { PLACEHOLDER_URL } from "./shot-helpers.mjs";

export const REPO_URL = PLACEHOLDER_URL;
const HASH_A = "3f6c1e0b9a7d2c45e8f01b6a9d3c7e2f4a5b8c9d0e1f2a3b4c5d6e7f8091a2b3";
const HASH_B = "9e8d7c6b5a4f3e2d1c0b9a8f7e6d5c4b3a2f1e0d9c8b7a6f5e4d3c2b1a0f9e8d";

const icon = (name) => `/api/v1/mock/icon/${encodeURIComponent(name)}.svg`;
const cover = (id) => `/api/v1/mock/cover/${id}.svg`;

/* --- repos and extensions --- */

export const stores = [
  {
    indexUrl: REPO_URL,
    name: "Sample Repo",
    badgeLabel: "",
    type: "ANIME",
    format: "JSON",
    signingKey: HASH_A,
    signingKeyTrusted: true,
    lastRefreshedAt: sec(NOW - 2 * HOUR),
    lastError: null,
    contactWebsite: "",
    isPlainHttp: false,
    extensions: { totalCount: 8 },
  },
];

function ext(pkg, name, type, overrides = {}) {
  return {
    pkgName: pkg,
    name,
    type,
    lang: "en",
    versionName: "1.4.2",
    versionCodeLong: "12",
    contentWarning: "SAFE",
    iconUrl: icon(name),
    storeIndexUrl: REPO_URL,
    isInstalled: false,
    hasUpdate: false,
    isObsolete: false,
    isLoaded: false,
    isTorrent: false,
    signatureHash: null,
    isTrusted: false,
    compatIssues: [],
    updateOffer: null,
    ...overrides,
  };
}

const installedExt = { isInstalled: true, isLoaded: true, isTrusted: true, signatureHash: HASH_A };

export const extensions = [
  ext("org.example.anime.sample", "Sample Source", "ANIME", installedExt),
  ext("org.example.anime.example", "Example Source", "ANIME", {
    ...installedExt,
    versionName: "2.0.1",
    hasUpdate: true,
  }),
  ext("org.example.anime.demo", "Demo Source", "ANIME", {
    isInstalled: true,
    signatureHash: HASH_B,
    versionName: "0.9.0",
  }),
  ext("org.example.anime.placeholder", "Placeholder TV", "ANIME", { versionName: "1.1.0" }),
  ext("org.example.anime.testpattern", "Test Pattern", "ANIME", { lang: "all" }),
  ext("org.example.anime.fuente", "Fuente de Ejemplo", "ANIME", { lang: "es" }),
  ext("org.example.anime.exemple", "Source Exemple", "ANIME", { lang: "fr" }),
  ext("org.example.anime.beispiel", "Beispielquelle", "ANIME", { lang: "de" }),
  ext("org.example.manga.sample", "Sample Source", "MANGA", installedExt),
  ext("org.example.manga.example", "Example Source", "MANGA", installedExt),
];

/* --- sources --- */

function source(kind, id, name, pkg) {
  return {
    id,
    name,
    lang: "en",
    contentWarning: "SAFE",
    iconUrl: icon(name),
    baseUrl: "https://example.com",
    supportsLatest: true,
    isConfigurable: true,
    extension: { pkgName: pkg, name, isTrusted: true, isLoaded: true },
    // Answered by `animeSources(condition: { id })` / `source(id)`
    filters: FILTERS,
    preferences: PREFERENCES,
    kind,
  };
}

/** The app's `LOCAL_VIDEOS_SOURCE_ID`. */
export const LOCAL_VIDEOS_ID = "1883143175514989321";

const FILTERS = [
  { __typename: "HeaderFilter", name: "Narrow the results down" },
  {
    __typename: "SortFilter",
    name: "Sort by",
    values: ["Popularity", "Latest", "Title"],
    default: { index: 0, ascending: false },
  },
  {
    __typename: "SelectFilter",
    name: "Status",
    values: ["Any", "Ongoing", "Completed"],
    default: 0,
  },
  {
    __typename: "GroupFilter",
    name: "Genres",
    filters: ["Adventure", "Comedy", "Drama", "Fantasy", "Slice of life"].map((name) => ({
      __typename: "TriStateFilter",
      name,
      default: "IGNORE",
    })),
  },
];

const PREFERENCES = [
  {
    __typename: "ListPreference",
    key: "quality",
    title: "Preferred quality",
    summary: "%s",
    visible: true,
    enabled: true,
    currentValue: "1080",
    default: "1080",
    entries: ["1080p", "720p", "480p"],
    entryValues: ["1080", "720", "480"],
  },
  {
    __typename: "SwitchPreference",
    key: "dub",
    title: "Prefer dubbed videos",
    summary: "Lists dubbed videos first when an episode has them",
    visible: true,
    enabled: true,
    currentValue: false,
    default: false,
  },
  {
    __typename: "EditTextPreference",
    key: "mirror",
    title: "Mirror",
    summary: "The site's address, if the default one is down",
    visible: true,
    enabled: true,
    currentValue: "https://example.com",
    default: "https://example.com",
    dialogTitle: "Mirror",
    dialogMessage: null,
    text: "https://example.com",
  },
];

export const sources = [
  source("anime", "1001", "Sample Source", "org.example.anime.sample"),
  source("anime", "1002", "Example Source", "org.example.anime.example"),
  source("manga", "2001", "Sample Source", "org.example.manga.sample"),
  source("manga", "2002", "Example Source", "org.example.manga.example"),
  {
    ...source("anime", LOCAL_VIDEOS_ID, "Local videos", "madoyomi.core.local"),
    lang: "localsourcelang",
    baseUrl: null,
    isConfigurable: false,
    extension: {
      pkgName: "madoyomi.core.local",
      name: "Local videos",
      isTrusted: false,
      isLoaded: true,
    },
    filters: [
      {
        __typename: "SortFilter",
        name: "Sort by",
        values: ["Folder order", "Title", "Date added"],
        default: { index: 0, ascending: true },
      },
      {
        __typename: "SelectFilter",
        name: "Folder",
        values: ["All folders", "Family", "Short films"],
        default: 0,
      },
    ],
    preferences: [],
  },
];

/* --- titles --- */

const ANIME_TITLES = [
  "Harbor of Small Stars",
  "The Tin Cartographer",
  "Lumen Drift",
  "Sunday Comet Club",
  "Willow and Wire",
  "Ninefold Lantern",
  "Orbit Bakery",
  "Moss Knight",
  "Saltwind Diaries",
  "Pebble Kingdom",
  "Amber Tide",
  "Hollow Bell Valley",
  "Kite Weather",
  "The Marble Orchard",
  "Paperwing Courier",
  "Second Moon Market",
  "Glasshouse Summer",
  "Rooftop Telescope",
];

const MANGA_TITLES = [
  "Inkwell Garden",
  "Copper Sparrow",
  "Afterglow Avenue",
  "The Velvet Compass",
  "Snowmelt Station",
  "Teacup Tempest",
  "Starboard Letters",
  "Quiet Hours Cafe",
  "Maple Signal",
  "Riverglass",
  "Lighthouse Static",
  "The Brass Botanist",
  "Cloudberry Lane",
  "Midnight Ferryman",
  "Seven Paper Cranes",
  "Woolgather",
  "The Chalk Labyrinth",
  "Thistle and Thread",
];

const GENRES = [
  ["Adventure", "Fantasy"],
  ["Comedy", "Slice of life"],
  ["Drama", "Mystery"],
  ["Sci-fi", "Adventure"],
  ["Romance", "Comedy"],
];

const DESCRIPTION =
  "A made-up title for the Madoyomi user guide. A small crew sets out across a quiet sea, one harbor at a time, " +
  "and learns that every lighthouse keeps a different story.";

const IN_LIBRARY = 12;

export const anime = ANIME_TITLES.map((title, i) => ({
  id: i + 1,
  sourceId: i % 2 ? "1002" : "1001",
  url: `/anime/${i + 1}`,
  title,
  thumbnailUrl: cover(`a${i + 1}`),
  initialized: true,
  inLibrary: i < IN_LIBRARY,
  inLibraryAt: sec(NOW - (i + 1) * 3 * DAY),
  artist: null,
  author: "Studio Example",
  description: DESCRIPTION,
  genre: GENRES[i % GENRES.length],
  status: i % 3 === 2 ? "COMPLETED" : "ONGOING",
  fetchType: "Episodes",
  seasonNumber: -1,
  parentId: null,
}));

/** What the made-up folders of local videos hold. */
export const localVideos = [
  "Garden in Spring",
  "Harbor Walk",
  "Kitchen Experiments",
  "Lantern Parade",
  "Night Train Window",
  "Our Boat Trip",
  "Paper Theatre",
  "Rain on the Roof",
  "Snow Day",
  "The Clay Fox",
].map((title, i) => ({
  ...anime[0],
  id: 301 + i,
  sourceId: LOCAL_VIDEOS_ID,
  url: `Videos/${title}`,
  title,
  thumbnailUrl: cover(`a${301 + i}`),
  inLibrary: true,
}));

export const localVideoFolders = [
  { key: "Videos", path: "D:\\Videos", reachable: true, showInLibrary: true },
  { key: "Family", path: "E:\\Family", reachable: true, showInLibrary: true },
];

export const manga = MANGA_TITLES.map((title, i) => ({
  id: 101 + i,
  sourceId: i % 2 ? "2002" : "2001",
  url: `/manga/${101 + i}`,
  title,
  thumbnailUrl: cover(`m${101 + i}`),
  initialized: true,
  inLibrary: i < IN_LIBRARY,
  inLibraryAt: sec(NOW - (i + 1) * 3 * DAY),
  artist: "A. N. Artist",
  author: "A. N. Author",
  description: DESCRIPTION,
  genre: GENRES[(i + 2) % GENRES.length],
  status: i % 3 === 1 ? "COMPLETED" : "ONGOING",
}));

/* --- migration --- */

/**
 * The first five library anime of Sample Source as Example Source has them too, for the migration shots. A search
 * finds them only when it asks for a whole title (8 characters or more), so global search's short query and the
 * source pages don't show them.
 */
export const animeCopies = anime
  .filter((a) => a.inLibrary && a.sourceId === "1001")
  .slice(0, 5)
  .map((a) => ({
    ...a,
    id: 200 + a.id,
    sourceId: "1002",
    url: `/anime/copy/${a.id}`,
    inLibrary: false,
  }));

/* --- categories --- */

function category(id, order, name, isDefault = false) {
  return {
    id,
    order,
    name,
    default: false,
    isDefaultCategory: isDefault,
    includeInUpdate: "UNSET",
    includeInDownload: "UNSET",
    meta: [],
  };
}

export const animeCategories = [
  category(0, 0, "Default", true),
  category(1, 1, "Watching"),
  category(2, 2, "Plan to watch"),
  category(3, 3, "Favorites"),
];
/** The category the local videos are in, once there are any (mock-server.mjs, `state.localVideos`). */
export const localVideosCategory = category(4, 4, "Local videos");
export const mangaCategories = [
  category(0, 0, "Default", true),
  category(11, 1, "Reading"),
  category(12, 2, "Completed"),
];

/** Category ids of each library entry. */
export const entryCategories = {
  1: [1, 3],
  2: [1],
  4: [2],
  6: [3],
  102: [11],
  104: [12],
  105: [12],
};

/* --- episodes and chapters --- */

const EPISODES = 12;
const EP_SECONDS = 1440;

/** Episodes watched per anime (the rest unwatched); the next one is half watched. */
const watched = { 1: 4, 2: 7, 3: 2, 4: 0, 5: 12, 6: 1, 7: 3, 8: 0 };

const SUMMARIES = [
  "The crew leaves the first harbor at dawn and finds the lighthouse dark.",
  "A storm keeps everyone below deck, and an old map turns up in the galley.",
  "Fog on the strait. The navigator trusts the stars over the compass.",
  "A market town, a lost cat, and a keeper who won't say why the light went out.",
  "The ship runs aground on a sandbar; help comes from an unexpected boat.",
  "Night watch on the open sea, and a song the crew hasn't heard before.",
];

export function episodesOf(animeId) {
  const seen = watched[animeId] ?? 0;
  return Array.from({ length: EPISODES }, (_, i) => {
    const n = i + 1;
    return {
      id: animeId * 100 + n,
      animeId,
      url: `/anime/${animeId}/episode/${n}`,
      name: `Episode ${n}`,
      episodeNumber: n,
      scanlator: null,
      uploadDate: String(NOW - (EPISODES - n) * 7 * DAY),
      sourceOrder: n,
      isWatched: n <= seen,
      isBookmarked: false,
      fillermark: false,
      // Milliseconds, as Aniyomi keeps them
      lastSecondSeen:
        n === seen + 1 && seen > 0 ? "612000" : n <= seen ? String(EP_SECONDS * 1000) : "0",
      totalSeconds: n <= seen + 1 ? String(EP_SECONDS * 1000) : "0",
      // the first title's source gives each episode a preview and a summary (Episode previews, since 0.4.0)
      summary: animeId === 1 ? SUMMARIES[(n - 1) % SUMMARIES.length] : null,
      previewUrl: animeId === 1 ? `/api/v1/mock/preview/${n}.svg` : null,
      downloaded: animeId === 1 && (n === 6 || n === 7),
    };
  });
}

const CHAPTERS = 24;
const PAGES = 8;
const read = { 101: 9, 102: 20, 103: 3, 104: 24, 105: 24, 106: 0, 107: 12, 108: 1 };

export function chaptersOf(mangaId) {
  const done = read[mangaId] ?? 0;
  return Array.from({ length: CHAPTERS }, (_, i) => {
    const n = i + 1;
    return {
      id: mangaId * 100 + n,
      mangaId,
      url: `/manga/${mangaId}/chapter/${n}`,
      name: `Chapter ${n}`,
      chapterNumber: n,
      scanlator: null,
      uploadDate: String(NOW - (CHAPTERS - n) * 5 * DAY),
      sourceOrder: n,
      isRead: n <= done,
      isBookmarked: false,
      lastPageRead: n === done + 1 && done > 0 ? 3 : 0,
      lastReadAt: n <= done + 1 && done > 0 ? sec(NOW - (done + 1 - n + 1) * HOUR) : "0",
      pageCount: PAGES,
      isDownloaded: mangaId === 101 && (n === 11 || n === 12),
    };
  });
}

export const pagesOf = (chapterId) =>
  Array.from({ length: PAGES }, (_, p) => `/api/v1/mock/page/${chapterId}/${p}.svg`);

/* --- library extras --- */

export function libraryAnime() {
  return anime
    .filter((a) => a.inLibrary)
    .map((a) => {
      const eps = episodesOf(a.id);
      return {
        ...a,
        categories: (entryCategories[a.id] ?? []).map((id) => ({ id })),
        unwatchedCount: eps.filter((e) => !e.isWatched).length,
        lastSeenAt: watched[a.id] ? sec(NOW - a.id * 5 * HOUR) : "0",
        // the Date fetched sort: the newest episode's date (ms) and first fetch (s)
        latestUploadAt: String(NOW - ((a.id * 5) % 11) * DAY),
        latestFetchedAt: sec(NOW - ((a.id * 5) % 11) * DAY + HOUR),
        downloadCount: eps.filter((e) => e.downloaded).length,
      };
    });
}

export function libraryLocalVideos() {
  return localVideos.map((a, i) => ({
    ...a,
    categories: [{ id: localVideosCategory.id }],
    unwatchedCount: i % 3 === 1 ? 0 : 1,
    lastSeenAt: "0",
    latestUploadAt: String(NOW - i * DAY),
    latestFetchedAt: sec(NOW - i * DAY),
    downloadCount: 0,
  }));
}

export function libraryManga() {
  return manga
    .filter((m) => m.inLibrary)
    .map((m) => {
      const chs = chaptersOf(m.id);
      return {
        ...m,
        categories: { nodes: (entryCategories[m.id] ?? []).map((id) => ({ id })) },
        unreadCount: chs.filter((c) => !c.isRead).length,
        lastReadChapter: read[m.id] ? { lastReadAt: sec(NOW - (m.id - 100) * 4 * HOUR) } : null,
        latestUploadedChapter: { uploadDate: String(NOW - ((m.id * 3) % 13) * DAY) },
        latestFetchedChapter: { fetchedAt: sec(NOW - ((m.id * 3) % 13) * DAY + HOUR) },
        downloadCount: chs.filter((c) => c.isDownloaded).length,
      };
    });
}

/* --- history and updates --- */

export function animeHistory() {
  return [1, 2, 3, 6, 7]
    .map((id, i) => {
      const eps = episodesOf(id);
      const last = eps[Math.max(0, (watched[id] ?? 1) - 1)];
      const resume = eps.find((e) => !e.isWatched) ?? last;
      return {
        lastSeenAt: sec(NOW - (i * 9 + 1) * HOUR),
        anime: anime[id - 1],
        episode: last,
        resume,
      };
    })
    .concat([
      {
        lastSeenAt: sec(NOW - 3 * DAY),
        anime: anime[4],
        episode: episodesOf(5)[11],
        resume: episodesOf(5)[11],
      },
    ]);
}

export function mangaHistory() {
  return [101, 102, 103, 107, 108].map((id, i) => {
    const chs = chaptersOf(id);
    const last = chs[Math.max(0, (read[id] ?? 1) - 1)];
    const resume = chs.find((c) => !c.isRead) ?? last;
    return {
      lastReadAt: sec(NOW - (i * 7 + 2) * HOUR),
      manga: manga[id - 101],
      chapter: last,
      resume,
    };
  });
}

export function animeUpdates() {
  const items = [];
  [1, 3, 6, 2].forEach((id, i) => {
    const eps = episodesOf(id);
    eps.slice(-1 - (i % 2)).forEach((e) => {
      items.push({
        fetchedAt: String(Math.floor((NOW - (i * 6 + 2) * HOUR) / 1000)),
        anime: anime[id - 1],
        episode: e,
      });
    });
  });
  return items;
}

export function mangaUpdates() {
  const items = [];
  [101, 103, 107].forEach((id, i) => {
    chaptersOf(id)
      .slice(-2)
      .forEach((c) => {
        items.push({
          fetchedAt: String(Math.floor((NOW - (i * 5 + 1) * HOUR) / 1000)),
          manga: manga[id - 101],
          chapter: c,
        });
      });
  });
  return items;
}

export const updateMarks = {
  ANIME: [
    { entryId: 1, newCount: 1, markedAt: String(NOW - 2 * HOUR) },
    { entryId: 3, newCount: 2, markedAt: String(NOW - 8 * HOUR) },
  ],
  MANGA: [
    { entryId: 101, newCount: 2, markedAt: String(NOW - HOUR) },
    { entryId: 103, newCount: 2, markedAt: String(NOW - 6 * HOUR) },
  ],
};

export const libraryCheck = {
  running: false,
  trigger: "SCHEDULED",
  startedAt: String(NOW - 2 * HOUR - 60_000),
  finishedAt: String(NOW - 2 * HOUR),
  total: 16,
  done: 16,
  skipped: 2,
  checking: [],
  failures: [],
  found: [
    { entry: { kind: "ANIME", id: 1, title: anime[0].title }, newCount: 1 },
    { entry: { kind: "MANGA", id: 101, title: manga[0].title }, newCount: 2 },
  ],
  newEpisodes: 3,
  newChapters: 4,
  cancelled: false,
  nextScheduledAt: String(NOW + 5.5 * HOUR), // midnight
};

export const libraryUpdateSettings = {
  intervalHours: 24,
  checkOnOpen: true,
  skipCompleted: true,
  skipUnseen: false,
  skipNotStarted: false,
  notify: true,
};

/* --- downloads --- */

function dl(id, kind, state, entry, n, progress, extra = {}) {
  return {
    id,
    kind: kind === "anime" ? "ANIME" : "MANGA",
    state,
    entryId: entry.id,
    itemId: entry.id * 100 + n,
    entryTitle: entry.title,
    itemName: `${kind === "anime" ? "Episode" : "Chapter"} ${n}`,
    progressDone: progress[0],
    progressTotal: progress[1],
    progressUnit: kind === "anime" ? "BYTES" : "PAGES",
    bytes: kind === "anime" ? progress[0] : 0,
    totalBytes: kind === "anime" ? progress[1] : 0,
    tries: 0,
    error: null,
    addedAt: String(NOW - id * 60_000),
    finishedAt: "0",
    ...extra,
  };
}

const MB = 1024 * 1024;

export const downloadQueue = {
  items: [
    dl(1, "anime", "DOWNLOADING", anime[0], 8, [212 * MB, 486 * MB]),
    dl(2, "anime", "QUEUED", anime[0], 9, [0, 0]),
    dl(3, "anime", "QUEUED", anime[2], 3, [0, 0]),
    dl(4, "manga", "DOWNLOADING", manga[0], 13, [5, 8]),
    dl(5, "manga", "QUEUED", manga[0], 14, [0, 0]),
    dl(6, "manga", "FAILED", manga[2], 4, [2, 8], {
      tries: 3,
      error: "Sample Source answered HTTP 503",
    }),
  ],
  mangaDone: 2,
  animeDone: 2,
  lastFinishedAt: String(NOW - 20 * 60_000),
  heldBecause: null,
};

export const completedDownloads = {
  ANIME: [
    dl(20, "anime", "DONE", anime[0], 7, [431 * MB, 431 * MB], {
      finishedAt: String(NOW - 20 * 60_000),
    }),
    dl(21, "anime", "DONE", anime[0], 6, [455 * MB, 455 * MB], {
      finishedAt: String(NOW - 50 * 60_000),
    }),
  ],
  MANGA: [
    dl(22, "manga", "DONE", manga[0], 12, [8, 8], { finishedAt: String(NOW - 30 * 60_000) }),
    dl(23, "manga", "DONE", manga[0], 11, [8, 8], { finishedAt: String(NOW - 31 * 60_000) }),
  ],
};

/* --- settings --- */

const ROAMING = "C:\\Users\\you\\AppData\\Roaming\\Madoyomi";
const LOCAL = "C:\\Users\\you\\AppData\\Local\\Madoyomi";

export const paths = { data: ROAMING, logs: `${ROAMING}\\logs`, install: LOCAL };

export const downloadSettings = {
  maxParallel: 2,
  perSource: 1,
  autoDownload: false,
  path: `${ROAMING}\\downloads`,
  ffmpegPath: "",
  ytDlpPath: "",
  downloadAhead: 3,
  deleteAfterReading: false,
  deleteAfterWatching: true,
};

export const downloadTools = [
  {
    tool: "FFMPEG",
    ok: true,
    path: `${LOCAL}\\ffmpeg.exe`,
    origin: "SYSTEM_PROPERTY",
    version: "8.0",
    message: null,
  },
  {
    tool: "YT_DLP",
    ok: true,
    path: `${LOCAL}\\yt-dlp.exe`,
    origin: "SYSTEM_PROPERTY",
    version: "2026.11.20",
    message: null,
  },
];

export const downloadsFolder = {
  path: `${ROAMING}\\downloads`,
  defaultPath: `${ROAMING}\\downloads`,
  isDefault: true,
  reachable: true,
  change: null,
};

export const playerSettings = {
  watchedThreshold: 0.85,
  preferredQuality: "P1080",
  preferredServer: "",
  subtitleLanguage: "en",
  audioLanguage: "ja",
  mpvPath: "",
  window: "APP",
  volume: 80,
};

export const playerLanguages = [
  { code: "en", name: "English" },
  { code: "ja", name: "Japanese" },
  { code: "es", name: "Spanish" },
  { code: "fr", name: "French" },
  { code: "de", name: "German" },
];

export const mpvCheck = {
  ok: true,
  path: `${LOCAL}\\mpv\\mpv.exe`,
  origin: "SYSTEM_PROPERTY",
  version: "mpv v0.41.0",
  errorCode: null,
  message: null,
};

export const pageCache = {
  bytes: String(148 * MB),
  files: 412,
  limitBytes: String(512 * MB),
  path: `${ROAMING}\\cache\\pages`,
};

export const backups = [
  {
    name: "madoyomi-2026-11-28_06-00.madoyomi-backup",
    path: `${ROAMING}\\backups\\madoyomi-2026-11-28_06-00.madoyomi-backup`,
    size: String(184_320),
    modifiedAt: String(NOW - 12 * HOUR),
    automatic: true,
    format: "MADOYOMI",
  },
  {
    name: "madoyomi-2026-11-27_06-00.madoyomi-backup",
    path: `${ROAMING}\\backups\\madoyomi-2026-11-27_06-00.madoyomi-backup`,
    size: String(181_004),
    modifiedAt: String(NOW - 36 * HOUR),
    automatic: true,
    format: "MADOYOMI",
  },
  {
    name: "my-library.madoyomi-backup",
    path: `${ROAMING}\\backups\\my-library.madoyomi-backup`,
    size: String(179_220),
    modifiedAt: String(NOW - 4 * DAY),
    automatic: false,
    format: "MADOYOMI",
  },
];

export const backupSettings = {
  intervalHours: 24,
  keep: 5,
  includeLocalVideos: false,
  nextScheduledAt: String(NOW + 11 * HOUR),
  folder: `${ROAMING}\\backups`,
  lastError: null,
};

export function backupReport(name) {
  return {
    name,
    format: "MADOYOMI",
    createdAt: String(NOW - 4 * DAY),
    appVersion: "0.2.0",
    automatic: false,
    anime: 8,
    seasons: 0,
    episodes: 96,
    watchedEpisodes: 29,
    animeHistory: 6,
    animeCategories: 3,
    manga: 8,
    chapters: 192,
    readChapters: 93,
    mangaHistory: 5,
    mangaCategories: 2,
    repos: [
      {
        indexUrl: REPO_URL,
        kind: "ANIME",
        name: "Sample Repo",
        signingKey: HASH_A,
        added: true,
        isPlainHttp: false,
      },
    ],
    certificates: [
      { hash: HASH_A, trusted: true },
      { hash: HASH_B, trusted: false },
    ],
    extensions: extensions
      .filter((e) => e.isInstalled)
      .map((e) => ({
        pkgName: e.pkgName,
        kind: e.type,
        name: e.name,
        versionName: e.versionName,
        repoUrl: e.storeIndexUrl,
        signatureHash: e.signatureHash,
        installed: true,
        inRepo: true,
        trustedAfterRestore: e.isTrusted,
      })),
    missingSources: [],
    settingsFiles: ["player", "reader", "downloads", "updates"],
    pcSettings: ["Downloads folder (Settings, Downloads): D:\\Madoyomi"],
    sourcePreferences: 3,
  };
}

/* An Aniyomi backup and what "Find extensions" finds for it (the backup-extensions shot). */

export const TACHIBK = "aniyomi-library.tachibk";

export const tachibkFile = {
  name: TACHIBK,
  path: `${ROAMING}\\backups\\${TACHIBK}`,
  size: String(96_512),
  modifiedAt: String(NOW - HOUR),
  automatic: false,
  format: "TACHIYOMI",
};

const missing = (id, kind, name, entries) => ({
  id,
  kind,
  name,
  entries,
  extension: null,
  builtIn: false,
});
const PLACEHOLDER_TV = missing("101", "ANIME", "Placeholder TV", 6);
const TEST_COMICS = missing("202", "MANGA", "Test Comics", 14);
const CLOSED_COMICS = missing("203", "MANGA", "Closed Comics", 1);

export function tachibkReport() {
  return {
    ...backupReport(TACHIBK),
    format: "TACHIYOMI",
    createdAt: null,
    appVersion: null,
    repos: [
      {
        indexUrl: REPO_URL,
        kind: "MANGA",
        name: "Sample Manga Repo",
        signingKey: HASH_B,
        added: false,
      },
    ],
    certificates: [],
    extensions: [],
    missingSources: [PLACEHOLDER_TV, CLOSED_COMICS, TEST_COMICS],
    settingsFiles: [],
    sourcePreferences: 0,
  };
}

export function extensionSearch(repos) {
  const picked = repos?.includes(REPO_URL);
  const repo = (kind, name, signingKey, added) => ({
    indexUrl: REPO_URL,
    kind,
    name,
    signingKey,
    added,
    error: null,
    extensionsWithoutSources: 0,
  });
  const match = (source, pkgName, repoName, repoAdded) => ({
    pkgName,
    kind: source.kind,
    name: source.name,
    versionName: "1.4.2",
    repoUrl: REPO_URL,
    repoName,
    repoAdded,
    trusted: true,
    sources: [source],
  });
  const none = (s) => ({ id: s.id, kind: s.kind, reason: "NOT_LISTED", extension: null });
  return {
    repos: [
      repo("ANIME", "Sample Repo", HASH_A, true),
      ...(picked ? [repo("MANGA", "Sample Manga Repo", HASH_B, false)] : []),
    ],
    matches: [
      match(PLACEHOLDER_TV, "org.example.anime.placeholder", "Sample Repo", true),
      ...(picked
        ? [match(TEST_COMICS, "org.example.manga.testcomics", "Sample Manga Repo", false)]
        : []),
    ],
    unmatched: [none(CLOSED_COMICS), ...(picked ? [] : [none(TEST_COMICS)])],
  };
}

export const restoreIdle = {
  state: "IDLE",
  name: null,
  mode: null,
  step: null,
  current: 0,
  total: 0,
  title: null,
  problems: [],
  startedAt: "0",
  finishedAt: "0",
};

/* --- playback --- */

export function hostersOf() {
  const video = (index, res, preferred) => ({
    index,
    videoTitle: `${res}p`,
    resolution: res,
    bitrate: null,
    preferred,
    sourceIndex: index,
    matchesPreference: preferred,
    initialized: true,
    subtitleTracks: [{ lang: "English" }, { lang: "Spanish" }],
    audioTracks: [],
  });
  return [
    {
      index: 0,
      sourceIndex: 0,
      name: "Server A",
      lazy: false,
      state: "READY",
      errorCode: null,
      errorMessage: null,
      videos: [video(0, 1080, true), video(1, 720, false), video(2, 480, false)],
    },
    {
      index: 1,
      sourceIndex: 1,
      name: "Server B",
      lazy: false,
      state: "READY",
      errorCode: null,
      errorMessage: null,
      videos: [video(0, 1080, false), video(1, 720, false)],
    },
    {
      index: 2,
      sourceIndex: 2,
      name: "Server C",
      lazy: true,
      state: "IDLE",
      errorCode: null,
      errorMessage: null,
      videos: [],
    },
  ];
}

export function playbackSession(window = "APP") {
  return {
    id: "session-1",
    episodeId: 105,
    animeId: 1,
    title: `${anime[0].title} - Episode 5`,
    videoTitle: "1080p",
    state: "RUNNING",
    startedAt: String(NOW - 10 * 60_000),
    endedAt: null,
    exitCode: null,
    positionSeconds: 612,
    durationSeconds: EP_SECONDS,
    paused: false,
    window,
    windowFallback: null,
    volume: 80,
    muted: false,
    speed: 1,
    subtitleDelay: 0,
    subtitleTrackId: 1,
    audioTrackId: 1,
    chapter: 1,
    chapters: [
      { title: "Opening", timeSeconds: 0 },
      { title: "Part A", timeSeconds: 90 },
      { title: "Part B", timeSeconds: 690 },
      { title: "Ending", timeSeconds: 1350 },
    ],
    tracks: [
      { id: 1, type: "video", title: null, lang: null, selected: true, external: false },
      { id: 1, type: "audio", title: "Stereo", lang: "jpn", selected: true, external: false },
      { id: 2, type: "audio", title: "Stereo", lang: "eng", selected: false, external: false },
      { id: 1, type: "sub", title: "English", lang: "eng", selected: true, external: true },
      { id: 2, type: "sub", title: "Spanish", lang: "spa", selected: false, external: true },
    ],
    buffering: false,
  };
}

/* --- the shell (Tauri commands, see tauri-shim.mjs) --- */

export const appUpdate = {
  settings: {
    checkOnStart: true,
    skippedVersion: null,
    currentVersion: "1.0.0",
    install: "nsis",
    releasesUrl: "https://github.com/james-tanuwidjaja/madoyomi/releases/latest",
  },
};
