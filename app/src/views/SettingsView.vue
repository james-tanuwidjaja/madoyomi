<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { RouterLink, useRoute } from "vue-router";
import {
  SwitchRoot,
  SwitchThumb,
  ToggleGroupItem,
  ToggleGroupRoot,
  type AcceptableValue,
} from "reka-ui";
import { checkMpv, fetchDownloadTools } from "../api/operations";
import type {
  DownloadTool,
  MpvCheck,
  MpvOrigin,
  PlayerWindow,
  VideoQualityPreference,
} from "../api/types";
import {
  usePlayerLanguages,
  usePlayerSettings,
  usePlayerWindowSupport,
  useSetPlayerSettings,
} from "../composables/usePlayerSettings";
import {
  PAGE_CACHE_LIMITS_MB,
  formatBytes,
  formatLimit,
  useClearPageCache,
  usePageCache,
  useReaderSettings,
  useSetReaderSettings,
} from "../composables/useReaderSettings";
import { useSources } from "../composables/useSources";
import { useAppUpdateStore } from "../stores/appUpdate";
import {
  useLibraryCheck,
  useLibraryUpdateSettings,
  useSetLibraryUpdateSettings,
} from "../composables/useLibraryUpdates";
import { clockTime } from "../utils/updates";
import {
  DEFAULT_DOWNLOAD_SETTINGS,
  useDownloadSettings,
  useSetDownloadSettings,
} from "../composables/useDownloads";
import { revealFolder } from "../utils/folders";
import { useBackendStore } from "../stores/backend";
import { useBackgroundStore } from "../stores/background";
import { useMediaKindStore } from "../stores/mediaKind";
import { useNewFeaturesStore } from "../stores/newFeatures";
import type { ShortcutScope } from "../stores/shortcuts";
import { NEXT_EPISODE_COUNTDOWN_SECONDS, usePlayerPrefsStore } from "../stores/playerPrefs";
import { THEME_CHOICES, useThemeStore, type ThemeChoice } from "../stores/theme";
import { formatLang } from "../utils/format";
import { LOOK_LABELS, PLAYER_LOOKS } from "../utils/player";
import { canBrowse, sourceAccess } from "../utils/sources";
import ColorThemePicker from "../components/ColorThemePicker.vue";
import ReaderPrefsFields from "../components/reader/ReaderPrefsFields.vue";
import BackupRestoreDialog from "../components/BackupRestoreDialog.vue";
import {
  useBackupFiles,
  useBackupSettings,
  useCreateBackup,
  useDeleteBackup,
  useRestoreStatus,
  useSetBackupSettings,
  useUploadBackup,
} from "../composables/useBackups";
import { BACKUP_INTERVALS, BACKUP_KEEP, backupFileText, restoreStatusText } from "../utils/backups";
import ErrorNotice from "../components/ErrorNotice.vue";
import DownloadsFolderRow from "../components/DownloadsFolderRow.vue";
import LocalVideosSettings from "../components/LocalVideosSettings.vue";
import { useRefuseRisky, useSetExtensionSafety } from "../composables/useExtensions";
import SourceBrowserControl from "../components/SourceBrowserControl.vue";
import ExportLogs from "../components/ExportLogs.vue";
import NewBadge from "../components/NewBadge.vue";
import OldDesignRow from "../components/OldDesignRow.vue";
import PageLayout from "../components/PageLayout.vue";
import ShellFooter from "../components/ShellFooter.vue";
import ShortcutSettings from "../components/ShortcutSettings.vue";
import VersionButton from "../components/VersionButton.vue";

/*
 * Settings: the theme, the colour theme and language, where the backend keeps its data and logs, and the current
 * kind's sources that have settings of their own (each opens /settings/source/:id).
 *
 * General also has what closing the window does (the shell's setting; off by default, and asked at the first close)
 * and Start with Windows (off by default; an installed copy only).
 *
 * Player: where episodes play (in the Madoyomi window, or in a separate mpv window), then the backend's player
 * settings, each saved as it changes and used from the next play (the
 * watched threshold also by the episode playing): when an episode counts as watched, the preferred quality and server
 * (the order of the picker's videos and what is preselected), the subtitle and audio language, and which mpv to run.
 * Auto-play the next episode is in the same section but stays on this device.
 *
 * Reader: the chapter-page cache's cap (the backend's setting; a lower one trims the cache before
 * The backend answers), what the cache holds now, and Clear. The reader's global settings on this device
 * (ReaderPrefsFields, as in the reader's settings sheet), each manga's own mode and direction coming first.
 *
 * Updates: the library update check's schedule (off, the user's default, or every 6, 12 or 24 h)
 * with the next check, which entries it skips (completed, with unwatched/unread items, not started), and the Windows
 * toast (off by default, the user's decision). The backend keeps them, for both kinds.
 *
 * Downloads: how many download at once (all sources, and from one source), the automatic download
 * of the new chapters a library update finds (off by default, the user's decision; the Categories dialog's Downloads
 * flags say which categories), Download ahead (off, or the next 2/3/5/10 items queued while reading or watching a library
 * title) and Delete chapters after reading / episodes after watching (both off by default; since 0.4.0), and the
 * folder downloads are saved in (the data dir's, the user's decision), with
 * Show in Explorer. The backend keeps them, for both kinds. New episodes too, and the two programs anime
 * downloads use, ffmpeg (HLS) and yt-dlp (its fallback), each with its path (empty: looked for) and a check, as mpv's.
 *
 * Local videos: the folders of the user's own videos (LocalVideosSettings).
 *
 * Sources: whether an extension with unusual code is refused without asking, the hidden browser some sources need
 * (SourceBrowserControl; off until downloaded, the user's decision), and the current kind's sources that have settings.
 *
 * Backup: Back up now, the schedule (off by default, the user's decision; daily or weekly, keeping
 * the last N), the folder with Show in Explorer, the backup files (Restore…, Show, Delete with a second click), a file
 * the user picks (kept in the folder, then restored), and the restore's progress and problems. BackupRestoreDialog
 * shows what a file holds, merge (the default, the user's decision) or replace, and the trust prompt.
 */
const backend = useBackendStore();
const mediaKind = useMediaKindStore();
const theme = useThemeStore();
const playerPrefs = usePlayerPrefsStore();

const playerSettings = usePlayerSettings();
const languages = usePlayerLanguages();
const setPlayer = useSetPlayerSettings();
const player = computed(() => playerSettings.data.value ?? null);
const windowSupport = usePlayerWindowSupport();
const WINDOW_CHOICES: { value: PlayerWindow; label: string }[] = [
  { value: "APP", label: "In the Madoyomi window" },
  { value: "SEPARATE", label: "In a separate mpv window" },
];

/**
 * General → App updates: "Check for app updates" (on start; off by default, the user's decision),
 * Check now and the version, which opens the changelog. Apart from Updates below, which is the library's new-items check.
 */
const appUpdates = useAppUpdateStore();

const appManaged = computed(() => backend.mode === "tauri");
watch(
  appManaged,
  (managed) => {
    if (managed && !appUpdates.settings) void appUpdates.loadSettings();
  },
  { immediate: true },
);
/** General -> Keep running in the background (what closing the window does) and Start with Windows. */
const background = useBackgroundStore();
watch(appManaged, (managed) => managed && void background.loadSettings(), { immediate: true });
const backgroundErrors = ref<{ keep?: string; start?: string }>({});
async function setBackground(which: "keep" | "start", on: boolean) {
  backgroundErrors.value = {};
  try {
    await (which === "keep" ? background.setKeepRunning(on) : background.setStartWithWindows(on));
  } catch (e) {
    backgroundErrors.value = { [which]: e instanceof Error ? e.message : String(e) };
  }
}
const appCheckSaving = ref(false);
const appCheckError = ref<string | null>(null);
async function setAppCheck(on: boolean) {
  appCheckSaving.value = true;
  appCheckError.value = null;
  try {
    await appUpdates.setCheckOnStart(on);
  } catch (e) {
    appCheckError.value = e instanceof Error ? e.message : String(e);
  } finally {
    appCheckSaving.value = false;
  }
}
const appCheckSummary = computed(() => {
  const s = appUpdates.settings;
  if (!s) return "";
  if (s.install === "msi")
    return "Installed with the MSI installer: a new version is announced, then downloaded from its release page.";
  if (s.install === "none")
    return "This build isn't installed, so it doesn't check by itself (Check now still works).";
  return "When Madoyomi starts, it looks for a new version and asks before installing it.";
});
const appCheckResult = computed(() => {
  const r = appUpdates.lastCheck;
  if (!r) return "";
  if (r.result === "upToDate") return `Madoyomi ${r.currentVersion} is the newest version.`;
  if (r.result === "available") return `Madoyomi ${r.update.version} is out.`;
  return "";
});

