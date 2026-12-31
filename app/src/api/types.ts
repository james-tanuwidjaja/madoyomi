/*
 * Types of the backend's GraphQL API (server/UPSTREAM.md "Startup contract").
 *
 * Hand-written, not generated: each type has the fields the UI asks for, named as in the server's Kotlin types
 * (core: graphql/types/*.kt, upstream's; api: madoyomi/api/graphql/*.kt, Madoyomi's). The operation documents in
 * ./operations are checked against the live schema by src/api/__tests__/operations.live.spec.ts.
 *
 * GraphQL `LongString` (a Kotlin Long: source ids, version codes, epoch times) is a `string` here.
 */

import type { ApiError } from "./client";

/** A Kotlin `Long`, sent as a decimal string so it survives JavaScript numbers. */
export type LongString = string;

/** The two kinds of everything: extensions, repos, sources, entries. */
export type MediaKind = "anime" | "manga";

/** The server's `ExtensionKind`. */
export type ExtensionKind = "ANIME" | "MANGA";

export const extensionKindOf = (kind: MediaKind): ExtensionKind =>
  kind === "anime" ? "ANIME" : "MANGA";
export const mediaKindOf = (kind: ExtensionKind): MediaKind =>
  kind === "ANIME" ? "anime" : "manga";

// ---------------------------------------------------------------------------------------------------------------
// Errors

/** The server's `ErrorCode` (madoyomi.core.error), each with its HTTP status. */
export const SERVER_ERROR_CODES = [
  "REPO_FETCH_FAILED",
  "REPO_FORMAT_MISMATCH",
  "REPO_TYPE_MISMATCH",
  "NOT_FOUND",
  "SIGNATURE_INVALID",
  "SIGNATURE_CHANGED",
  "RISKY_EXTENSION",
  "HTTP_REPO",
  "UNTRUSTED",
  "PACKAGE_MISMATCH",
  "INSTALL_FAILED",
  "SOURCE_FAILED",
  "LOAD_FAILED",
  "EXTENSION_INCOMPATIBLE",
  "BROWSER_NEEDED",
  "PLAYER_NOT_FOUND",
  "NOT_A_WEB_ADDRESS",
  "PLAYER_FAILED",
  "DOWNLOADS_UNREACHABLE",
  "LOCAL_VIDEOS_UNREACHABLE",
  "BAD_REQUEST",
  "UNAUTHORIZED",
  "FORBIDDEN",
  "INTERNAL",
] as const;
export type ServerErrorCode = (typeof SERVER_ERROR_CODES)[number];

/**
 * Codes the client adds:
 * - `NETWORK`: the request didn't get an answer (the backend died, or is restarting);
 * - `BACKEND_UNAVAILABLE`: the request wasn't sent, because the backend isn't ready;
 * - `BAD_RESPONSE`: an answer that is neither GraphQL nor the REST error body.
 */
export type ClientErrorCode = "NETWORK" | "BACKEND_UNAVAILABLE" | "BAD_RESPONSE";

export type ErrorCode = ServerErrorCode | ClientErrorCode;

/** `errors[]` of a GraphQL response. The server puts `{code, details}` into `extensions`. */
export interface GraphQLErrorJson {
  message: string;
  path?: (string | number)[];
  extensions?: { code?: string; details?: unknown };
}

/** The body of every REST/binary error: `{code, message, details}` (the token filter's 401 included). */
export interface RestErrorBody {
  code: string;
  message: string;
  details: unknown;
}

// ---------------------------------------------------------------------------------------------------------------
// Repos and extensions

export type RepoIndexFormat = "AUTO" | "JSON" | "PROTOBUF";
export type ContentWarning = "SAFE" | "MIXED" | "NSFW";

/** A repo (`ExtensionStoreType`). */
export interface ExtensionStore {
  indexUrl: string;
  name: string;
  badgeLabel: string;
  type: ExtensionKind;
  format: RepoIndexFormat;
  signingKey: string;
  signingKeyTrusted: boolean;
  /** At an http address (not one on this PC): anyone on the way can change what it sends. */
  isPlainHttp: boolean;
  /** Epoch seconds, `"0"` if never refreshed. */
  lastRefreshedAt: LongString;
  lastError: string | null;
  contactWebsite: string;
  extensions: { totalCount: number };
}

export type CompatIssueKind =
  "MISSING_CLASS" | "MISSING_MEMBER" | "ABSTRACT_METHOD" | "STUB" | "CLASS_NOT_FOUND";

/** `ExtensionCompatIssueType`: one Android or extension API the extension needs and doesn't get. */
export interface ExtensionCompatIssue {
  kind: CompatIssueKind;
  /** The missing class or member, or the stubbed method. */
  target: string;
  /** `RUNTIME`: hit by its code; `STATIC`: found by the install-time link check. */
  origin: "RUNTIME" | "STATIC";
  /** Where it was first seen: a source operation, or (for `STATIC`) a jar class. */
  context: string | null;
  count: LongString;
}

/** What `updateExtension`'s patch can ask for. */
export type ExtensionAction = "install" | "update" | "uninstall";

/** The package of upstream's fake "Local source" extension (manga, source id 0): built in, not from a repo. */
export const LOCAL_SOURCE_PKG = "eu.kanade.tachiyomi.source.local";

/** `ExtensionType`: an extension listed by a repo, installed or not. */
export interface Extension {
  pkgName: string;
  name: string;
  type: ExtensionKind;
  lang: string;
  versionName: string;
  versionCodeLong: LongString;
  contentWarning: ContentWarning;
  /** Server-relative (`/api/v1/extension/icon/…`): load it through `assetUrl`. */
  iconUrl: string;
  storeIndexUrl: string | null;
  isInstalled: boolean;
  /** A newer version is listed: by its own repo, or by another one (`updateOffer`). */
  hasUpdate: boolean;
  /** The newer version when only another repo has it: updating to it needs the user's yes (`ExtensionConsent`). */
  updateOffer: ExtensionOffer | null;
  isObsolete: boolean;
  isLoaded: boolean;
  isTorrent: boolean;
  /** The verified signing-certificate hash; null until installed. */
  signatureHash: string | null;
  isTrusted: boolean;
  /** Empty for an extension that hasn't run (and after a backend restart, for runtime issues). */
  compatIssues: ExtensionCompatIssue[];
}

/** `ExtensionOffer`: a newer version that another repo than the extension's own lists. */
export interface ExtensionOffer {
  indexUrl: string;
  repoName: string;
  signatureHash: string;
  versionName: string;
}

/** What the user agreed to for one install or update: exactly what the app showed them, nothing else. */
export interface ExtensionConsent {
  /** The APK whose scan findings they accepted (`RISKY_EXTENSION`'s `fileHash`). */
  riskyFile?: string;
  /** The repo and certificate the update may come from. */
  moveTo?: { indexUrl: string; signatureHash: string };
}

/** `TrustedSignatureType`, as `trustExtension` returns it. */
export interface TrustedSignature {
  hash: string;
  origin: "STORE" | "USER";
}

/** `InstallState` of `extensionInstallProgress`. */
export type InstallState = "DOWNLOADING" | "VERIFYING" | "CONVERTING" | "INSTALLED" | "FAILED";

/** An `extensionInstallProgress` event. */
export interface ExtensionInstallProgress {
  pkgName: string;
  type: ExtensionKind | null;
  state: InstallState;
  errorCode: ServerErrorCode | null;
  message: string | null;
}

/** An `extensionStoreRefreshed` event: one per repo per refresh. */
export interface ExtensionStoreRefreshed {
  indexUrl: string;
  type: ExtensionKind;
  ok: boolean;
  error: string | null;
  extensionCount: number;
}

// ---------------------------------------------------------------------------------------------------------------
// Sources

/** What anime and manga sources share (`AnimeSourceType`, `SourceType`). */
export interface SourceBase {
  id: LongString;
  name: string;
  lang: string;
  contentWarning: ContentWarning;
  /** Server-relative: load it through `assetUrl`. */
  iconUrl: string;
  /** The site the source reads, if it has one (the Local source has none). */
  baseUrl: string | null;
  /** Null for an anime source that can't be used (untrusted, not loadable). */
  supportsLatest: boolean | null;
  isConfigurable: boolean | null;
  extension: { pkgName: string; name: string; isTrusted: boolean; isLoaded: boolean };
}

/** Upstream's built-in Local source (manga): its fake extension has no signature, but it is always usable. */
export const LOCAL_SOURCE_ID = "0";

/**
 * Madoyomi's built-in "Local videos" source (anime, `madoyomi.core.local.LocalVideoSource`): the user's own video files,
 * in the folders chosen in Settings. Its episodes play from their files, and there is nothing to download.
 */
export const LOCAL_VIDEOS_SOURCE_ID = "1883143175514989321";

/** The hidden browser some sources need (`sourceBrowser`): off until the user asks for it. */
export interface SourceBrowser {
  state: "OFF" | "DOWNLOADING" | "READY" | "FAILED";
  /** How much is downloaded, 0 to 100 (100: being unpacked); null when not downloading or not known yet. */
  percent: number | null;
  /** Why it failed, for `FAILED`. */
  error: string | null;
}

/** A chosen folder of the user's own videos (`localVideoFolders`). */
export interface LocalVideoFolder {
  /** What its titles are stored under; it stays when the folder is changed. */
  key: string;
  path: string;
  /** False when the folder isn't there (an unplugged drive). */
  reachable: boolean;
  /** Its titles are in the library by themselves. */
  showInLibrary: boolean;
}

/** What `syncLocalVideos` changed in the library, in titles. */
export interface LocalVideosSync {
  added: number;
  /** Their files are gone. */
  removed: number;
  /** New episodes, another name or another cover. */
  updated: number;
}

export interface Source extends SourceBase {
  kind: MediaKind;
}

export type BrowseType = "POPULAR" | "LATEST" | "SEARCH";

// Filters: upstream's GraphQL `Filter` union (graphql/types/SourceType.kt), for both kinds.

export interface HeaderFilter {
  __typename: "HeaderFilter";
  name: string;
}
export interface SeparatorFilter {
  __typename: "SeparatorFilter";
  name: string;
}
export interface SelectFilter {
  __typename: "SelectFilter";
  name: string;
  values: string[];
  /** Selected index. */
  selectDefault: number;
}
export interface TextFilter {
  __typename: "TextFilter";
  name: string;
  textDefault: string;
}
export interface CheckBoxFilter {
  __typename: "CheckBoxFilter";
  name: string;
  checkBoxDefault: boolean;
}
export type TriState = "IGNORE" | "INCLUDE" | "EXCLUDE";
export interface TriStateFilter {
  __typename: "TriStateFilter";
  name: string;
  triStateDefault: TriState;
}
export interface SortSelection {
  index: number;
  ascending: boolean;
}
export interface SortFilter {
  __typename: "SortFilter";
  name: string;
  values: string[];
  sortDefault: SortSelection | null;
}
/** A group holds one level of the other filters (never another group). */
export interface GroupFilter {
  __typename: "GroupFilter";
  name: string;
  filters: Exclude<Filter, GroupFilter>[];
}
export type Filter =
  | HeaderFilter
  | SeparatorFilter
  | SelectFilter
  | TextFilter
  | CheckBoxFilter
  | TriStateFilter
  | SortFilter
  | GroupFilter;