const updateSettings = useLibraryUpdateSettings();
const setUpdates = useSetLibraryUpdateSettings();
const libraryCheck = useLibraryCheck();
const updates = computed(() => updateSettings.data.value ?? null);
const INTERVALS = [0, 6, 12, 24] as const;
/** When a schedule checks: fixed times on this PC's clock. */
const CHECK_TIMES = {
  0: "",
  6: ", at midnight, 6 AM, noon and 6 PM",
  12: ", at midnight and noon",
  24: ", at midnight",
} as const;
const nextCheck = computed(() => {
  const next = libraryCheck.data.value?.nextScheduledAt;
  return updates.value?.intervalHours && next ? `Next check at ${clockTime(Number(next))}.` : "";
});
function saveInterval(e: Event) {
  const v = Number(selectValue(e)) as (typeof INTERVALS)[number];
  if (INTERVALS.includes(v)) setUpdates.mutate({ intervalHours: v });
}

const downloadSettings = useDownloadSettings();
const setDownloads = useSetDownloadSettings();
const downloads = computed(() =>
  downloadSettings.data.value
    ? { ...DEFAULT_DOWNLOAD_SETTINGS, ...downloadSettings.data.value }
    : null,
);

/** The page's sections, one shown at a time: the URL's hash (`/settings#settings-downloads`) says which. */
const SECTIONS = [
  { id: "general", label: "General" },
  { id: "updates", label: "Updates" },
  { id: "downloads", label: "Downloads" },
  { id: "local-videos", label: "Local videos" },
  { id: "backup", label: "Backup" },
  { id: "player", label: "Player" },
  { id: "reader", label: "Reader" },
  { id: "shortcuts", label: "Shortcuts" },
  { id: "backend", label: "Backend" },
  { id: "sources", label: "Sources" },
] as const;
const route = useRoute();
const section = computed(() => {
  const id = route.hash.replace("#settings-", "");
  return SECTIONS.some((s) => s.id === id) ? id : "general";
});

/** Whether a section has a new feature the user hasn't seen there yet: a dot on its button. */
const newFeatures = useNewFeaturesStore();
const hasNew = (id: string) => newFeatures.unshown.some((f) => f.to === `/settings#settings-${id}`);

const PARALLEL = Array.from({ length: 10 }, (_, i) => i + 1);
const PER_SOURCE = [1, 2, 3] as const;
/** Download ahead's choices: 0 is off. */
const AHEAD = [0, 2, 3, 5, 10] as const;
function saveAhead(e: Event) {
  const v = Number((e.target as HTMLSelectElement).value);
  if ((AHEAD as readonly number[]).includes(v)) setDownloads.mutate({ downloadAhead: v });
}
function saveParallel(e: Event) {
  const v = Number(selectValue(e));
  if (PARALLEL.includes(v)) setDownloads.mutate({ maxParallel: v });
}
function savePerSource(e: Event) {
  const v = Number(selectValue(e));
  if ((PER_SOURCE as readonly number[]).includes(v)) setDownloads.mutate({ perSource: v });
}

type ToolKey = "ffmpegPath" | "ytDlpPath";
const TOOLS: {
  key: ToolKey;
  tool: DownloadTool["tool"];
  label: string;
  env: string;
  hint: string;
}[] = [
  {
    key: "ffmpegPath",
    tool: "FFMPEG",
    label: "ffmpeg",
    env: "MADOYOMI_FFMPEG",
    hint: "Downloads HLS and DASH episodes.",
  },
  {
    key: "ytDlpPath",
    tool: "YT_DLP",
    label: "yt-dlp",
    env: "MADOYOMI_YTDLP",
    hint: "Tried when ffmpeg fails.",
  },
];
const toolText = ref<Record<ToolKey, string>>({ ffmpegPath: "", ytDlpPath: "" });
watch(
  () => [downloads.value?.ffmpegPath, downloads.value?.ytDlpPath] as const,
  ([f, y]) => (toolText.value = { ffmpegPath: f ?? "", ytDlpPath: y ?? "" }),
  { immediate: true },
);
const toolStatus = ref<Partial<Record<DownloadTool["tool"], DownloadTool>>>({});
const toolsChecking = ref(false);
const toolsCheckError = ref<unknown>(null);

/** Asks the backend for both tools; `paths` tries typed paths in place of the saved ones. */
async function runToolsCheck(paths: { ffmpegPath?: string; ytDlpPath?: string } = {}) {
  toolsChecking.value = true;
  toolsCheckError.value = null;
  try {
    const list = await fetchDownloadTools(paths);
    toolStatus.value = Object.fromEntries(list.map((t) => [t.tool, t]));
  } catch (e) {
    toolsCheckError.value = e;
  } finally {
    toolsChecking.value = false;
  }
}

/** Where a tool's path came from, as Settings says it. */
function toolOrigin(env: string, origin: NonNullable<DownloadTool["origin"]>) {
  return origin === "ENV"
    ? env
    : { SETTINGS: "this setting", SYSTEM_PROPERTY: "a system property", PATH: "PATH" }[origin];
}

const cleanPath = (v: string) => v.trim().replace(/^"(.*)"$/, "$1");

async function saveToolPath(key: ToolKey) {
  const v = cleanPath(toolText.value[key]);
  toolText.value = { ...toolText.value, [key]: v };
  if (!downloads.value || v === downloads.value[key]) return;
  try {
    await setDownloads.mutateAsync(key === "ffmpegPath" ? { ffmpegPath: v } : { ytDlpPath: v });
  } catch {
    return; // shown below, from setDownloads.error
  }
  await runToolsCheck();
}

function checkTypedTools() {
  void runToolsCheck({
    ffmpegPath: cleanPath(toolText.value.ffmpegPath),
    ytDlpPath: cleanPath(toolText.value.ytDlpPath),
  });
}

watch(
  () => backend.ready,
  (ready) => {
    if (ready && !toolStatus.value.FFMPEG && !toolsChecking.value) void runToolsCheck();
  },
  { immediate: true },
);

/** 50 % to 95 % in steps of 5 (the backend's range). */
const THRESHOLDS = Array.from({ length: 10 }, (_, i) => 50 + i * 5);
const thresholdPercent = computed(() =>
  player.value ? Math.round(player.value.watchedThreshold * 100) : 85,
);

const QUALITY_LABELS: Record<VideoQualityPreference, string> = {
  SOURCE: "The source's choice",
  HIGHEST: "Highest",
  P2160: "2160p",
  P1080: "1080p",
  P720: "720p",
  P480: "480p",
  P360: "360p",
};

function selectValue(e: Event): string {
  return (e.target as HTMLSelectElement).value;
}

// Backup
const backupFiles = useBackupFiles();
const backupSettings = useBackupSettings();
const setBackup = useSetBackupSettings();
const createBackupNow = useCreateBackup();
const deleteBackupFile = useDeleteBackup();
const uploadBackupFile = useUploadBackup();
const restoreStatus = useRestoreStatus();
const backup = computed(() => backupSettings.data.value);
const restoreName = ref<string | null>(null);
const restoreOpen = ref(false);
const armedDelete = ref<string | null>(null);
const fileInput = ref<HTMLInputElement | null>(null);
const restoreShown = computed(() => {
  const s = restoreStatus.data.value;
  return s && s.state !== "IDLE" ? s : null;
});
const backupError = computed(
  () =>
    createBackupNow.error.value ??
    uploadBackupFile.error.value ??
    deleteBackupFile.error.value ??
    setBackup.error.value,
);