/** Input `FilterChange`: `position` in the list (or group), and the one state of that filter's kind. */
export interface FilterChange {
  position: number;
  selectState?: number;
  textState?: string;
  checkBoxState?: boolean;
  triState?: TriState;
  sortState?: SortSelection;
  groupChange?: FilterChange;
}

// Preferences: upstream's GraphQL `Preference` union, for both kinds.

interface PreferenceBase {
  key: string | null;
  title: string | null;
  summary: string | null;
  visible: boolean;
  enabled: boolean;
}
export interface SwitchPreference extends PreferenceBase {
  __typename: "SwitchPreference";
  switchCurrentValue: boolean | null;
  switchDefault: boolean;
}
export interface CheckBoxPreference extends PreferenceBase {
  __typename: "CheckBoxPreference";
  checkBoxCurrentValue: boolean | null;
  checkBoxDefault: boolean;
}
export interface EditTextPreference extends PreferenceBase {
  __typename: "EditTextPreference";
  editTextCurrentValue: string | null;
  editTextDefault: string | null;
  dialogTitle: string | null;
  dialogMessage: string | null;
  text: string | null;
}
export interface ListPreference extends PreferenceBase {
  __typename: "ListPreference";
  listCurrentValue: string | null;
  listDefault: string | null;
  entries: string[];
  entryValues: string[];
}
export interface MultiSelectListPreference extends PreferenceBase {
  __typename: "MultiSelectListPreference";
  multiSelectCurrentValue: string[] | null;
  multiSelectDefault: string[] | null;
  dialogTitle: string | null;
  dialogMessage: string | null;
  entries: string[];
  entryValues: string[];
}
export type Preference =
  | SwitchPreference
  | CheckBoxPreference
  | EditTextPreference
  | ListPreference
  | MultiSelectListPreference;

/** Input `SourcePreferenceChange`: `position` in the preference list, and the state for that preference's kind. */
export interface SourcePreferenceChange {
  position: number;
  switchState?: boolean;
  checkBoxState?: boolean;
  editTextState?: string;
  listState?: string;
  multiSelectState?: string[];
}

// ---------------------------------------------------------------------------------------------------------------
// Entries

/** `MangaStatus`, plus Aniyomi's `UPCOMING` for anime. */
export type EntryStatus =
  | "UNKNOWN"
  | "ONGOING"
  | "COMPLETED"
  | "LICENSED"
  | "PUBLISHING_FINISHED"
  | "CANCELLED"
  | "ON_HIATUS"
  | "UPCOMING";

interface EntryBase {
  id: number;
  sourceId: LongString;
  url: string;
  title: string;
  /** Server-relative thumbnail route (with the source's headers), null if the source gave none. */
  thumbnailUrl: string | null;
  initialized: boolean;
  inLibrary: boolean;
  /** Epoch seconds when it was last added to the library ("0" if never). Kept when it is removed. */
  inLibraryAt: LongString;
}

/** `AnimeType`. A season is an entry with a `parentId`. */
export interface Anime extends EntryBase {
  artist: string | null;
  author: string | null;
  description: string | null;
  genre: string[];
  status: EntryStatus;
  /** `Episodes`: has episodes; `Seasons`: has seasons (other entries). */
  fetchType: "Episodes" | "Seasons";
  seasonNumber: number;
  parentId: number | null;
}

/** `EpisodeType`. */
export interface Episode {
  id: number;
  animeId: number;
  url: string;
  name: string;
  episodeNumber: number;
  scanlator: string | null;
  /** Epoch milliseconds. */
  uploadDate: LongString;
  /** Oldest = 1. */
  sourceOrder: number;
  isWatched: boolean;
  isBookmarked: boolean;
  fillermark: boolean;
  /** Playback position in **milliseconds**, despite the name (as the Aniyomi app stores it). */
  lastSecondSeen: LongString;
  /** Duration in milliseconds, "0" while unknown. */
  totalSeconds: LongString;
  summary: string | null;
  previewUrl: string | null;
  /** Downloaded; Play plays its file (`playDownloadedEpisode`), offline too. */
  downloaded?: boolean;
}

/** `UpdateEpisodePatch` (`updateEpisode(s)`): what to change; a field left out stays. */
export interface EpisodePatch {
  /** False also clears the position (as Aniyomi does), unless `lastSecondSeen` is given. */
  isWatched?: boolean;
  isBookmarked?: boolean;
  /** Milliseconds (a LongString, as the field it sets), clamped to [0, the duration if known]. */
  lastSecondSeen?: LongString;
}

/**
 * `UpdateChapterPatch` (upstream's `updateChapter(s)`): what to change; a field left out stays.
 * Upstream stamps `lastReadAt` whenever `lastPageRead` is given.
 */
export interface ChapterPatch {
  isRead?: boolean;
  isBookmarked?: boolean;
  /** The page index (0-based), clamped by the backend to [0, the chapter's page count]. */
  lastPageRead?: number;
}

/** `MangaType`. */
export interface Manga extends EntryBase {
  artist: string | null;
  author: string | null;
  description: string | null;
  genre: string[];
  status: EntryStatus;
}

/** `ChapterType`. */
export interface Chapter {
  id: number;
  mangaId: number;
  url: string;
  name: string;
  chapterNumber: number;
  scanlator: string | null;
  uploadDate: LongString;
  sourceOrder: number;
  isRead: boolean;
  isBookmarked: boolean;
  lastPageRead: number;
  /** When `lastPageRead` was last saved, epoch seconds ("0": never). "Continue reading" follows it. */
  lastReadAt: LongString;
  pageCount: number;
  /** Downloaded as a CBZ (upstream's `isDownloaded`, the user's); the reader reads it offline. */
  isDownloaded?: boolean;
}