function openRestore(name: string) {
  restoreName.value = name;
  restoreOpen.value = true;
}

async function pickBackupFile(e: Event) {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  try {
    openRestore(await uploadBackupFile.mutateAsync(file));
  } catch {
    // shown below, from backupError
  }
}

function removeBackup(name: string) {
  if (armedDelete.value !== name) {
    armedDelete.value = name;
    return;
  }
  armedDelete.value = null;
  deleteBackupFile.mutate(name);
}

function saveBackupInterval(e: Event) {
  setBackup.mutate({ intervalHours: Number(selectValue(e)) });
}

function saveBackupKeep(e: Event) {
  setBackup.mutate({ keep: Number(selectValue(e)) });
}

function saveThreshold(e: Event) {
  setPlayer.mutate({ watchedThreshold: Number(selectValue(e)) / 100 });
}

// The text fields are saved when they lose focus or on Enter, and follow the backend's value otherwise.
const serverText = ref("");
const mpvText = ref("");
watch(
  () => player.value?.preferredServer,
  (v) => (serverText.value = v ?? ""),
  { immediate: true },
);
watch(
  () => player.value?.mpvPath,
  (v) => (mpvText.value = v ?? ""),
  { immediate: true },
);

function saveServer() {
  const v = serverText.value.trim();
  if (player.value && v !== player.value.preferredServer) setPlayer.mutate({ preferredServer: v });
}

const ORIGIN_LABELS: Record<MpvOrigin, string> = {
  SETTINGS: "this setting",
  SYSTEM_PROPERTY: "a system property",
  ENV: "MADOYOMI_MPV",
  PATH: "PATH",
};
const mpvStatus = ref<MpvCheck | null>(null);
const mpvChecking = ref(false);
const mpvCheckError = ref<unknown>(null);

/** Runs `mpv --version` on `path`, or on the mpv the backend would start now. */
async function runMpvCheck(path: string | null) {
  mpvChecking.value = true;
  mpvCheckError.value = null;
  try {
    mpvStatus.value = await checkMpv(path);
  } catch (e) {
    mpvStatus.value = null;
    mpvCheckError.value = e;
  } finally {
    mpvChecking.value = false;
  }
}

async function saveMpvPath() {
  const v = mpvText.value.trim().replace(/^"(.*)"$/, "$1");
  mpvText.value = v;
  if (!player.value || v === player.value.mpvPath) return;
  try {
    await setPlayer.mutateAsync({ mpvPath: v });
  } catch {
    return; // shown below, from setPlayer.error
  }
  await runMpvCheck(null);
}

function checkTyped() {
  const v = mpvText.value.trim().replace(/^"(.*)"$/, "$1");
  void runMpvCheck(v || null);
}

watch(
  () => backend.ready,
  (ready) => {
    if (ready && !mpvStatus.value && !mpvChecking.value) void runMpvCheck(null);
  },
  { immediate: true },
);

const readerSettings = useReaderSettings();
const setReader = useSetReaderSettings();
const pageCache = usePageCache();
const clearCache = useClearPageCache();
const reader = computed(() => readerSettings.data.value ?? null);
/** The offered caps, with the current one if a hand-edited file has another. */
const cacheLimits = computed(() => {
  const current = reader.value?.pageCacheLimitMb;
  const limits: number[] = [...PAGE_CACHE_LIMITS_MB];
  if (current !== undefined && !limits.includes(current)) limits.push(current);
  return limits.sort((a, b) => a - b);
});
const cacheUsage = computed(() => {
  const c = pageCache.data.value;
  if (!c) return null;
  const pages = `${c.files.toLocaleString()} ${c.files === 1 ? "page" : "pages"}`;
  return `${formatBytes(c.bytes)} in ${pages}`;
});

function saveCacheLimit(e: Event) {
  setReader.mutate({ pageCacheLimitMb: Number(selectValue(e)) });
}

const THEME_LABELS: Record<ThemeChoice, string> = {
  system: "System",
  dark: "Dark",
  light: "Light",
};

function onTheme(v: AcceptableValue | AcceptableValue[] | undefined) {
  // a click on the chosen option unsets a single toggle group: keep the choice
  if (typeof v === "string") theme.set(v as ThemeChoice);
}

const STATE_LABELS: Record<string, string> = {
  starting: "Starting",
  healthy: "Running",
  restarting: "Restarting",
  failed: "Stopped after failing to start",
  stopped: "Stopped",
};
const status = computed(() => backend.status);
const managed = computed(() => backend.mode === "tauri");

const kind = computed(() => mediaKind.kind);
const refuseRisky = useRefuseRisky();
const setExtensionSafety = useSetExtensionSafety();
const sources = useSources(kind);

/** The current kind's shortcuts first: the reader's own link leads here. */
const shortcutScopes = computed<ShortcutScope[]>(() =>
  kind.value === "manga" ? ["reader", "player"] : ["player", "reader"],
);
const SHORTCUT_NOTES: Record<ShortcutScope, string> = {
  player:
    "The shortcuts work while an episode plays in the Madoyomi window; a separate mpv window keeps mpv's own keys. Esc and the media keys always do the same. Kept on this device.",
  reader:
    "The shortcuts work in the manga reader, in every reading mode. Esc always goes a step back: it closes a menu, ends the zoom, leaves fullscreen, then the reader. Kept on this device.",
};
const collator = new Intl.Collator(undefined, { sensitivity: "base", numeric: true });
const configurable = computed(() =>
  (sources.data.value ?? [])
    .filter((s) => s.isConfigurable === true && canBrowse(sourceAccess(s)))
    .sort((a, b) => collator.compare(a.name, b.name) || collator.compare(a.lang, b.lang)),
);
/** Sources the backend can't use right now: whether they have settings isn't known. */
const unknown = computed(
  () => (sources.data.value ?? []).filter((s) => !canBrowse(sourceAccess(s))).length,
);
</script>