/** A browse result card, the same for both kinds. */
export interface EntrySummary {
  kind: MediaKind;
  id: number;
  title: string;
  thumbnailUrl: string | null;
  inLibrary: boolean;
}

/**
 * A library card: a summary with the time it was added (epoch seconds) and the categories it is in (their ids,
 * never the Default category's; none means it is in Default).
 */
export interface LibraryEntry extends EntrySummary {
  /** The entry's source (also one that isn't installed any more): the Migrate tab groups by it. */
  sourceId: LongString;
  inLibraryAt: number;
  categoryIds: number[];
  /**
   * The card's badge: episodes not watched (`AnimeType.unwatchedCount`, a Seasons entry's seasons
   * included) or chapters not read (upstream's `MangaType.unreadCount`).
   */
  unreadCount: number;
  /** When an episode was last played or a chapter last read, epoch seconds (0: never); the "Last watched/read" sort. */
  lastReadAt: number;
  /**
   * The "Date fetched" sort: epoch seconds of the newest chapter's or episode's release date from the source, or
   * when Madoyomi first fetched it when the source gives no date (`releasedFromSource` false); 0 without chapters or
   * episodes. See utils/releaseDate.ts.
   */
  releasedAt: number;
  releasedFromSource: boolean;
  /**
   * Chapters downloaded (upstream's `MangaType.downloadCount`) or episodes downloaded
   * (`AnimeType.downloadCount`, a Seasons entry's seasons included).
   */
  downloadCount?: number;
}

/**
 * What a migration carries over to the new entry (all but `keepOld` and `deleteDownloads` on by default). Migrate
 * takes the old entry out of the library; Copy (`keepOld`) keeps it.
 */
export interface MigrationOptions {
  /** Read or watched marks, bookmarks and positions, matched by chapter or episode number. */
  progress: boolean;
  categories: boolean;
  /** When the matched chapters were last read or the episodes last played (Migrate moves it). */
  history: boolean;
  /** Deletes the old entry's downloads afterwards. */
  deleteDownloads: boolean;
}

export interface MigrationResult {
  targetId: number;
  /** Chapters or episodes of the new entry with the same number as one of the old entry's. */
  matched: number;
  /** Chapters or episodes newly marked read or watched. */
  markedDone: number;
  downloadsDeleted: number;
}

/**
 * A History row: an entry with its episode or chapter played or read last. `item` is that episode
 * or chapter, `resume` what Resume opens: the item itself, or when it is finished the first unfinished one after it.
 */
export interface HistoryItem {
  kind: MediaKind;
  entry: EntrySummary;
  item: HistoryTarget;
  resume: HistoryTarget;
  /** Epoch seconds. */
  at: number;
}

/** An episode or chapter as a History row shows it. */
export interface HistoryTarget {
  id: number;
  name: string;
  done: boolean;
  /** Manga: the page reading stopped at (from 0) and the chapter's page count (-1 or 0 while unknown). */
  pages?: { lastPageRead: number; pageCount: number };
  /** Anime: the position and duration in milliseconds (0 while unknown). */
  progress?: { positionMs: number; durationMs: number };
}

export interface HistoryPage {
  items: HistoryItem[];
  hasMore: boolean;
}

/** Upstream's `IncludeOrExclude` (a category's update and download flags; UNSET follows the global setting). */
export type IncludeOrExclude = "INCLUDE" | "EXCLUDE" | "UNSET";

/**
 * A library category: upstream's `CategoryType` for manga, Madoyomi's `AnimeCategoryType` for anime,
 * the same fields. One list per kind. The Default category (`isDefaultCategory`) holds the entries in no other one.
 */
export interface LibraryCategory {
  id: number;
  /** 0 for Default, then 1, 2, … */
  order: number;
  name: string;
  /** New library entries go into it. */
  default: boolean;
  isDefaultCategory: boolean;
  includeInUpdate: IncludeOrExclude;
  includeInDownload: IncludeOrExclude;
  meta: { key: string; value: string }[];
}

/** A change to a category: a field left out stays. */
export interface CategoryPatch {
  name?: string;
  default?: boolean;
  /** The Categories dialog's "Updates" and "Downloads" flags (UNSET when on, EXCLUDE when off). */
  includeInUpdate?: IncludeOrExclude;
  includeInDownload?: IncludeOrExclude;
}

/** A change to entries' categories, as upstream's `UpdateMangaCategoriesPatch`. */
export interface EntryCategoriesPatch {
  clearCategories?: boolean;
  addToCategories?: number[];
  removeFromCategories?: number[];
}

/** A season of a `Seasons` anime: an entry of its own, shown as a card. */
export interface AnimeSeason {
  id: number;
  title: string;
  thumbnailUrl: string | null;
  inLibrary: boolean;
  seasonNumber: number;
}

/**
 * A refresh from the source, with the data as stored afterwards. `error` is the source's failure, if any: the data
 * is then what was stored before.
 */
export interface AnimeRefresh {
  anime: Anime;
  episodes: Episode[];
  seasons: AnimeSeason[];
  error: ApiError | null;
}
export interface MangaRefresh {
  manga: Manga;
  chapters: Chapter[];
  error: ApiError | null;
}

/** One page of `fetchSourceAnime`/`fetchSourceManga`. */
export interface SourcePage {
  items: EntrySummary[];
  hasNextPage: boolean;
}

// ---------------------------------------------------------------------------------------------------------------
// Videos and playback

export interface VideoHeader {
  name: string;
  value: string;
}
export interface VideoTrack {
  url: string;
  lang: string;
}
export interface VideoTimestamp {
  start: number;
  end: number;
  name: string;
  type: string;
}

/** `EpisodeVideoType`. */
export interface Video {
  index: number;
  videoTitle: string;
  videoUrl: string;
  resolution: number | null;
  bitrate: number | null;
  headers: VideoHeader[];
  preferred: boolean;
  /** Its position in the source's own order (`index` is its position in the list, sorted by the player settings). */
  sourceIndex: number;
  /** It is in the front group of its hoster by the preferred server or quality (Settings → Player); false without one. */
  matchesPreference: boolean;
  /** False: call `resolveEpisodeVideo` before playing it. */
  initialized: boolean;
  subtitleTracks: VideoTrack[];
  audioTracks: VideoTrack[];
  timestamps: VideoTimestamp[];
  mpvArgs: VideoHeader[];
}

export type HosterState = "READY" | "IDLE" | "ERROR";

/** `EpisodeHosterType`. */
export interface Hoster {
  index: number;
  /** Its position in the source's own order (`index` is its position in the list, sorted by the preferred server). */
  sourceIndex: number;
  name: string;
  lazy: boolean;
  state: HosterState;
  videos: Video[];
  errorCode: ServerErrorCode | null;
  errorMessage: string | null;
}

/** What the UI chooses a video by (`EPISODE_VIDEOS_MUTATION`): the backend keeps the URL and headers. */
export type VideoChoice = Pick<
  Video,
  | "index"
  | "videoTitle"
  | "resolution"
  | "bitrate"
  | "preferred"
  | "sourceIndex"
  | "matchesPreference"
  | "initialized"
> & {
  subtitleTracks: Pick<VideoTrack, "lang">[];
  audioTracks: Pick<VideoTrack, "lang">[];
};

/** A hoster with its videos as {@link VideoChoice}s. */
export type HosterChoice = Omit<Hoster, "videos"> & { videos: VideoChoice[] };

/** `PlaybackSessionType.state`: mpv is running, exited by itself (closed, ended, failed), or was stopped. */
export type PlaybackState = "RUNNING" | "EXITED" | "STOPPED";

/** `PlayerWindow`: where episodes play, the Madoyomi window or mpv's own. */
export type PlayerWindow = "APP" | "SEPARATE";

/** `PlaybackTrackType`: a subtitle, audio or video track of the playing file, as mpv lists it. */
export interface PlaybackTrack {
  /** mpv's id, per type: what `playbackControl`'s subtitleTrack and audioTrack take. */
  id: number;
  type: "sub" | "audio" | "video" | string;
  title: string | null;
  lang: string | null;
  selected: boolean;
  /** Added from the source (or a download's file), not the file's own. */
  external: boolean;
}

/** `PlaybackChapterType`. */
export interface PlaybackChapter {
  title: string;
  timeSeconds: number;
}

/** `PlaybackSessionType`: the backend's mpv session (one at a time). */
export interface PlaybackSession {
  id: string;
  episodeId: number;
  animeId: number;
  /** "<anime> - <episode>", mpv's window title. */
  title: string;
  videoTitle: string;
  state: PlaybackState;
  /** Epoch milliseconds. */
  startedAt: LongString;
  endedAt: LongString | null;
  exitCode: number | null;
  /** mpv's position in seconds; null until mpv reports it over IPC. */
  positionSeconds: number | null;
  durationSeconds: number | null;
  paused: boolean;
  /** Where it plays. */
  window: PlayerWindow;
  /** Why it plays in a separate window although the settings ask for the app's; null otherwise. */
  windowFallback: string | null;
  /** 0 to 130; null until mpv reports it. */
  volume: number | null;
  muted: boolean;
  speed: number;
  /** Seconds; positive shows the subtitles later. */
  subtitleDelay: number;
  subtitleTrackId: number | null;
  audioTrackId: number | null;
  /** 0-based; null before the first chapter or without chapters. */
  chapter: number | null;
  chapters: PlaybackChapter[];
  tracks: PlaybackTrack[];
  /** mpv waits for its cache. */
  buffering: boolean;
}

/** `playbackControl`'s changes: each one given is sent, in this order. */
export interface PlaybackControl {
  pause?: boolean;
  seekTo?: number;
  seekBy?: number;
  volume?: number;
  mute?: boolean;
  speed?: number;
  subtitleTrack?: number;
  subtitlesOff?: boolean;
  audioTrack?: number;
  subtitleDelay?: number;
  chapter?: number;
  chapterStep?: number;
}

/**
 * `PlaybackEventType.type`. CLOSED is always a session's last event. RETRYING: mpv
 * couldn't open the video, and the backend fetches the episode's videos again once; the session's CLOSED follows,
 * then the new session's events, or ERROR.
 */
export type PlaybackEventKind =
  "STARTED" | "PROGRESS" | "STATE" | "WATCHED" | "ENDED" | "RETRYING" | "ERROR" | "CLOSED";

/** `PlaybackVideoRefType`: a video by its hoster's name and its title and resolution (indexes change per fetch). */
export interface PlaybackVideoRef {
  hosterName: string;
  videoTitle: string;
  resolution: number | null;
}