<template>
  <PageLayout title="Settings" narrow>
    <nav class="pill-tabs" aria-label="Settings sections" data-testid="settings-sections">
      <RouterLink
        v-for="s in SECTIONS"
        :key="s.id"
        :to="{ hash: `#settings-${s.id}` }"
        replace
        class="pill-tab"
        :aria-current="section === s.id ? 'true' : undefined"
        :data-section="s.id"
        >{{ s.label
        }}<span v-if="hasNew(s.id)" class="new-dot" data-testid="section-new"
          ><span class="sr-only">has something new</span></span
        ></RouterLink
      >
    </nav>

    <section v-show="section === 'general'" class="group" aria-labelledby="settings-general">
      <h2 id="settings-general" class="sr-only">General</h2>
      <div class="card">
        <div class="row">
          <div class="text">
            <span id="settings-theme">Theme</span>
            <span class="summary">System follows Windows' light or dark mode.</span>
          </div>
          <ToggleGroupRoot
            type="single"
            class="segmented"
            aria-labelledby="settings-theme"
            :model-value="theme.choice"
            data-testid="theme-switch"
            @update:model-value="onTheme"
          >
            <ToggleGroupItem
              v-for="c in THEME_CHOICES"
              :key="c"
              :value="c"
              class="segment"
              :data-theme-choice="c"
            >
              {{ THEME_LABELS[c] }}
            </ToggleGroupItem>
          </ToggleGroupRoot>
        </div>
        <div class="row color-themes">
          <div class="text">
            <span id="settings-color-theme">Colour theme</span>
            <span class="summary">
              Each has a dark and a light version. Midnight's dark version is pure black, for OLED
              screens. You can also make your own.
            </span>
          </div>
          <ColorThemePicker labelledby="settings-color-theme" />
        </div>
        <div class="row">
          <div class="text">
            <span>Language</span>
            <span class="summary">English is the only language so far.</span>
          </div>
          <span class="value" data-testid="language">English</span>
        </div>
        <template v-if="appManaged">
          <div class="row">
            <div class="text">
              <span
                ><span id="settings-keep-running">Keep running in the background</span
                ><NewBadge feature="keep-running"
              /></span>
              <span class="summary">
                Closing the window puts Madoyomi in the system tray, by the clock, so downloads and
                checks for new episodes and chapters go on. Click its icon there to open it again;
                right-click it to quit.
              </span>
              <span v-if="backgroundErrors.keep" class="summary app-check-error" role="alert">
                {{ backgroundErrors.keep }}
              </span>
            </div>
            <SwitchRoot
              :model-value="background.settings?.keepRunning ?? false"
              :disabled="!background.settings"
              class="switch"
              aria-labelledby="settings-keep-running"
              data-testid="keep-running-switch"
              @update:model-value="(v: boolean) => setBackground('keep', v)"
            >
              <SwitchThumb class="switch-thumb" />
            </SwitchRoot>
          </div>
          <div class="row">
            <div class="text">
              <span
                ><span id="settings-start-with-windows">Start with Windows</span
                ><NewBadge feature="start-with-windows"
              /></span>
              <span v-if="background.settings?.startWithWindows === null" class="summary">
                This build isn't installed, so it can't start with Windows.
              </span>
              <span v-else class="summary">
                Opens Madoyomi in the system tray when you sign in, without its window. Click its
                icon there to open it.
              </span>
              <span v-if="backgroundErrors.start" class="summary app-check-error" role="alert">
                {{ backgroundErrors.start }}
              </span>
            </div>
            <SwitchRoot
              :model-value="background.settings?.startWithWindows ?? false"
              :disabled="typeof background.settings?.startWithWindows !== 'boolean'"
              class="switch"
              aria-labelledby="settings-start-with-windows"
              data-testid="start-with-windows-switch"
              @update:model-value="(v: boolean) => setBackground('start', v)"
            >
              <SwitchThumb class="switch-thumb" />
            </SwitchRoot>
          </div>
          <div class="row">
            <div class="text">
              <span id="settings-app-updates">Check for app updates</span>
              <span class="summary">{{ appCheckSummary }}</span>
            </div>
            <SwitchRoot
              :model-value="appUpdates.settings?.checkOnStart ?? false"
              :disabled="!appUpdates.settings || appCheckSaving"
              class="switch"
              aria-labelledby="settings-app-updates"
              data-testid="app-update-switch"
              @update:model-value="(v: boolean) => setAppCheck(v)"
            >
              <SwitchThumb class="switch-thumb" />
            </SwitchRoot>
          </div>
          <div class="row" data-testid="app-version-row">
            <div class="text">
              <span>Version</span>
              <span v-if="appUpdates.checkError" class="summary app-check-error" role="alert">
                {{ appUpdates.checkError }}
              </span>
              <span v-else-if="appCheckError" class="summary app-check-error" role="alert">
                {{ appCheckError }}
              </span>
              <span v-else-if="appCheckResult" class="summary" data-testid="app-check-result">
                {{ appCheckResult }}
              </span>
            </div>
            <div class="path-actions">
              <VersionButton
                v-if="appUpdates.settings"
                class="value"
                :version="appUpdates.settings.currentVersion"
                data-testid="app-version"
                >{{ appUpdates.settings.currentVersion }}</VersionButton
              >
              <button
                type="button"
                class="btn"
                data-action="check-app-update"
                :disabled="appUpdates.checking"
                @click="appUpdates.checkNow()"
              >
                {{ appUpdates.checking ? "Checking…" : "Check now" }}
              </button>
            </div>
          </div>
          <OldDesignRow />
        </template>
      </div>
    </section>

    <section v-show="section === 'updates'" class="group" aria-labelledby="settings-updates">
      <h2 id="settings-updates" class="sr-only">Updates</h2>
      <div class="card" data-testid="update-settings">
        <template v-if="updates">
          <div class="row">
            <label class="text" for="settings-interval">
              <span>Check for new episodes and chapters</span>
              <span class="summary">
                Checks the library's sources while the app runs, both anime and manga{{
                  CHECK_TIMES[updates.intervalHours]
                }}. A time that passed while it was closed is caught up once, shortly after it
                opens. Update library in the Library or Updates checks at once. {{ nextCheck }}
              </span>
            </label>
            <select
              id="settings-interval"
              class="field"
              data-testid="interval-select"
              :value="updates.intervalHours"
              @change="saveInterval"
            >
              <option v-for="h in INTERVALS" :key="h" :value="h">
                {{ h === 0 ? "Off" : `Every ${h} hours` }}
              </option>
            </select>
          </div>
          <div class="row">
            <div class="text">
              <span id="settings-check-on-open">Check when Madoyomi opens</span>
              <span class="summary">
                About a minute after it opens, with the schedule on or off, unless a check finished
                in the last hour. Starts with the next time you open it.
              </span>
            </div>
            <SwitchRoot
              :model-value="updates.checkOnOpen"
              class="switch"
              aria-labelledby="settings-check-on-open"
              data-testid="check-on-open-switch"
              @update:model-value="(v: boolean) => setUpdates.mutate({ checkOnOpen: v })"
            >
              <SwitchThumb class="switch-thumb" />
            </SwitchRoot>
          </div>
          <div class="row">
            <div class="text">
              <span id="settings-skip-completed">Skip completed entries</span>
              <span class="summary">Entries whose source says they are finished.</span>
            </div>
            <SwitchRoot
              :model-value="updates.skipCompleted"
              class="switch"
              aria-labelledby="settings-skip-completed"
              data-testid="skip-completed-switch"
              @update:model-value="(v: boolean) => setUpdates.mutate({ skipCompleted: v })"
            >
              <SwitchThumb class="switch-thumb" />
            </SwitchRoot>
          </div>
          <div class="row">
            <div class="text">
              <span id="settings-skip-unseen">Skip entries with unwatched or unread items</span>
              <span class="summary">Catch up first, then they are checked again.</span>
            </div>
            <SwitchRoot
              :model-value="updates.skipUnseen"
              class="switch"
              aria-labelledby="settings-skip-unseen"
              data-testid="skip-unseen-switch"
              @update:model-value="(v: boolean) => setUpdates.mutate({ skipUnseen: v })"
            >
              <SwitchThumb class="switch-thumb" />
            </SwitchRoot>
          </div>
          <div class="row">
            <div class="text">
              <span id="settings-skip-not-started">Skip entries not started</span>
              <span class="summary">Nothing watched or read in them yet.</span>
            </div>
            <SwitchRoot
              :model-value="updates.skipNotStarted"
              class="switch"
              aria-labelledby="settings-skip-not-started"
              data-testid="skip-not-started-switch"
              @update:model-value="(v: boolean) => setUpdates.mutate({ skipNotStarted: v })"
            >
              <SwitchThumb class="switch-thumb" />
            </SwitchRoot>
          </div>
          <div class="row">
            <div class="text">
              <span id="settings-notify">Windows notification</span>
              <span class="summary">
                When a check finds new episodes or chapters while the app is in the background.
              </span>
            </div>
            <SwitchRoot
              :model-value="updates.notify"
              class="switch"
              aria-labelledby="settings-notify"
              data-testid="notify-switch"
              @update:model-value="(v: boolean) => setUpdates.mutate({ notify: v })"
            >
              <SwitchThumb class="switch-thumb" />
            </SwitchRoot>
          </div>
        </template>
        <ErrorNotice
          v-else-if="updateSettings.isError.value"
          class="row"
          title="Couldn't load the update settings"
          :error="updateSettings.error.value"
          @retry="updateSettings.refetch()"
        />
        <p v-else class="row muted">Loading…</p>
      </div>
      <ErrorNotice
        v-if="setUpdates.error.value"
        title="Couldn't save the change"
        :error="setUpdates.error.value"
      />
    </section>

    <section v-show="section === 'downloads'" class="group" aria-labelledby="settings-downloads">
      <h2 id="settings-downloads" class="sr-only">Downloads</h2>
      <div class="card" data-testid="download-settings">
        <template v-if="downloads">
          <div class="row">
            <label class="text" for="settings-parallel">
              <span>Downloads at once</span>
              <span class="summary">All sources together, anime and manga.</span>
            </label>
            <select
              id="settings-parallel"
              class="field"
              data-testid="parallel-select"
              :value="downloads.maxParallel"
              @change="saveParallel"
            >
              <option v-for="n in PARALLEL" :key="n" :value="n">{{ n }}</option>
            </select>
          </div>
          <div class="row">
            <label class="text" for="settings-per-source">
              <span>Downloads at once from one source</span>
              <span class="summary">
                More is faster but some sites limit how much one visitor fetches.
              </span>
            </label>
            <select
              id="settings-per-source"
              class="field"
              data-testid="per-source-select"
              :value="downloads.perSource"
              @change="savePerSource"
            >
              <option v-for="n in PER_SOURCE" :key="n" :value="n">{{ n }}</option>
            </select>
          </div>
          <div class="row">
            <div class="text">
              <span id="settings-auto-download">Download new episodes and chapters</span>
              <span class="summary">
                When a library update finds new episodes or chapters in a category with Downloads on
                (the Library's Categories dialog), they are queued.
              </span>
            </div>
            <SwitchRoot
              :model-value="downloads.autoDownload"
              class="switch"
              aria-labelledby="settings-auto-download"
              data-testid="auto-download-switch"
              @update:model-value="(v: boolean) => setDownloads.mutate({ autoDownload: v })"
            >
              <SwitchThumb class="switch-thumb" />
            </SwitchRoot>
          </div>
          <div class="row">
            <label class="text" for="settings-download-ahead">
              <span>Download ahead</span>
              <span class="summary">
                Opening a chapter or playing an episode of a title in your library queues the next
                unread chapters or unwatched episodes after it.
              </span>
            </label>
            <select
              id="settings-download-ahead"
              class="field"
              data-testid="download-ahead-select"
              :value="downloads.downloadAhead"
              @change="saveAhead"
            >
              <option v-for="n in AHEAD" :key="n" :value="n">
                {{ n === 0 ? "Off" : `Next ${n}` }}
              </option>
            </select>
          </div>
          <div class="row">
            <div class="text">
              <span id="settings-delete-after-reading">Delete chapters after reading</span>
              <span class="summary">
                A downloaded chapter is deleted once you've read it to the end in the reader and
                moved on. Bookmarked chapters are kept.
              </span>
            </div>
            <SwitchRoot
              :model-value="downloads.deleteAfterReading"
              class="switch"
              aria-labelledby="settings-delete-after-reading"
              data-testid="delete-after-reading-switch"
              @update:model-value="(v: boolean) => setDownloads.mutate({ deleteAfterReading: v })"
            >
              <SwitchThumb class="switch-thumb" />
            </SwitchRoot>
          </div>
          <div class="row">
            <div class="text">
              <span id="settings-delete-after-watching">Delete episodes after watching</span>
              <span class="summary">
                A downloaded episode is deleted once it's marked watched in the player and playback
                ends. Bookmarked episodes are kept.
              </span>
            </div>
            <SwitchRoot
              :model-value="downloads.deleteAfterWatching"
              class="switch"
              aria-labelledby="settings-delete-after-watching"
              data-testid="delete-after-watching-switch"
              @update:model-value="(v: boolean) => setDownloads.mutate({ deleteAfterWatching: v })"
            >
              <SwitchThumb class="switch-thumb" />
            </SwitchRoot>
          </div>
          <DownloadsFolderRow :fallback-path="downloads.path" />
          <div v-for="t in TOOLS" :key="t.key" class="row mpv-row" :data-testid="`tool-${t.tool}`">
            <label class="text" :for="`settings-${t.key}`">
              <span>{{ t.label }}</span>
              <span class="summary">
                {{ t.hint }} Empty: {{ t.env }} if set, else {{ t.label }}.exe on PATH.
              </span>
            </label>
            <div class="mpv-field">
              <div class="path-actions">
                <input
                  :id="`settings-${t.key}`"
                  v-model="toolText[t.key]"
                  class="field text-field path-field"
                  type="text"
                  spellcheck="false"
                  :placeholder="`C:\\Tools\\${t.label}.exe`"
                  :data-testid="`tool-input-${t.tool}`"
                  @blur="saveToolPath(t.key)"
                  @keydown.enter="saveToolPath(t.key)"
                />
                <button
                  type="button"
                  class="btn"
                  :data-action="`check-${t.tool}`"
                  :disabled="toolsChecking"
                  @mousedown.prevent
                  @click="checkTypedTools"
                >
                  {{ toolsChecking ? "Checking…" : "Check" }}
                </button>
              </div>
              <p
                v-if="toolStatus[t.tool]?.ok"
                class="summary"
                :data-testid="`tool-status-${t.tool}`"
              >
                {{ toolStatus[t.tool]!.version }} · {{ toolStatus[t.tool]!.path }}
                <template v-if="toolStatus[t.tool]!.origin">
                  (from {{ toolOrigin(t.env, toolStatus[t.tool]!.origin!) }})</template
                >
              </p>
              <p
                v-else-if="toolStatus[t.tool]"
                class="summary danger"
                :data-testid="`tool-status-${t.tool}`"
              >
                {{ toolStatus[t.tool]!.message }}
              </p>
            </div>
          </div>
          <ErrorNotice
            v-if="toolsCheckError"
            class="row"
            title="Couldn't check the download tools"
            :error="toolsCheckError"
          />
        </template>
        <ErrorNotice
          v-else-if="downloadSettings.isError.value"
          class="row"
          title="Couldn't load the download settings"
          :error="downloadSettings.error.value"
          @retry="downloadSettings.refetch()"
        />
        <p v-else class="row muted">Loading…</p>
      </div>
      <ErrorNotice
        v-if="setDownloads.error.value"
        title="Couldn't save the change"
        :error="setDownloads.error.value"
      />
    </section>

    <section
      v-show="section === 'local-videos'"
      class="group"
      aria-labelledby="settings-local-videos"
    >
      <h2 id="settings-local-videos" class="sr-only">Local videos</h2>
      <LocalVideosSettings />
    </section>

    <section v-show="section === 'backup'" class="group" aria-labelledby="settings-backup">
      <h2 id="settings-backup" class="sr-only">Backup</h2>
      <div class="card" data-testid="backup-settings">
        <div class="row">
          <div class="text">
            <span>Back up now</span>
            <span class="summary">
              Both kinds' library, categories, progress and history, the repos, the certificates you
              trusted, the extensions (not their files), the source settings and these settings. Not
              the downloads or your own video files.
            </span>
          </div>
          <button
            type="button"
            class="btn btn-accent"
            data-action="backup-now"
            :disabled="createBackupNow.isPending.value"
            @click="createBackupNow.mutate()"
          >
            {{ createBackupNow.isPending.value ? "Backing up…" : "Back up now" }}
          </button>
        </div>
        <p v-if="createBackupNow.data.value" class="row summary" data-testid="backup-created">
          Saved {{ createBackupNow.data.value.name }} ({{
            formatBytes(createBackupNow.data.value.size)
          }}).
        </p>
        <template v-if="backup">
          <div class="row">
            <label class="text" for="settings-backup-interval">
              <span>Automatic backups</span>
              <span class="summary">
                <template v-if="backup.intervalHours > 0 && backup.nextScheduledAt">
                  Next at {{ clockTime(backup.nextScheduledAt) }}.
                </template>
                <template v-else>Only when you back up.</template>
              </span>
            </label>
            <select
              id="settings-backup-interval"
              class="field"
              data-testid="backup-interval-select"
              :value="backup.intervalHours"
              @change="saveBackupInterval"
            >
              <option v-for="c in BACKUP_INTERVALS" :key="c.value" :value="c.value">
                {{ c.label }}
              </option>
            </select>
          </div>
          <div v-if="backup.intervalHours > 0" class="row">
            <label class="text" for="settings-backup-keep">
              <span>Keep the last</span>
              <span class="summary">Older automatic backups are deleted; yours are kept.</span>
            </label>
            <select
              id="settings-backup-keep"
              class="field"
              data-testid="backup-keep-select"
              :value="backup.keep"
              @change="saveBackupKeep"
            >
              <option v-for="n in BACKUP_KEEP" :key="n" :value="n">{{ n }}</option>
            </select>
          </div>
          <div class="row">
            <div class="text">
              <span id="settings-backup-local-videos">Include local videos</span>
              <span class="summary">
                Their folders, titles and watch progress, never the video files. Without this, the
                titles come back from your folders after a restore, but unwatched.
              </span>
            </div>
            <SwitchRoot
              :model-value="backup.includeLocalVideos"
              class="switch"
              aria-labelledby="settings-backup-local-videos"
              data-testid="backup-local-videos"
              @update:model-value="(on: boolean) => setBackup.mutate({ includeLocalVideos: on })"
            >
              <SwitchThumb class="switch-thumb" />
            </SwitchRoot>
          </div>
          <p v-if="backup.lastError" class="row summary danger" data-testid="backup-last-error">
            The last automatic backup failed: {{ backup.lastError }}
          </p>
          <div class="row">
            <div class="text">
              <span>Backup folder</span>
              <span class="summary">.madoyomi-backup files: gzipped, readable by Madoyomi.</span>
            </div>
            <div class="path-actions">
              <code class="path" data-testid="backup-path">{{ backup.folder }}</code>
              <button
                v-if="backend.mode === 'tauri'"
                type="button"
                class="btn"
                data-action="open-backups"
                @click="revealFolder(backup.folder)"
              >
                Show in Explorer
              </button>
            </div>
          </div>
        </template>
        <ErrorNotice
          v-else-if="backupSettings.isError.value"
          class="row"
          title="Couldn't load the backup settings"
          :error="backupSettings.error.value"
          @retry="backupSettings.refetch()"
        />
        <div class="row">
          <div class="text">
            <span>Restore</span>
            <span class="summary">
              From a backup below, or from a file: a .madoyomi-backup, or a Mihon or Aniyomi
              .tachibk (its manga, and an Aniyomi backup's anime).
            </span>
          </div>
          <input
            ref="fileInput"
            type="file"
            class="hidden-input"
            accept=".madoyomi-backup,.tachibk,.gz"
            data-testid="backup-file-input"
            @change="pickBackupFile"
          />
          <button
            type="button"
            class="btn"
            data-action="restore-file"
            :disabled="uploadBackupFile.isPending.value || restoreShown?.state === 'RUNNING'"
            @click="fileInput?.click()"
          >
            {{ uploadBackupFile.isPending.value ? "Reading…" : "Restore from a file…" }}
          </button>
        </div>
        <div v-if="restoreShown" class="row restore-status" data-testid="restore-status">
          <div class="text">
            <span>{{ restoreStatusText(restoreShown) }}</span>
            <span class="summary">{{ restoreShown.name }}</span>
            <progress
              v-if="restoreShown.state === 'RUNNING' && restoreShown.total > 0"
              :max="restoreShown.total"
              :value="restoreShown.current"
            />
            <ul v-if="restoreShown.problems.length" class="problems" data-testid="restore-problems">
              <li v-for="(p, i) in restoreShown.problems" :key="i">{{ p }}</li>
            </ul>
          </div>
        </div>
        <ul v-if="backupFiles.data.value?.length" class="backup-list" data-testid="backup-list">
          <li v-for="f in backupFiles.data.value" :key="f.name" class="row" :data-backup="f.name">
            <div class="text">
              <span class="backup-name">{{ f.name }}</span>
              <span class="summary">{{ backupFileText(f) }}</span>
            </div>
            <div class="path-actions">
              <button
                type="button"
                class="btn"
                data-action="restore-backup"
                :disabled="restoreShown?.state === 'RUNNING'"
                @click="openRestore(f.name)"
              >
                Restore…
              </button>
              <button
                v-if="backend.mode === 'tauri'"
                type="button"
                class="btn"
                data-action="show-backup"
                @click="revealFolder(f.path)"
              >
                Show
              </button>
              <button
                type="button"
                class="btn"
                :class="{ danger: armedDelete === f.name }"
                data-action="delete-backup"
                @click="removeBackup(f.name)"
              >
                {{ armedDelete === f.name ? "Delete it?" : "Delete" }}
              </button>
            </div>
          </li>
        </ul>
        <p v-else-if="backupFiles.isSuccess.value" class="row muted" data-testid="backup-empty">
          No backups yet.
        </p>
      </div>
      <ErrorNotice v-if="backupError" title="Couldn't do that" :error="backupError" />
      <BackupRestoreDialog v-model:open="restoreOpen" :name="restoreName" />
    </section>

    <section v-show="section === 'player'" class="group" aria-labelledby="settings-player">
      <h2 id="settings-player" class="sr-only">Player</h2>
      <div class="card" data-testid="player-settings">
        <div class="row">
          <div class="text">
            <span id="settings-autoplay">Auto-play the next episode</span>
            <span class="summary">
              When an episode ends, the next one plays after {{ NEXT_EPISODE_COUNTDOWN_SECONDS }} s,
              with your last choice of video for its source. Off, it is only offered. Kept on this
              device.
            </span>
          </div>
          <SwitchRoot
            v-model="playerPrefs.autoPlayNext"
            class="switch"
            aria-labelledby="settings-autoplay"
            data-testid="autoplay-switch"
          >
            <SwitchThumb class="switch-thumb" />
          </SwitchRoot>
        </div>
        <div class="row">
          <div class="text">
            <span id="settings-player-look">Look of the player</span>
            <span class="summary">
              For episodes in the Madoyomi window. Over the picture: the controls lie on the video
              and hide while you watch. Classic: a bar below the picture, always there except in
              fullscreen. You can also change it while an episode plays. Kept on this device.
            </span>
          </div>
          <div
            class="window-choice"
            role="radiogroup"
            aria-labelledby="settings-player-look"
            data-testid="player-look"
          >
            <label v-for="l in PLAYER_LOOKS" :key="l" class="radio">
              <input v-model="playerPrefs.look" type="radio" name="player-look" :value="l" />
              {{ LOOK_LABELS[l] }}
            </label>
          </div>
        </div>
        <template v-if="player">
          <div class="row">
            <div class="text">
              <span id="settings-window">Play episodes</span>
              <span class="summary" data-testid="window-summary">
                Used from the next episode you play; one that is playing keeps its window. In a
                separate window, mpv's own controls and keys work as before; Ctrl+Enter there brings
                the episode back into Madoyomi.
                <template v-if="windowSupport.data.value && !windowSupport.data.value.available">
                  {{ windowSupport.data.value.message }}
                </template>
              </span>
            </div>
            <div
              class="window-choice"
              role="radiogroup"
              aria-labelledby="settings-window"
              data-testid="window-choice"
            >
              <label v-for="w in WINDOW_CHOICES" :key="w.value" class="radio">
                <input
                  type="radio"
                  name="player-window"
                  :value="w.value"
                  :checked="player.window === w.value"
                  :data-testid="`window-${w.value.toLowerCase()}`"
                  @change="setPlayer.mutate({ window: w.value })"
                />
                {{ w.label }}
              </label>
            </div>
          </div>
          <div class="row">
            <label class="text" for="settings-threshold">
              <span>Mark as watched at</span>
              <span class="summary">
                An episode counts as watched once you pass this share of it, also the one playing.
                Below it, Play offers to resume where you stopped.
              </span>
            </label>
            <select
              id="settings-threshold"
              class="field"
              data-testid="threshold-select"
              :value="thresholdPercent"
              @change="saveThreshold"
            >
              <option v-for="t in THRESHOLDS" :key="t" :value="t">{{ t }} %</option>
            </select>
          </div>
          <div class="row">
            <label class="text" for="settings-quality">
              <span>Preferred quality</span>
              <span class="summary">
                Goes first in each server's videos: this one, else the closest below it, else the
                closest above. Your last choice for a source still comes first.
              </span>
            </label>
            <select
              id="settings-quality"
              class="field"
              data-testid="quality-select"
              :value="player.preferredQuality"
              @change="
                setPlayer.mutate({
                  preferredQuality: selectValue($event) as VideoQualityPreference,
                })
              "
            >
              <option v-for="(label, q) in QUALITY_LABELS" :key="q" :value="q">{{ label }}</option>
            </select>
          </div>
          <div class="row">
            <label class="text" for="settings-server">
              <span>Preferred server</span>
              <span class="summary">
                Servers (and videos) whose name contains this go first. Empty: the source's order.
              </span>
            </label>
            <input
              id="settings-server"
              v-model="serverText"
              class="field text-field"
              type="text"
              maxlength="100"
              placeholder="Any server"
              data-testid="server-input"
              @blur="saveServer"
              @keydown.enter="saveServer"
            />
          </div>
          <div class="row">
            <label class="text" for="settings-subtitles">
              <span>Subtitles</span>
              <span class="summary">
                The first track in this language, the video's own or the source's. Without one, the
                source's first.
              </span>
            </label>
            <select
              id="settings-subtitles"
              class="field"
              data-testid="subtitle-select"
              :value="player.subtitleLanguage"
              @change="setPlayer.mutate({ subtitleLanguage: selectValue($event) })"
            >
              <option value="">The source's first</option>
              <option value="off">Off</option>
              <option v-for="l in languages.data.value ?? []" :key="l.code" :value="l.code">
                {{ l.name }}
              </option>
            </select>
          </div>
          <div class="row">
            <label class="text" for="settings-audio">
              <span>Audio</span>
              <span class="summary">
                The first audio track in this language. Without one, the video's own audio, else the
                source's first track.
              </span>
            </label>
            <select
              id="settings-audio"
              class="field"
              data-testid="audio-select"
              :value="player.audioLanguage"
              @change="setPlayer.mutate({ audioLanguage: selectValue($event) })"
            >
              <option value="">The source's choice</option>
              <option v-for="l in languages.data.value ?? []" :key="l.code" :value="l.code">
                {{ l.name }}
              </option>
            </select>
          </div>
          <div class="row mpv-row">
            <label class="text" for="settings-mpv">
              <span>mpv</span>
              <span class="summary">
                The mpv.exe to play with. Empty: MADOYOMI_MPV if set, else mpv.exe on PATH.
              </span>
            </label>
            <div class="mpv-field">
              <div class="path-actions">
                <input
                  id="settings-mpv"
                  v-model="mpvText"
                  class="field text-field path-field"
                  type="text"
                  spellcheck="false"
                  placeholder="C:\Program Files\MPV Player\mpv.exe"
                  data-testid="mpv-input"
                  @blur="saveMpvPath"
                  @keydown.enter="saveMpvPath"
                />
                <button
                  type="button"
                  class="btn"
                  data-action="check-mpv"
                  :disabled="mpvChecking"
                  @mousedown.prevent
                  @click="checkTyped"
                >
                  {{ mpvChecking ? "Checking…" : "Check" }}
                </button>
              </div>
              <p v-if="mpvStatus?.ok" class="summary" data-testid="mpv-status">
                {{ mpvStatus.version }} · {{ mpvStatus.path }}
                <template v-if="mpvStatus.origin">
                  (from {{ ORIGIN_LABELS[mpvStatus.origin] }})</template
                >
              </p>
              <p v-else-if="mpvStatus" class="summary danger" data-testid="mpv-status">
                {{ mpvStatus.message }}
              </p>
              <ErrorNotice v-if="mpvCheckError" title="Couldn't check mpv" :error="mpvCheckError" />
            </div>
          </div>
        </template>
        <div v-else-if="playerSettings.isError.value" class="row">
          <ErrorNotice
            title="Couldn't read the player settings"
            :error="playerSettings.error.value"
            @retry="playerSettings.refetch()"
          />
        </div>
        <p v-else class="row muted" data-testid="player-settings-pending">
          {{ backend.ready ? "Loading the player settings…" : "Waiting for the backend…" }}
        </p>
      </div>
      <ErrorNotice
        v-if="setPlayer.error.value"
        title="Couldn't save the player setting"
        :error="setPlayer.error.value"
        data-testid="player-save-error"
      />
    </section>

    <section v-show="section === 'reader'" class="group" aria-labelledby="settings-reader">
      <h2 id="settings-reader" class="sr-only">Reader</h2>
      <div class="card" data-testid="reader-prefs-card">
        <ReaderPrefsFields id-prefix="settings-reader" />
      </div>
      <div class="card" data-testid="reader-settings">
        <template v-if="reader">
          <div class="row">
            <label class="text" for="settings-cache-limit">
              <span>Page cache</span>
              <span class="summary">
                Chapter pages stay on disk, so a chapter opens at once the next time. Past this
                size, the pages read longest ago go first. Downloads and covers don't count.
              </span>
            </label>
            <select
              id="settings-cache-limit"
              class="field"
              data-testid="cache-limit-select"
              :value="reader.pageCacheLimitMb"
              @change="saveCacheLimit"
            >
              <option v-for="mb in cacheLimits" :key="mb" :value="mb">
                {{ formatLimit(mb) }}
              </option>
            </select>
          </div>
          <div class="row">
            <div class="text">
              <span>Cached pages</span>
              <span class="summary" data-testid="cache-usage">
                {{ cacheUsage ?? (pageCache.isError.value ? "Not known" : "Counting…") }}
              </span>
            </div>
            <div class="path-actions">
              <code v-if="pageCache.data.value" class="path" data-testid="cache-path">
                {{ pageCache.data.value.path }}
              </code>
              <button
                type="button"
                class="btn"
                data-action="clear-cache"
                :disabled="clearCache.isPending.value || !pageCache.data.value?.files"
                @click="clearCache.mutate()"
              >
                {{ clearCache.isPending.value ? "Clearing…" : "Clear" }}
              </button>
            </div>
          </div>
        </template>
        <div v-else-if="readerSettings.isError.value" class="row">
          <ErrorNotice
            title="Couldn't read the reader settings"
            :error="readerSettings.error.value"
            @retry="readerSettings.refetch()"
          />
        </div>
        <p v-else class="row muted" data-testid="reader-settings-pending">
          {{ backend.ready ? "Loading the reader settings…" : "Waiting for the backend…" }}
        </p>
      </div>
      <ErrorNotice
        v-if="setReader.error.value"
        title="Couldn't save the reader setting"
        :error="setReader.error.value"
        data-testid="reader-save-error"
      />
      <ErrorNotice
        v-if="pageCache.isError.value"
        title="Couldn't read the page cache"
        :error="pageCache.error.value"
        data-testid="cache-error"
        @retry="pageCache.refetch()"
      />
      <ErrorNotice
        v-if="clearCache.error.value"
        title="Couldn't clear the page cache"
        :error="clearCache.error.value"
        data-testid="cache-clear-error"
      />
    </section>

    <section v-show="section === 'shortcuts'" class="group" aria-labelledby="settings-shortcuts">
      <h2 id="settings-shortcuts" class="sr-only">Shortcuts</h2>
      <ShortcutSettings v-for="s in shortcutScopes" :key="s" :scope="s">
        {{ SHORTCUT_NOTES[s] }}
      </ShortcutSettings>
    </section>

    <section v-show="section === 'backend'" class="group" aria-labelledby="settings-backend">
      <h2 id="settings-backend" class="sr-only">Backend</h2>
      <div class="card" data-testid="backend-info">
        <div class="row">
          <div class="text">
            <span>Server</span>
            <span class="summary" data-testid="backend-state">
              {{ status ? (STATE_LABELS[status.state] ?? status.state) : "Not known yet" }}
            </span>
          </div>
          <span v-if="backend.ready && status" class="value" data-testid="backend-server">
            Madoyomi-Server {{ status.serverVersion ?? "?" }} · {{ status.baseUrl }}
          </span>
        </div>
        <template v-if="managed && status">
          <div class="row">
            <div class="text">
              <span>Data folder</span>
              <span class="summary">The library, extensions and settings.</span>
            </div>
            <code class="path" data-testid="backend-data-dir">{{ status.dataDir }}</code>
          </div>
          <div class="row">
            <div class="text">
              <span>Log folder</span>
              <span class="summary">
                sidecar.log (the app's view of the backend), madoyomi.log (the backend's own) and
                mpv.log (each playback session's), with the earlier ones beside them.
              </span>
            </div>
            <div class="path-actions">
              <code class="path" data-testid="backend-log-dir">{{ status.logDir }}</code>
              <button type="button" class="btn" data-action="open-logs" @click="backend.openLogs()">
                Open logs folder
              </button>
            </div>
          </div>
          <div class="row" data-testid="export-logs-row">
            <div class="text">
              <span>Export logs</span>
              <span class="summary">
                A zip of the logs with the versions, repos, extensions and settings, for a bug
                report. Your user name, the app's token and passwords are taken out; your library
                only if you tick the box.
              </span>
            </div>
            <ExportLogs />
          </div>
        </template>
        <p v-else class="row muted" data-testid="backend-external">
          This backend wasn't started by the app, so its folders aren't known here.
        </p>
      </div>
    </section>

    <section v-show="section === 'sources'" class="group" aria-labelledby="settings-sources">
      <h2 id="settings-sources">{{ kind === "anime" ? "Anime" : "Manga" }} source settings</h2>
      <ErrorNotice
        v-if="sources.isError.value"
        :error="sources.error.value"
        @retry="sources.refetch()"
      />
      <p v-else-if="sources.isPending.value" class="muted">
        {{ backend.ready ? "Loading the sources…" : "Waiting for the backend…" }}
      </p>
      <p v-else-if="configurable.length === 0" class="muted" data-testid="settings-sources-empty">
        None of your {{ kind }} sources has settings of its own.
      </p>
      <ul v-else class="card list" data-testid="settings-sources">
        <li v-for="s in configurable" :key="s.id">
          <RouterLink
            :to="`/settings/source/${s.id}`"
            class="row source-link"
            data-testid="settings-source"
          >
            <span class="text">
              <span>{{ s.name }}</span>
              <span class="summary">{{ formatLang(s.lang) }} · {{ s.extension.name }}</span>
            </span>
            <span aria-hidden="true" class="chevron">›</span>
          </RouterLink>
        </li>
      </ul>
      <p v-if="unknown > 0" class="muted note" data-testid="settings-sources-unknown">
        {{ unknown }} {{ unknown === 1 ? "source isn't" : "sources aren't" }} loaded, so
        {{ unknown === 1 ? "its settings aren't" : "their settings aren't" }} known.
        <RouterLink to="/extensions">Extensions</RouterLink> shows why.
      </p>
      <h2>Installing extensions</h2>
      <div class="card">
        <div class="row">
          <div class="text">
            <span id="settings-refuse-risky">Refuse extensions with unusual code</span>
            <span class="summary">
              Before it installs an extension, Madoyomi looks for things a normal one doesn't need,
              like starting other programs. On: it refuses such an extension without asking. Off: it
              tells you what it found, and you decide. The check is only a help and can miss things.
            </span>
          </div>
          <SwitchRoot
            :model-value="refuseRisky.data.value ?? false"
            class="switch"
            aria-labelledby="settings-refuse-risky"
            data-testid="refuse-risky-switch"
            :disabled="refuseRisky.data.value === undefined"
            @update:model-value="(v: boolean) => setExtensionSafety.mutate(v)"
          >
            <SwitchThumb class="switch-thumb" />
          </SwitchRoot>
        </div>
        <ErrorNotice
          v-if="setExtensionSafety.error.value || refuseRisky.error.value"
          class="row"
          title="Couldn't change or read this setting"
          :error="setExtensionSafety.error.value ?? refuseRisky.error.value"
        />
      </div>
      <h2>Hidden browser</h2>
      <div class="card">
        <div class="row" data-testid="source-browser-row">
          <div class="text">
            <span>Browser for sources that need one</span>
            <span class="summary">
              A few sources only work through a real browser. Madoyomi can run one out of sight for
              them: a 268 MB download that takes about 560 MB on disk. Turned off, its files are
              deleted, at the latest the next time Madoyomi starts.
            </span>
          </div>
          <SourceBrowserControl manage />
        </div>
      </div>
    </section>
    <ShellFooter />
  </PageLayout>
</template>

<style scoped>
.window-choice {
  display: grid;
  flex: none;
  gap: var(--space-2);
}

.radio {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  white-space: nowrap;
  cursor: pointer;
}

.group {
  display: grid;
  gap: var(--space-3);
}

h2 {
  margin: 0;
  font-size: var(--font-size-body-large);
  font-weight: var(--font-weight-semibold);
}

.card {
  display: grid;
}

.card > * + * {
  border-top: 1px solid var(--color-border);
}

.row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  margin: 0;
  padding: 18px 24px;
}

.color-themes {
  flex-direction: column;
  align-items: stretch;
  gap: 14px;
}

.text {
  display: grid;
  gap: 2px;
  min-width: 0;
}

.app-check-error {
  color: var(--color-danger);
  overflow-wrap: anywhere;
}

.summary {
  color: var(--color-text-tertiary);
  font-size: 13px;
}

.value {
  color: var(--color-text-secondary);
  overflow-wrap: anywhere;
  text-align: right;
}

.path {
  padding: 6px var(--space-3);
  border-radius: var(--radius-xs);
  background: var(--color-fill);
  font-family: var(--font-family-mono);
  font-size: var(--font-size-caption);
  overflow-wrap: anywhere;
  user-select: all;
}

.path-actions {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  min-width: 0;
}

.path-actions .btn {
  flex: none;
  white-space: nowrap;
}

.text-field {
  width: 220px;
  flex: none;
}

.mpv-row {
  align-items: flex-start;
}

.mpv-field {
  display: grid;
  gap: var(--space-1);
  justify-items: end;
  min-width: 0;
}

.path-field {
  width: 340px;
  font-family: var(--font-family-mono);
  font-size: var(--font-size-caption);
}

.hidden-input {
  display: none;
}

.backup-list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.backup-name {
  overflow-wrap: anywhere;
}

.restore-status progress {
  width: 100%;
  margin-top: var(--space-2);
}

.problems {
  margin: var(--space-2) 0 0;
  padding-left: var(--space-5);
  color: var(--color-text-secondary);
}

.danger {
  color: var(--color-danger);
}

.source-link {
  color: var(--color-text);
  text-decoration: none;
}

.source-link:hover {
  background: var(--color-surface-hover);
}

.chevron {
  color: var(--color-text-secondary);
  font-size: var(--font-size-body-large);
}

.muted {
  margin: 0;
  color: var(--color-text-tertiary);
}

.note {
  font-size: var(--font-size-caption);
}

/* The first line of a setting is its name */
.text > span:first-child {
  font-weight: var(--font-weight-semibold);
}

.row .btn,
.row select {
  flex: none;
  white-space: nowrap;
}

.mpv-field .summary {
  text-align: right;
}

.backup-list > li + li {
  border-top: 1px solid var(--color-border);
}
</style>