/** `playbackEvents`: something that happened in a playback session. */
export interface PlaybackEvent {
  type: PlaybackEventKind;
  session: PlaybackSession;
  /** ENDED: the next episode in the source's order, if any. */
  nextEpisodeId: number | null;
  /**
   * ENDED: mpv's end-file reason ("eof", or "quit" past the watched threshold). CLOSED: "moved" when the episode
   * plays on in a new session (the other window, or a separate one when the app's couldn't show it).
   */
  reason: string | null;
  /** RETRYING, ERROR: what went wrong. */
  message: string | null;
  /** RETRYING, ERROR: the last HTTP error status in mpv's log, if any. */
  httpStatus: number | null;
  /** ERROR: the videos had been fetched again before it (the failure is final). */
  retried: boolean;
  /** RETRYING, ERROR: the video that failed. */
  failedVideo: PlaybackVideoRef | null;
  /** ERROR: the video to offer instead, the next in the source's order, if there is one. */
  nextVideo: PlaybackVideoRef | null;
}

/** The schema's `QualityPreference`: the source's own order, the highest quality, or a resolution. */
export type VideoQualityPreference =
  "SOURCE" | "HIGHEST" | "P2160" | "P1080" | "P720" | "P480" | "P360";

/**
 * `PlayerSettingsType`: the backend's player settings (Settings → Player), kept in its data dir. A language is a
 * `PlayerLanguage.code`, "" for the source's choice, or "off" (subtitles only); `mpvPath` "" uses `MADOYOMI_MPV` or PATH.
 */
export interface PlayerSettings {
  /** The share of the duration at which an episode is marked watched: 0.5 to 0.95, in steps of 0.05. */
  watchedThreshold: number;
  preferredQuality: VideoQualityPreference;
  preferredServer: string;
  subtitleLanguage: string;
  audioLanguage: string;
  mpvPath: string;
  /** Where episodes play. */
  window: PlayerWindow;
  /** The volume each episode starts at, 0 to 130: the last one set. */
  volume: number;
}

/** `PlayerWindowSupportType`: whether the Madoyomi window can show video here. */
export interface PlayerWindowSupport {
  available: boolean;
  message: string | null;
}

/** `PlayerSettingsPatch`: only the fields given change. */
export type PlayerSettingsPatch = Partial<PlayerSettings>;

/** `PlayerLanguageType`: a language the track preferences can match. */
export interface PlayerLanguage {
  code: string;
  name: string;
}

/** `MpvOrigin`: where the mpv in use comes from. */
export type MpvOrigin = "SETTINGS" | "SYSTEM_PROPERTY" | "ENV" | "PATH";

/** `MpvCheckType`: whether an mpv path (or the one in use) runs `mpv --version`. */
export interface MpvCheck {
  ok: boolean;
  path: string | null;
  origin: MpvOrigin | null;
  /** The first line of `mpv --version` ("mpv v0.40.0 …"). */
  version: string | null;
  errorCode: ServerErrorCode | null;
  message: string | null;
}

// ---------------------------------------------------------------------------------------------------------------
// Manga reader

/**
 * `fetchChapterPages` (upstream's): a chapter's page routes and the chapter (with its `pageCount`, `lastPageRead`
 * and `isRead`). Each route is `/api/v1/manga/{mangaId}/chapter/{sourceOrder}/page/{index}`: the backend fetches the
 * image through the source and caches it, so `assetUrl` adds only the token.
 */
export interface ChapterPages {
  pages: string[];
  chapter: Chapter;
}

/** `PrefetchChapterPagesPayload`: the pages being fetched in the background, and those cached already. */
export interface PrefetchResult {
  chapterId: number;
  pageCount: number;
  queued: number[];
  cached: number[];
}

/** `ReaderSettingsType`: the reader settings the backend applies (Settings → Reader), kept in its data dir. */
export interface ReaderSettings {
  /** The chapter-page cache's cap in MiB: 256 to 10240 (default 1024). */
  pageCacheLimitMb: number;
}

/** A manga's meta and its source's name (`MANGA_READER_META_QUERY`), for its own reader settings. */
export interface MangaReaderMeta {
  mangaId: number;
  meta: { key: string; value: string }[];
  sourceName: string | null;
  /** How its source says it is read (null: it states nothing, as most). */
  stated: SourceReadingMode | null;
}

/** `SourceReadingMode`: how a source says a manga is read. */
export type SourceReadingMode = "RIGHT_TO_LEFT" | "LEFT_TO_RIGHT" | "LONG_STRIP";

/** `ReaderSettingsPatch`: only the fields given change. */
export type ReaderSettingsPatch = Partial<ReaderSettings>;

/** `PageCacheType`: what the chapter-page cache holds. */
export interface PageCache {
  bytes: LongString;
  files: number;
  limitBytes: LongString;
  /** `<data dir>/cache/manga`. */
  path: string;
}

// ---------------------------------------------------------------------------------------------------------------
// Library updates

/** An entry a library update check looked at. */
export interface LibraryCheckEntry {
  kind: ExtensionKind;
  id: number;
  title: string;
}

/**
 * The library update check that runs, else the last one (Madoyomi's `LibraryCheckType`): the `libraryCheck` query and
 * the `libraryUpdates` subscription (the WS "library.updates" event). Times are epoch milliseconds ("0": never).
 */
export interface LibraryCheck {
  running: boolean;
  trigger: "MANUAL" | "SCHEDULED" | "APP_OPENED" | null;
  startedAt: LongString;
  finishedAt: LongString;
  total: number;
  /** Entries checked, failed ones included. */
  done: number;
  /** Entries the settings or their update strategy left out. */
  skipped: number;
  checking: LibraryCheckEntry[];
  failures: { entry: LibraryCheckEntry; error: string }[];
  /** The entries the check found new items in. */
  found: { entry: LibraryCheckEntry; newCount: number }[];
  newEpisodes: number;
  newChapters: number;
  cancelled: boolean;
  /** The next scheduled check, or null while the schedule is off. */
  nextScheduledAt: LongString | null;
}

/** Settings → Updates, kept by the backend for both kinds. */
export interface LibraryUpdateSettings {
  /** Hours between scheduled checks, at fixed times from midnight; 0: off. */
  intervalHours: 0 | 6 | 12 | 24;
  /** Check when the app opens, unless a check finished in the last hour. */
  checkOnOpen: boolean;
  skipCompleted: boolean;
  /** Skip entries with unwatched episodes or unread chapters. */
  skipUnseen: boolean;
  /** Skip entries with nothing watched or read yet. */
  skipNotStarted: boolean;
  /** A Windows toast when a check finds new items (the app shows it). */
  notify: boolean;
}

/** An Updates row: a new episode or chapter of a library entry, with when it was fetched (epoch seconds). */
export interface UpdatesItem {
  kind: MediaKind;
  /** The episode's or chapter's entry (for an anime season, the season). */
  entry: EntrySummary;
  item: HistoryTarget;
  at: number;
}

export interface UpdatesPage {
  items: UpdatesItem[];
  hasMore: boolean;
}

/**
 * Where a download is: waiting its turn, being downloaded, paused, failed after its retries, or done
 * (in the completed list until it is cleared or its file deleted).
 */
export type DownloadItemState = "QUEUED" | "DOWNLOADING" | "PAUSED" | "FAILED" | "DONE";

/**
 * What a download's `progressDone`/`progressTotal` count: a chapter's pages; a file's bytes (as thousandths,
 * with `totalBytes`); the seconds ffmpeg wrote of the episode's duration (HLS, DASH); yt-dlp's segments.
 */
export type DownloadProgressUnit = "PAGES" | "BYTES" | "SECONDS" | "SEGMENTS";

/** An episode or chapter in the download queue or the completed list. */
export interface DownloadItem {
  id: number;
  kind: MediaKind;
  state: DownloadItemState;
  /** The manga or anime. */
  entryId: number;
  /** The chapter or episode. */
  itemId: number;
  entryTitle: string;
  itemName: string;
  /** How far it got of `progressTotal` (0 before that is known), in `progressUnit`. */
  progressDone: number;
  progressTotal: number;
  progressUnit: DownloadProgressUnit;
  /** Bytes written so far; the file's size once done. */
  bytes: number;
  /** The size it will have, when known (0: unknown). */
  totalBytes: number;
  /** Failed attempts since it was queued or retried. */
  tries: number;
  error: string | null;
  /** Epoch milliseconds. */
  addedAt: number;
  /** Epoch milliseconds; 0 until done. */
  finishedAt: number;
}

/** The queue: every unfinished item of both kinds in order, and how many of each kind are in the completed list. */
export interface DownloadQueue {
  items: DownloadItem[];
  mangaDone: number;
  animeDone: number;
  /** Epoch milliseconds of the last item done (0: none in the completed list): the completed list is fetched again. */
  lastFinishedAt: number;
  /** Why nothing new starts (the downloads folder is moving or out of reach), or null. */
  heldBecause: string | null;
}

/** What happens to what is downloaded when the downloads folder changes (the user picks, each time). */
export type DownloadsFolderMode = "MOVE" | "START_EMPTY";

/** The downloads folder (Settings → Downloads). */
export interface DownloadsFolder {
  path: string;
  /** The data dir's downloads folder. */
  defaultPath: string;
  isDefault: boolean;
  /** False when the folder isn't there (an unplugged drive). */
  reachable: boolean;
  /** The last change since the backend started. */
  change: {
    mode: DownloadsFolderMode;
    state: "MOVING" | "DONE" | "FAILED";
    from: string;
    to: string;
    filesDone: number;
    filesTotal: number;
    bytesDone: number;
    bytesTotal: number;
    /** FAILED: why; DONE: what was left behind, if anything. */
    message: string | null;
    startedAt: number;
    finishedAt: number | null;
  } | null;
}

export interface CompletedDownloadsPage {
  items: DownloadItem[];
  hasMore: boolean;
}

/** Settings → Downloads, kept by the backend for both kinds. */
export interface DownloadSettings {
  /** Downloads at once, all sources together (1 to 10). */
  maxParallel: number;
  /** Downloads at once from one source (1 to 3). */
  perSource: number;
  /** Queue the new chapters a library update finds in categories with Downloads on (off on a fresh install). */
  autoDownload: boolean;
  /** The folder downloads are saved in (read only). */
  path: string;
  /** The ffmpeg for HLS episodes; "" looks for one (`MADOYOMI_FFMPEG`, then PATH). */
  ffmpegPath: string;
  /** The yt-dlp to fall back on; "" looks for one (`MADOYOMI_YTDLP`, then PATH). */
  ytDlpPath: string;
  /**
   * Download ahead (since 0.4.0): opening a chapter or playing an episode of a library title queues the next this
   * many unread or unwatched ones; 0 is off, else 2, 3, 5 or 10.
   */
  downloadAhead: number;
  /** Delete a downloaded chapter once it was read in the reader and left; bookmarked ones are kept. */
  deleteAfterReading: boolean;
  /** Delete a downloaded episode once it was watched in the player and playback ended; bookmarked ones are kept. */
  deleteAfterWatching: boolean;
}

/** Ffmpeg or yt-dlp as the backend finds it now (Settings → Downloads). */
export interface DownloadTool {
  tool: "FFMPEG" | "YT_DLP";
  ok: boolean;
  path: string | null;
  origin: "SETTINGS" | "SYSTEM_PROPERTY" | "ENV" | "PATH" | null;
  version: string | null;
  message: string | null;
}

/* --- backups (`.madoyomi-backup`) --- */

/** Madoyomi's own backup, or a Mihon/Suwayomi/Aniyomi `.tachibk` (its manga part only). */
export type BackupFormat = "MADOYOMI" | "TACHIYOMI";

/** A file in the backups folder. */
export interface BackupFile {
  name: string;
  /** Its full path, for Show in Explorer. */
  path: string;
  /** Bytes. */
  size: number;
  /** Epoch milliseconds. */
  modifiedAt: number;
  /** Made by the schedule (`Madoyomi_auto_…`); only those are pruned. */
  automatic: boolean;
  format: BackupFormat;
}

/** Settings → Backup's schedule. */
export interface BackupSettings {
  /** 0 (off, the default), 24 (daily) or 168 (weekly). */
  intervalHours: number;
  /** How many scheduled backups are kept (1 to 50). */
  keep: number;
  /** Whether backups hold the local videos: their folders, titles and watch progress. */
  includeLocalVideos: boolean;
  /** Epoch milliseconds of the next scheduled backup, null while off. */
  nextScheduledAt: number | null;
  folder: string;
  lastError: string | null;
}

export interface BackupRepoReport {
  indexUrl: string;
  kind: ExtensionKind;
  name: string;
  signingKey: string;
  /** Already added here. */
  added: boolean;
  isPlainHttp: boolean;
}

export interface BackupCertificateReport {
  hash: string;
  trusted: boolean;
}

export interface BackupExtensionReport {
  pkgName: string;
  kind: ExtensionKind;
  name: string;
  versionName: string;
  repoUrl: string | null;
  signatureHash: string | null;
  installed: boolean;
  /** A repo here or in the backup lists it: it can be reinstalled. */
  inRepo: boolean;
  /** Its certificate is trusted here, or will be by the backup's repos or certificates. */
  trustedAfterRestore: boolean;
}

export interface BackupSourceReport {
  id: LongString;
  kind: ExtensionKind;
  name: string;
  entries: number;
  /** The backup's extension that provides it, if any. */
  extension: string | null;
  /** Part of the app the backup came from (its local files, its merged entries): no extension provides it. */
  builtIn: boolean;
}

/** A repo the extension search read: one added here, or one of the backup's that was picked. */
export interface BackupSearchedRepo {
  indexUrl: string;
  kind: ExtensionKind;
  name: string;
  /** The key the repo names now; null when it names none or couldn't be read. */
  signingKey: string | null;
  added: boolean;
  /** Why it couldn't be used: it didn't answer, or it names another signing key than the backup. */
  error: string | null;
  /** Extensions it lists without saying which sources they have: those can't be matched. */
  extensionsWithoutSources: number;
}

/** An extension that has sources the backup's entries need. */
export interface BackupExtensionMatch {
  pkgName: string;
  kind: ExtensionKind;
  name: string;
  versionName: string;
  /** The `indexUrl` of the repo it comes from, which has to be added to install it. */
  repoUrl: string;
  repoName: string;
  repoAdded: boolean;
  /** Its repo's signing key is trusted here, or will be once the repo is added. */
  trusted: boolean;
  sources: Pick<BackupSourceReport, "id" | "name" | "entries">[];
}

export interface BackupUnmatchedSource {
  id: LongString;
  kind: ExtensionKind;
  reason: "NOT_LISTED" | "NOT_IN_INSTALLED";
  /** The installed extension that should have it, for NOT_IN_INSTALLED. */
  extension: string | null;
}

/** The extensions found for a backup's sources (`findMadoyomiBackupExtensions`). */
export interface BackupExtensionSearch {
  repos: BackupSearchedRepo[];
  matches: BackupExtensionMatch[];
  unmatched: BackupUnmatchedSource[];
}

/** What a backup file holds, checked against this install (`validateMadoyomiBackup`). */
export interface BackupReport {
  name: string;
  format: BackupFormat;
  createdAt: number | null;
  appVersion: string | null;
  automatic: boolean;
  anime: number;
  seasons: number;
  episodes: number;
  watchedEpisodes: number;
  animeHistory: number;
  animeCategories: number;
  manga: number;
  chapters: number;
  readChapters: number;
  mangaHistory: number;
  mangaCategories: number;
  repos: BackupRepoReport[];
  certificates: BackupCertificateReport[];
  extensions: BackupExtensionReport[];
  missingSources: BackupSourceReport[];
  settingsFiles: string[];
  sourcePreferences: number;
  /** The programs and folders its settings name and this PC has otherwise, one line each. */
  pcSettings: string[];
}

export type RestoreMode = "MERGE" | "REPLACE";
export type RestoreState = "IDLE" | "RUNNING" | "SUCCESS" | "FAILURE";
export type RestoreStep =
  | "SETTINGS"
  | "REPOS"
  | "CERTIFICATES"
  | "EXTENSIONS"
  | "SOURCE_PREFERENCES"
  | "CATEGORIES"
  | "ANIME"
  | "MANGA";

/** The restore that runs, else the last one (`madoyomiRestoreStatus`, and its subscription). */
export interface RestoreStatus {
  state: RestoreState;
  name: string | null;
  mode: RestoreMode | null;
  step: RestoreStep | null;
  current: number;
  total: number;
  title: string | null;
  problems: string[];
  startedAt: number;
  finishedAt: number;
}

/** What to restore; only the repos, certificates, extensions and matches listed are added, trusted or installed. */
export interface RestoreRequest {
  name: string;
  mode: RestoreMode;
  library: boolean;
  settings: boolean;
  /** Also the programs and folders the backup names (`pcSettings` of the report). */
  pcSettings: boolean;
  repos: string[];
  certificates: string[];
  extensions: string[];
  /** Extensions found for a `.tachibk`'s sources, each installed from the repo it was found in. */
  matches: Pick<BackupExtensionMatch, "pkgName" | "kind" | "repoUrl">[];
}
