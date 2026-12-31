import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useMediaKindStore } from "../../stores/mediaKind";
import { createPinia, setActivePinia, type Pinia } from "pinia";
import { flushPromises, type VueWrapper } from "@vue/test-utils";
import type { QueryClient } from "@tanstack/vue-query";

import { createQueryClient } from "../../api/realtime";
import { ApiError } from "../../api/client";
import type {
  BackupFile,
  BackupSettings,
  DownloadSettings,
  DownloadsFolder,
  DownloadTool,
  LibraryUpdateSettings,
  MpvCheck,
  PageCache,
  PlayerSettings,
  ReaderSettings,
  Source,
} from "../../api/types";
import { DEFAULT_LIBRARY_UPDATE_SETTINGS } from "../../composables/useLibraryUpdates";
import { DEFAULT_PLAYER_SETTINGS } from "../../composables/usePlayerSettings";
import { useBackendStore } from "../../stores/backend";
import { useChangelogStore } from "../../stores/changelog";
import { useNewFeaturesStore } from "../../stores/newFeatures";
import { AUTO_PLAY_NEXT_KEY } from "../../stores/playerPrefs";
import { COLOR_THEMES, COLOR_THEME_KEY, THEME_KEY } from "../../stores/theme";
import { makeLibraryCheck, makeSource } from "../../test/fixtures";
import { createTestRouter, mountView, setBackendReady } from "../../test/mountView";
import { NEW_FEATURES } from "../../utils/newFeatures";

const shell = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock("@tauri-apps/api/core", () => ({ isTauri: () => false, invoke: shell.invoke }));
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn() }));

const ops = vi.hoisted(() => ({
  fetchSources: vi.fn(),
  fetchPlayerSettings: vi.fn(),
  fetchPlayerLanguages: vi.fn(),
  fetchPlayerWindowSupport: vi.fn(),
  setPlayerSettings: vi.fn(),
  checkMpv: vi.fn(),
  fetchReaderSettings: vi.fn(),
  setReaderSettings: vi.fn(),
  fetchPageCache: vi.fn(),
  clearPageCache: vi.fn(),
  fetchLibraryUpdateSettings: vi.fn(),
  setLibraryUpdateSettings: vi.fn(),
  fetchLibraryCheck: vi.fn(),
  fetchDownloadSettings: vi.fn(),
  setDownloadSettings: vi.fn(),
  fetchDownloadTools: vi.fn(),
  fetchBackups: vi.fn(),
  fetchBackupSettings: vi.fn(),
  setBackupSettings: vi.fn(),
  createBackup: vi.fn(),
  deleteBackup: vi.fn(),
  fetchRestoreStatus: vi.fn(),
  uploadBackup: vi.fn(),
  validateBackup: vi.fn(),
  fetchDownloadsFolder: vi.fn(),
  setDownloadsFolder: vi.fn(),
  fetchDiagnostics: vi.fn(),
  fetchLocalVideoFolders: vi.fn(),
  changeLocalVideoFolders: vi.fn(),
  fetchSourceBrowser: vi.fn(),
  setSourceBrowser: vi.fn(),
  fetchRefuseRisky: vi.fn(),
  setRefuseRisky: vi.fn(),
}));
vi.mock("../../api/operations", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  ...ops,
}));

import SettingsView from "../SettingsView.vue";

/* Settings over mocked sources and a mocked shell: the theme, the backend's folders, the sources with settings. */

const kaa = makeSource({ id: "41", name: "Kestrel Anime", isConfigurable: true });
const pahe = makeSource({ id: "42", name: "Aster Anime", isConfigurable: true });
const plain = makeSource({ id: "43", name: "Aspen Anime", isConfigurable: false });
const untrusted = makeSource({
  id: "44",
  name: "Stranger",
  isConfigurable: null,
  extension: { pkgName: "x.stranger", name: "Stranger", isTrusted: false, isLoaded: false },
});

let sources: Source[];
let player: PlayerSettings;
let reader: ReaderSettings;
let cache: PageCache;
let updateSettings: LibraryUpdateSettings;
let downloadSettings: DownloadSettings;
let backupFiles: BackupFile[];
let backupSettings: BackupSettings;
let folder: DownloadsFolder;
const manualBackup: BackupFile = {
  name: "Madoyomi_2026-11-16_21-00-00.madoyomi-backup",
  path: "D:\\data\\backups\\Madoyomi_2026-11-16_21-00-00.madoyomi-backup",
  size: 86_016,
  modifiedAt: 1_700_000_000_000,
  automatic: false,
  format: "MADOYOMI",
};

function toolFound(tool: DownloadTool["tool"], path?: string): DownloadTool {
  return {
    tool,
    ok: true,
    path: path ?? (tool === "FFMPEG" ? "C:\\bin\\ffmpeg.exe" : "C:\\bin\\yt-dlp.exe"),
    origin: path ? "SETTINGS" : "ENV",
    version: tool === "FFMPEG" ? "ffmpeg version 7.1" : "2025.10.22",
    message: null,
  };
}

function mpvFound(path: string | null): MpvCheck {
  return {
    ok: true,
    path: path ?? "C:\\Program Files\\MPV Player\\mpv.exe",
    origin: path ? "SETTINGS" : "PATH",
    version: "mpv v0.40.0",
    errorCode: null,
    message: null,
  };
}
let pinia: Pinia;
let queryClient: QueryClient;
let wrapper: VueWrapper;

async function mountSettings(router = createTestRouter()) {
  wrapper = mountView(SettingsView, { pinia, queryClient, router });
  await flushPromises();
}

const html = () => document.documentElement;
const themeOption = (c: string) => wrapper.find(`[data-theme-choice="${c}"]`);

beforeEach(() => {
  localStorage.clear();
  delete html().dataset.theme;
  delete html().dataset.colorTheme;
  pinia = createPinia();
  setActivePinia(pinia);
  queryClient = createQueryClient();
  sources = [kaa, pahe, plain, untrusted];
  ops.fetchSources.mockImplementation(async () => sources);
  player = { ...DEFAULT_PLAYER_SETTINGS };
  ops.fetchPlayerSettings.mockImplementation(async () => player);
  ops.fetchPlayerWindowSupport.mockResolvedValue({ available: true, message: null });
  ops.fetchPlayerLanguages.mockResolvedValue([
    { code: "en", name: "English" },
    { code: "ja", name: "Japanese" },
  ]);
  ops.setPlayerSettings.mockImplementation(async (patch: Partial<PlayerSettings>) => {
    player = { ...player, ...patch };
    return player;
  });
  ops.checkMpv.mockImplementation(async (path: string | null) => mpvFound(path));
  reader = { pageCacheLimitMb: 1024 };
  cache = {
    bytes: String(45.25 * 1024 * 1024),
    files: 312,
    limitBytes: String(1024 * 1024 * 1024),
    path: "D:\\data\\cache\\manga",
  };
  ops.fetchReaderSettings.mockImplementation(async () => reader);
  ops.setReaderSettings.mockImplementation(async (patch: Partial<ReaderSettings>) => {
    reader = { ...reader, ...patch };
    return reader;
  });
  ops.fetchPageCache.mockImplementation(async () => cache);
  ops.clearPageCache.mockImplementation(async () => {
    cache = { ...cache, bytes: "0", files: 0 };
    return cache;
  });
  updateSettings = { ...DEFAULT_LIBRARY_UPDATE_SETTINGS };
  ops.fetchLibraryUpdateSettings.mockImplementation(async () => updateSettings);
  ops.setLibraryUpdateSettings.mockImplementation(
    async (patch: Partial<LibraryUpdateSettings>) =>
      (updateSettings = { ...updateSettings, ...patch }),
  );
  ops.fetchLibraryCheck.mockResolvedValue(makeLibraryCheck());
  ops.fetchSourceBrowser.mockResolvedValue({ state: "OFF", percent: null, error: null });
  ops.fetchRefuseRisky.mockResolvedValue(false);
  downloadSettings = {
    maxParallel: 3,
    perSource: 1,
    autoDownload: false,
    path: "D:\\data\\downloads",
    ffmpegPath: "",
    ytDlpPath: "",
    downloadAhead: 0,
    deleteAfterReading: false,
    deleteAfterWatching: false,
  };
  ops.fetchDownloadSettings.mockImplementation(async () => downloadSettings);
  ops.setDownloadSettings.mockImplementation(
    async (patch: Partial<DownloadSettings>) =>
      (downloadSettings = { ...downloadSettings, ...patch }),
  );
  ops.fetchDownloadTools.mockImplementation(async () => [toolFound("FFMPEG"), toolFound("YT_DLP")]);
  backupFiles = [manualBackup];
  backupSettings = {
    intervalHours: 0,
    keep: 7,
    includeLocalVideos: false,
    nextScheduledAt: null,
    folder: "D:\\data\\backups",
    lastError: null,
  };
  ops.fetchBackups.mockImplementation(async () => backupFiles);
  ops.fetchBackupSettings.mockImplementation(async () => backupSettings);
  ops.setBackupSettings.mockImplementation(
    async (patch: Partial<BackupSettings>) =>
      (backupSettings = {
        ...backupSettings,
        ...patch,
        nextScheduledAt:
          (patch.intervalHours ?? backupSettings.intervalHours) > 0 ? 1_700_086_400_000 : null,
      }),
  );
  ops.fetchRestoreStatus.mockResolvedValue({
    state: "IDLE",
    name: null,
    mode: null,
    step: null,
    current: 0,
    total: 0,
    title: null,
    problems: [],
    startedAt: 0,
    finishedAt: 0,
  });
  folder = {
    path: "D:\\data\\downloads",
    defaultPath: "D:\\data\\downloads",
    isDefault: true,
    reachable: true,
    change: null,
  };
  ops.fetchDownloadsFolder.mockImplementation(async () => folder);
  ops.fetchLocalVideoFolders.mockResolvedValue([]);
  ops.fetchDiagnostics.mockResolvedValue('{"backend":{}}');
  setBackendReady();
  useBackendStore().mode = "tauri";
});

afterEach(() => {
  wrapper?.unmount();
  queryClient.clear();
  vi.clearAllMocks();
  delete html().dataset.theme;
  delete html().dataset.colorTheme;
  localStorage.clear();
});

describe("SettingsView", () => {
  it("switches the theme on <html> and keeps the choice", async () => {
    await mountSettings();
    expect(themeOption("system").attributes("data-state")).toBe("on");
    expect(html().dataset.theme).toBeUndefined();

    await themeOption("dark").trigger("click");
    expect(html().dataset.theme).toBe("dark");
    expect(localStorage.getItem(THEME_KEY)).toBe("dark");

    await themeOption("light").trigger("click");
    expect(html().dataset.theme).toBe("light");
    expect(themeOption("light").attributes("data-state")).toBe("on");

    // a click on the chosen option keeps it
    await themeOption("light").trigger("click");
    expect(html().dataset.theme).toBe("light");

    await themeOption("system").trigger("click");
    expect(html().dataset.theme).toBeUndefined();
    expect(localStorage.getItem(THEME_KEY)).toBeNull();
  });

  it("starts from the stored theme", async () => {
    localStorage.setItem(THEME_KEY, "light");
    await mountSettings();
    expect(themeOption("light").attributes("data-state")).toBe("on");
    expect(html().dataset.theme).toBe("light");
  });

  it("lists the colour themes by name, and applies and keeps the picked one", async () => {
    localStorage.setItem(THEME_KEY, "dark");
    await mountSettings();
    const picker = wrapper.find('[data-testid="color-theme-picker"]');
    expect(picker.attributes("role")).toBe("radiogroup");
    expect(wrapper.find(`#${picker.attributes("aria-labelledby")}`).text()).toBe("Colour theme");
    const options = picker.findAll('[role="radio"]');
    expect(options.map((o) => o.text())).toEqual(COLOR_THEMES.map((t) => t.name));
    const option = (id: string) => picker.find(`[data-color-choice="${id}"]`);
    expect(option("default").attributes("aria-checked")).toBe("true");

    await option("plum").trigger("click");
    expect(option("plum").attributes("aria-checked")).toBe("true");
    expect(html().dataset.colorTheme).toBe("plum");
    expect(html().dataset.theme).toBe("dark");
    expect(localStorage.getItem(COLOR_THEME_KEY)).toBe("plum");

    await option("default").trigger("click");
    expect(html().dataset.colorTheme).toBeUndefined();
    expect(localStorage.getItem(COLOR_THEME_KEY)).toBeNull();
  });

  it("switches auto-play of the next episode, on by default, and keeps the choice", async () => {
    await mountSettings();
    const toggle = wrapper.find('[data-testid="autoplay-switch"]');
    expect(toggle.attributes("data-state")).toBe("checked");
    await toggle.trigger("click");
    expect(toggle.attributes("data-state")).toBe("unchecked");
    expect(localStorage.getItem(AUTO_PLAY_NEXT_KEY)).toBe("false");
  });

  it("says English is the only language", async () => {
    await mountSettings();
    expect(wrapper.find("[data-testid='language']").text()).toBe("English");
    expect(wrapper.text()).toContain("English is the only language so far.");
  });

  it("shows the backend's version, URL and folders, and opens the logs", async () => {
    await mountSettings();
    expect(wrapper.find("[data-testid='backend-state']").text()).toBe("Running");
    expect(wrapper.find("[data-testid='backend-server']").text()).toBe(
      "Madoyomi-Server 0.1.0 · http://127.0.0.1:50266",
    );
    expect(wrapper.find("[data-testid='backend-data-dir']").text()).toBe(
      "C:\\Users\\me\\AppData\\Roaming\\Madoyomi",
    );
    expect(wrapper.find("[data-testid='backend-log-dir']").text()).toBe(
      "C:\\Users\\me\\AppData\\Roaming\\Madoyomi\\logs",
    );

    await wrapper.find("[data-action='open-logs']").trigger("click");
    expect(shell.invoke).toHaveBeenCalledWith("open_backend_logs");
  });

  it("says when the backend wasn't started by the app", async () => {
    useBackendStore().mode = "external";
    await mountSettings();
    expect(wrapper.find("[data-testid='backend-external']").exists()).toBe(true);
    expect(wrapper.find("[data-action='open-logs']").exists()).toBe(false);
  });

  it("lists the kind's sources with settings, by name, each linking to its settings", async () => {
    await mountSettings();
    const rows = wrapper.findAll("[data-testid='settings-source']");
    expect(rows.map((r) => r.text())).toEqual([
      expect.stringContaining("Aster Anime"),
      expect.stringContaining("Kestrel Anime"),
    ]);
    expect(rows[0].attributes("href")).toBe("/settings/source/42");
    expect(wrapper.find("[data-testid='settings-sources-unknown']").text()).toContain(
      "1 source isn't loaded",
    );
  });

  it("says when no source has settings", async () => {
    sources = [plain];
    await mountSettings();
    expect(wrapper.find("[data-testid='settings-sources-empty']").text()).toBe(
      "None of your anime sources has settings of its own.",
    );
    expect(wrapper.find("[data-testid='settings-sources-unknown']").exists()).toBe(false);
  });
});

describe("SettingsView: Player", () => {
  const el = <T extends HTMLElement>(id: string) =>
    wrapper.find(`[data-testid="${id}"]`).element as T;
  async function choose(id: string, value: string) {
    const select = wrapper.find(`[data-testid="${id}"]`);
    await select.setValue(value);
    await flushPromises();
  }

  it("chooses where episodes play, and says when the Madoyomi window can't show video here", async () => {
    player = { ...player, window: "SEPARATE" };
    await mountSettings();
    const app = el<HTMLInputElement>("window-app");
    const separate = el<HTMLInputElement>("window-separate");
    expect(app.checked).toBe(false);
    expect(separate.checked).toBe(true);
    expect(wrapper.find('[data-testid="window-choice"]').text()).toContain(
      "In the Madoyomi window",
    );
    expect(wrapper.find('[data-testid="window-choice"]').text()).toContain(
      "In a separate mpv window",
    );
    expect(wrapper.find('[data-testid="window-summary"]').text()).toContain(
      "next episode you play",
    );

    await wrapper.find('[data-testid="window-app"]').setValue(true);
    await flushPromises();
    expect(ops.setPlayerSettings).toHaveBeenLastCalledWith({ window: "APP" });
    expect(el<HTMLInputElement>("window-app").checked).toBe(true);

    wrapper.unmount();
    ops.fetchPlayerWindowSupport.mockResolvedValue({ available: false, message: "Not here." });
    queryClient = createQueryClient();
    await mountSettings();
    expect(wrapper.find('[data-testid="window-summary"]').text()).toContain("Not here.");
  });

  it("shows the backend's settings and saves each change at once", async () => {
    player = {
      ...player,
      watchedThreshold: 0.9,
      preferredQuality: "P720",
      subtitleLanguage: "off",
    };
    await mountSettings();
    expect(el<HTMLSelectElement>("threshold-select").value).toBe("90");
    expect(wrapper.findAll('[data-testid="threshold-select"] option').map((o) => o.text())).toEqual(
      ["50 %", "55 %", "60 %", "65 %", "70 %", "75 %", "80 %", "85 %", "90 %", "95 %"],
    );
    expect(el<HTMLSelectElement>("quality-select").value).toBe("P720");
    expect(el<HTMLSelectElement>("subtitle-select").value).toBe("off");
    expect(wrapper.findAll('[data-testid="audio-select"] option').map((o) => o.text())).toEqual([
      "The source's choice",
      "English",
      "Japanese",
    ]);

    await choose("threshold-select", "75");
    expect(ops.setPlayerSettings).toHaveBeenLastCalledWith({ watchedThreshold: 0.75 });
    await choose("quality-select", "HIGHEST");
    expect(ops.setPlayerSettings).toHaveBeenLastCalledWith({ preferredQuality: "HIGHEST" });
    await choose("subtitle-select", "en");
    expect(ops.setPlayerSettings).toHaveBeenLastCalledWith({ subtitleLanguage: "en" });
    await choose("audio-select", "ja");
    expect(ops.setPlayerSettings).toHaveBeenLastCalledWith({ audioLanguage: "ja" });
    expect(player).toMatchObject({
      watchedThreshold: 0.75,
      preferredQuality: "HIGHEST",
      subtitleLanguage: "en",
      audioLanguage: "ja",
    });
    expect(el<HTMLSelectElement>("threshold-select").value).toBe("75");
  });

  it("saves the preferred server when the field is left, trimmed, and not when it didn't change", async () => {
    await mountSettings();
    const input = wrapper.find('[data-testid="server-input"]');
    await input.setValue("  VireoStream ");
    await input.trigger("blur");
    await flushPromises();
    expect(ops.setPlayerSettings).toHaveBeenCalledWith({ preferredServer: "VireoStream" });
    expect(el<HTMLInputElement>("server-input").value).toBe("VireoStream");
    ops.setPlayerSettings.mockClear();
    await input.trigger("keydown", { key: "Enter" });
    await flushPromises();
    expect(ops.setPlayerSettings).not.toHaveBeenCalled();
  });

  it("shows the mpv in use, saves a path (quotes taken off), checks it, and checks a typed one", async () => {
    await mountSettings();
    expect(ops.checkMpv).toHaveBeenCalledWith(null);
    expect(wrapper.find('[data-testid="mpv-status"]').text()).toContain("mpv v0.40.0");
    expect(wrapper.find('[data-testid="mpv-status"]').text()).toContain("(from PATH)");

    const input = wrapper.find('[data-testid="mpv-input"]');
    await input.setValue('"D:\\mpv\\mpv.exe"');
    await input.trigger("keydown", { key: "Enter" });
    await flushPromises();
    expect(ops.setPlayerSettings).toHaveBeenCalledWith({ mpvPath: "D:\\mpv\\mpv.exe" });
    expect(ops.checkMpv).toHaveBeenLastCalledWith(null);

    ops.checkMpv.mockResolvedValueOnce({
      ok: false,
      path: "C:\\nowhere\\mpv.exe",
      origin: "SETTINGS",
      version: null,
      errorCode: "PLAYER_NOT_FOUND",
      message: "mpv was not found at C:\\nowhere\\mpv.exe (set in Settings → Player)",
    });
    await input.setValue("C:\\nowhere\\mpv.exe");
    await wrapper.find('[data-action="check-mpv"]').trigger("click");
    await flushPromises();
    expect(ops.checkMpv).toHaveBeenLastCalledWith("C:\\nowhere\\mpv.exe");
    expect(wrapper.find('[data-testid="mpv-status"]').text()).toContain("Settings → Player");
  });

  it("puts a setting back when the backend refuses it", async () => {
    await mountSettings();
    ops.setPlayerSettings.mockRejectedValueOnce(
      new ApiError({
        kind: "graphql",
        code: "BAD_REQUEST",
        message: "watchedThreshold must be 0.5 to 0.95",
      }),
    );
    await choose("threshold-select", "60");
    expect(wrapper.find('[data-testid="player-save-error"]').text()).toContain("BAD_REQUEST");
    expect(el<HTMLSelectElement>("threshold-select").value).toBe("85");
  });
});

describe("SettingsView: Reader", () => {
  const el = <T extends HTMLElement>(id: string) =>
    wrapper.find(`[data-testid="${id}"]`).element as T;

  it("shows the cache cap and what the cache holds, and saves a new cap", async () => {
    await mountSettings();
    expect(el<HTMLSelectElement>("cache-limit-select").value).toBe("1024");
    expect(
      wrapper.findAll('[data-testid="cache-limit-select"] option').map((o) => o.text()),
    ).toEqual(["256 MB", "512 MB", "1 GB", "2 GB", "5 GB", "10 GB"]);
    expect(wrapper.find('[data-testid="cache-usage"]').text()).toBe("45.3 MB in 312 pages");
    expect(wrapper.find('[data-testid="cache-path"]').text()).toBe("D:\\data\\cache\\manga");

    // a lower cap: saved, and the cache read again (the backend trimmed it before it answered)
    cache = { ...cache, bytes: String(20 * 1024 * 1024), files: 140 };
    await wrapper.find('[data-testid="cache-limit-select"]').setValue("256");
    await flushPromises();
    expect(ops.setReaderSettings).toHaveBeenCalledWith({ pageCacheLimitMb: 256 });
    expect(el<HTMLSelectElement>("cache-limit-select").value).toBe("256");
    expect(wrapper.find('[data-testid="cache-usage"]').text()).toBe("20.0 MB in 140 pages");
  });

  it("clears the cache, and Clear is off when there is nothing to clear", async () => {
    await mountSettings();
    const clear = wrapper.find('[data-action="clear-cache"]');
    expect(clear.attributes("disabled")).toBeUndefined();
    await clear.trigger("click");
    await flushPromises();
    expect(ops.clearPageCache).toHaveBeenCalledOnce();
    expect(wrapper.find('[data-testid="cache-usage"]').text()).toBe("0 bytes in 0 pages");
    expect(wrapper.find('[data-action="clear-cache"]').attributes("disabled")).toBeDefined();
  });

  it("offers a cap a hand-edited file has, and puts the cap back when the backend refuses it", async () => {
    reader = { pageCacheLimitMb: 3000 };
    await mountSettings();
    expect(el<HTMLSelectElement>("cache-limit-select").value).toBe("3000");
    expect(wrapper.findAll('[data-testid="cache-limit-select"] option')).toHaveLength(7);

    ops.setReaderSettings.mockRejectedValueOnce(
      new ApiError({
        kind: "graphql",
        code: "BAD_REQUEST",
        message: "pageCacheLimitMb: must be 256 to 10240",
      }),
    );
    await wrapper.find('[data-testid="cache-limit-select"]').setValue("512");
    await flushPromises();
    expect(wrapper.find('[data-testid="reader-save-error"]').text()).toContain("BAD_REQUEST");
    expect(el<HTMLSelectElement>("cache-limit-select").value).toBe("3000");
  });

  it("says when the cache can't be read", async () => {
    ops.fetchPageCache.mockRejectedValue(
      new ApiError({ kind: "graphql", code: "INTERNAL", message: "disk gone" }),
    );
    await mountSettings();
    expect(wrapper.find('[data-testid="cache-usage"]').text()).toBe("Not known");
    expect(wrapper.find('[data-testid="cache-error"]').text()).toContain(
      "Couldn't read the page cache",
    );
  });
});

describe("SettingsView: Reader settings on this device", () => {
  it("shows the reader's global settings with their defaults, and keeps a change", async () => {
    await mountSettings();
    const prefs = wrapper.find('[data-testid="reader-prefs-card"]');
    expect(prefs.exists()).toBe(true);
    const value = (p: string) => prefs.find<HTMLSelectElement>(`[data-pref="${p}"]`).element.value;
    expect(
      ["mode", "webtoonMode", "direction", "fit", "stripWidth", "background", "preload"].map(value),
    ).toEqual(["paged", "webtoon", "rtl", "screen", "800", "dark", "4"]);
    const detect = prefs.find<HTMLSelectElement>('[data-pref="webtoonDetection"]');
    expect(detect.element.value).toBe("smart");
    expect(detect.findAll("option").map((o) => o.text())).toEqual(["Smart", "Basic", "Off"]);
    expect(
      prefs
        .find('[data-pref="fit"]')
        .findAll("option")
        .map((o) => o.text()),
    ).toEqual(["Fit screen", "Fit width", "Fit height", "Original size"]);

    await prefs.find('[data-pref="mode"]').setValue("longstrip-manga");
    await prefs.find('[data-pref="webtoonMode"]').setValue("double");
    await detect.setValue("basic");
    expect(prefs.find('[data-testid="detection-summary"]').text()).toContain(
      "Uses only the genres",
    );
    await prefs.find('[data-pref="stripWidth"]').setValue("0");
    expect(JSON.parse(localStorage.getItem("madoyomi.reader")!)).toMatchObject({
      mode: "longstrip-manga",
      webtoonMode: "double",
      webtoonDetection: "basic",
      stripWidth: 0,
    });
    expect(prefs.find('[data-pref="stripWidth"] option:checked').text()).toBe("Window width");
    // the backend's cache settings are still beside them
    expect(wrapper.find('[data-testid="cache-limit-select"]').exists()).toBe(true);
  });
});

describe("SettingsView: Updates", () => {
  const el = <T extends HTMLElement>(id: string) =>
    wrapper.find(`[data-testid="${id}"]`).element as T;
  async function choose(id: string, value: string) {
    await wrapper.find(`[data-testid="${id}"]`).setValue(value);
    await flushPromises();
  }

  it("shows the update settings, off and on by the defaults, and saves each change", async () => {
    await mountSettings();
    const section = wrapper.find('[data-testid="update-settings"]');
    expect(el<HTMLSelectElement>("interval-select").value).toBe("0");
    expect(section.findAll('[data-testid="interval-select"] option').map((o) => o.text())).toEqual([
      "Off",
      "Every 6 hours",
      "Every 12 hours",
      "Every 24 hours",
    ]);
    const state = (id: string) => wrapper.find(`[data-testid="${id}"]`).attributes("data-state");
    expect(state("check-on-open-switch")).toBe("unchecked");
    expect(state("skip-completed-switch")).toBe("checked");
    expect(state("skip-unseen-switch")).toBe("unchecked");
    expect(state("skip-not-started-switch")).toBe("unchecked");
    expect(state("notify-switch")).toBe("unchecked");

    ops.fetchLibraryCheck.mockResolvedValue(
      makeLibraryCheck({ nextScheduledAt: String(new Date().setHours(18, 0, 0, 0)) }),
    );
    await choose("interval-select", "12");
    expect(ops.setLibraryUpdateSettings).toHaveBeenLastCalledWith({ intervalHours: 12 });
    await flushPromises();
    expect(section.text()).toContain("Next check at 6:00 PM.");
    expect(section.text()).toContain("both anime and manga, at midnight and noon.");
    await choose("interval-select", "6");
    expect(section.text()).toContain("at midnight, 6 AM, noon and 6 PM.");
    await choose("interval-select", "12");

    await wrapper.find('[data-testid="notify-switch"]').trigger("click");
    await flushPromises();
    expect(ops.setLibraryUpdateSettings).toHaveBeenLastCalledWith({ notify: true });
    await wrapper.find('[data-testid="skip-completed-switch"]').trigger("click");
    await flushPromises();
    expect(ops.setLibraryUpdateSettings).toHaveBeenLastCalledWith({ skipCompleted: false });
    expect(updateSettings).toMatchObject({ intervalHours: 12, notify: true, skipCompleted: false });
    expect(state("notify-switch")).toBe("checked");
  });

  it("turns the check when the app opens on by itself, whatever the schedule, and starts nothing", async () => {
    await mountSettings();
    const toggle = wrapper.find('[data-testid="check-on-open-switch"]');
    const label = document.getElementById(toggle.attributes("aria-labelledby")!)!;
    expect(label.textContent).toBe("Check when Madoyomi opens");
    expect(label.nextElementSibling!.textContent).toContain(
      "Starts with the next time you open it",
    );

    await toggle.trigger("click");
    await flushPromises();
    expect(ops.setLibraryUpdateSettings).toHaveBeenLastCalledWith({ checkOnOpen: true });
    expect(updateSettings).toMatchObject({ checkOnOpen: true, intervalHours: 0 });
    expect(toggle.attributes("data-state")).toBe("checked");
    expect(el<HTMLSelectElement>("interval-select").value).toBe("0");
  });
});

describe("SettingsView: download ahead and delete after reading or watching", () => {
  it("are off by default, and each change is saved", async () => {
    await mountSettings();
    const ahead = wrapper.find('[data-testid="download-ahead-select"]');
    expect((ahead.element as HTMLSelectElement).value).toBe("0");
    expect(ahead.findAll("option").map((o) => o.text())).toEqual([
      "Off",
      "Next 2",
      "Next 3",
      "Next 5",
      "Next 10",
    ]);
    await ahead.setValue("5");
    await flushPromises();
    expect(ops.setDownloadSettings).toHaveBeenLastCalledWith({ downloadAhead: 5 });

    const state = (id: string) => wrapper.find(`[data-testid="${id}"]`).attributes("data-state");
    expect(state("delete-after-reading-switch")).toBe("unchecked");
    expect(state("delete-after-watching-switch")).toBe("unchecked");
    await wrapper.find('[data-testid="delete-after-reading-switch"]').trigger("click");
    await flushPromises();
    expect(ops.setDownloadSettings).toHaveBeenLastCalledWith({ deleteAfterReading: true });
    await wrapper.find('[data-testid="delete-after-watching-switch"]').trigger("click");
    await flushPromises();
    expect(ops.setDownloadSettings).toHaveBeenLastCalledWith({ deleteAfterWatching: true });
    expect(downloadSettings).toMatchObject({
      downloadAhead: 5,
      deleteAfterReading: true,
      deleteAfterWatching: true,
    });
  });
});

describe("SettingsView: the download tools", () => {
  it("shows ffmpeg and yt-dlp as the backend finds them, saves a path and checks typed ones", async () => {
    await mountSettings();
    expect(ops.fetchDownloadTools).toHaveBeenCalledWith({});
    const status = (t: string) => wrapper.find(`[data-testid="tool-status-${t}"]`);
    expect(status("FFMPEG").text()).toContain("ffmpeg version 7.1");
    expect(status("FFMPEG").text()).toContain("(from MADOYOMI_FFMPEG)");
    expect(status("YT_DLP").text()).toContain("(from MADOYOMI_YTDLP)");

    const input = wrapper.find('[data-testid="tool-input-FFMPEG"]');
    await input.setValue('"D:\\tools\\ffmpeg.exe"');
    await input.trigger("keydown", { key: "Enter" });
    await flushPromises();
    expect(ops.setDownloadSettings).toHaveBeenCalledWith({ ffmpegPath: "D:\\tools\\ffmpeg.exe" });

    ops.fetchDownloadTools.mockResolvedValueOnce([
      toolFound("FFMPEG"),
      {
        tool: "YT_DLP",
        ok: false,
        path: "C:\\nowhere\\yt-dlp.exe",
        origin: "SETTINGS",
        version: null,
        message: "yt-dlp was not found at C:\\nowhere\\yt-dlp.exe (set in Settings → Downloads)",
      },
    ]);
    await wrapper.find('[data-testid="tool-input-YT_DLP"]').setValue("C:\\nowhere\\yt-dlp.exe");
    await wrapper.find('[data-action="check-YT_DLP"]').trigger("click");
    await flushPromises();
    expect(ops.fetchDownloadTools).toHaveBeenLastCalledWith({
      ffmpegPath: "D:\\tools\\ffmpeg.exe",
      ytDlpPath: "C:\\nowhere\\yt-dlp.exe",
    });
    expect(status("YT_DLP").classes()).toContain("danger");
    expect(status("YT_DLP").text()).toContain("Settings → Downloads");
  });
});

describe("SettingsView: Backup", () => {
  const section = () => wrapper.find('[data-testid="backup-settings"]');

  it("lists the backups, backs up now, and turns the schedule on with what to keep", async () => {
    await mountSettings();
    expect(section().text()).toContain("Only when you back up.");
    expect(wrapper.find('[data-testid="backup-keep-select"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="backup-path"]').text()).toBe("D:\\data\\backups");
    const row = wrapper.find(`[data-backup="${manualBackup.name}"]`);
    expect(row.text()).toContain("84 KB · Manual");

    const scheduled: BackupFile = { ...manualBackup, name: "Madoyomi_new.madoyomi-backup" };
    ops.createBackup.mockResolvedValue(scheduled);
    await wrapper.find('[data-action="backup-now"]').trigger("click");
    await flushPromises();
    expect(ops.createBackup).toHaveBeenCalledOnce();
    expect(wrapper.find('[data-testid="backup-created"]').text()).toContain(
      "Madoyomi_new.madoyomi-backup",
    );
    expect(wrapper.findAll("[data-backup]").map((r) => r.attributes("data-backup"))).toEqual([
      "Madoyomi_new.madoyomi-backup",
      manualBackup.name,
    ]);

    const interval = wrapper.find<HTMLSelectElement>('[data-testid="backup-interval-select"]');
    interval.element.value = "24";
    await interval.trigger("change");
    await flushPromises();
    expect(ops.setBackupSettings).toHaveBeenCalledWith({ intervalHours: 24 });
    expect(section().text()).toContain("Next at");
    const keep = wrapper.find<HTMLSelectElement>('[data-testid="backup-keep-select"]');
    keep.element.value = "3";
    await keep.trigger("change");
    await flushPromises();
    expect(ops.setBackupSettings).toHaveBeenLastCalledWith({ keep: 3 });
  });

  it("leaves the local videos out of backups until it is switched on", async () => {
    await mountSettings();
    const include = () => wrapper.find('[data-testid="backup-local-videos"]');
    expect(include().attributes("data-state")).toBe("unchecked");
    await include().trigger("click");
    await flushPromises();
    expect(ops.setBackupSettings).toHaveBeenCalledWith({ includeLocalVideos: true });
    expect(include().attributes("data-state")).toBe("checked");
  });

  it("deletes a backup on the second click, and opens the restore dialog for one", async () => {
    ops.deleteBackup.mockResolvedValue([]);
    await mountSettings();
    const del = () =>
      wrapper.find(`[data-backup="${manualBackup.name}"] [data-action="delete-backup"]`);
    await del().trigger("click");
    expect(del().text()).toBe("Delete it?");
    expect(ops.deleteBackup).not.toHaveBeenCalled();
    await del().trigger("click");
    await flushPromises();
    expect(ops.deleteBackup).toHaveBeenCalledWith(manualBackup.name);
    expect(wrapper.find('[data-testid="backup-empty"]').exists()).toBe(true);
  });

  it("fetches the list again when a delete finds the file gone (the schedule pruned it)", async () => {
    await mountSettings();
    expect(ops.fetchBackups).toHaveBeenCalledTimes(1);
    backupFiles = [];
    ops.deleteBackup.mockRejectedValue(
      new ApiError({ kind: "graphql", code: "NOT_FOUND", message: "No backup named x" }),
    );
    const del = () =>
      wrapper.find(`[data-backup="${manualBackup.name}"] [data-action="delete-backup"]`);
    await del().trigger("click");
    await del().trigger("click");
    await flushPromises();
    expect(ops.fetchBackups).toHaveBeenCalledTimes(2);
    expect(wrapper.find('[data-testid="backup-empty"]').exists()).toBe(true);
    expect(section().element.parentElement!.textContent).toContain("No backup named x");
  });

  it("keeps a picked file in the folder, then opens it in the restore dialog", async () => {
    ops.uploadBackup.mockResolvedValue("picked.madoyomi-backup");
    ops.validateBackup.mockReturnValue(new Promise(() => {}));
    await mountSettings();
    const input = wrapper.find<HTMLInputElement>('[data-testid="backup-file-input"]');
    const file = new File(["x"], "picked.madoyomi-backup");
    Object.defineProperty(input.element, "files", { value: [file], configurable: true });
    await input.trigger("change");
    await flushPromises();
    expect(ops.uploadBackup).toHaveBeenCalledWith(file, "picked.madoyomi-backup");
    expect(ops.validateBackup).toHaveBeenCalledWith("picked.madoyomi-backup");
    expect(document.body.querySelector('[data-testid="restore-dialog"]')).not.toBeNull();
  });

  it("shows a restore's progress and, once done, its problems", async () => {
    ops.fetchRestoreStatus.mockResolvedValue({
      state: "SUCCESS",
      name: manualBackup.name,
      mode: "MERGE",
      step: "MANGA",
      current: 7,
      total: 7,
      title: null,
      problems: ["Repo Keystone: no answer"],
      startedAt: 1_700_000_000_000,
      finishedAt: 1_700_000_009_000,
    });
    await mountSettings();
    const status = wrapper.find('[data-testid="restore-status"]');
    expect(status.text()).toContain("Restored, with 1 problem");
    expect(wrapper.find('[data-testid="restore-problems"]').text()).toBe(
      "Repo Keystone: no answer",
    );
  });
});

describe("SettingsView: logs and the downloads folder", () => {
  const bodyFind = (selector: string) => document.querySelector<HTMLElement>(selector);

  it("exports the logs, with the library only when its box is ticked, and shows the file", async () => {
    await mountSettings();
    const row = wrapper.find("[data-testid='export-logs-row']");
    expect(row.text()).toContain("Your user name, the app's token and passwords are taken out");
    const box = row.find<HTMLInputElement>("[data-testid='export-include-library']");
    expect(box.element.checked).toBe(false);

    shell.invoke.mockResolvedValueOnce({
      path: "C:\\Users\\me\\Downloads\\Madoyomi-logs-2026-11-20-1448.zip",
      bytes: 51_200,
      files: ["README.txt", "about.json", "diagnostics.json", "logs/sidecar.log"],
    });
    await row.find("[data-action='export-logs']").trigger("click");
    await flushPromises();
    expect(ops.fetchDiagnostics).toHaveBeenCalledWith(false, expect.anything());
    expect(shell.invoke).toHaveBeenCalledWith("export_logs", { diagnostics: '{"backend":{}}' });
    expect(row.find("[data-testid='export-result']").text()).toContain(
      "Saved Madoyomi-logs-2026-11-20-1448.zip (50 KB, 4 files).",
    );

    await box.setValue(true);
    shell.invoke.mockResolvedValueOnce(null); // the dialog was cancelled
    await row.find("[data-action='export-logs']").trigger("click");
    await flushPromises();
    expect(ops.fetchDiagnostics).toHaveBeenLastCalledWith(true, expect.anything());

    shell.invoke.mockRejectedValueOnce("could not write D:\\x.zip: denied");
    await row.find("[data-action='export-logs']").trigger("click");
    await flushPromises();
    expect(row.find("[data-testid='export-error']").text()).toContain("could not write");
  });

  it("changes the downloads folder: picks one, asks what to do with the downloads, and moves them", async () => {
    await mountSettings();
    expect(wrapper.find("[data-testid='downloads-path']").text()).toBe("D:\\data\\downloads");
    expect(wrapper.find("[data-action='default-downloads-folder']").exists()).toBe(false);

    shell.invoke.mockImplementation(async (cmd: string) =>
      cmd === "pick_folder" ? "E:\\Anime" : undefined,
    );
    await wrapper.find("[data-action='change-downloads-folder']").trigger("click");
    await flushPromises();
    expect(shell.invoke).toHaveBeenCalledWith("pick_folder", {
      title: "Choose the downloads folder",
      start: "D:\\data\\downloads",
    });
    expect(bodyFind("[data-testid='folder-dialog']")?.textContent).toContain("E:\\Anime");
    expect(bodyFind("[data-testid='folder-mode-move']")).not.toBeNull();
    expect((bodyFind("[data-testid='folder-mode-move']") as HTMLInputElement).checked).toBe(true);

    const moving: DownloadsFolder = {
      ...folder,
      change: {
        mode: "MOVE",
        state: "MOVING",
        from: "D:\\data\\downloads",
        to: "E:\\Anime",
        filesDone: 2,
        filesTotal: 8,
        bytesDone: 1024 * 1024,
        bytesTotal: 4 * 1024 * 1024,
        message: null,
        startedAt: 1,
        finishedAt: null,
      },
    };
    ops.setDownloadsFolder.mockResolvedValue(moving);
    folder = moving;
    bodyFind("[data-action='confirm-folder']")!.click();
    await flushPromises();
    expect(ops.setDownloadsFolder).toHaveBeenCalledWith("E:\\Anime", "MOVE");
    expect(bodyFind("[data-testid='folder-dialog']")).toBeNull();
    expect(wrapper.find("[data-testid='folder-moving']").text()).toContain(
      "2 of 8 files · 1.0 MB of 4.0 MB",
    );
    expect(
      wrapper.find("[data-action='change-downloads-folder']").attributes("disabled"),
    ).toBeDefined();

    folder = {
      ...folder,
      path: "E:\\Anime",
      isDefault: false,
      change: {
        ...moving.change!,
        state: "DONE",
        filesDone: 8,
        bytesDone: 4 * 1024 * 1024,
        finishedAt: 2,
      },
    };
    await vi.waitFor(
      async () => {
        await flushPromises();
        expect(wrapper.find("[data-testid='folder-done']").exists()).toBe(true);
      },
      { timeout: 3000 },
    );
    expect(wrapper.find("[data-testid='folder-done']").text()).toBe(
      "Moved 8 files (4.0 MB) to the new folder.",
    );
    expect(wrapper.find("[data-testid='downloads-path']").text()).toBe("E:\\Anime");

    // back to the default, leaving the files: START_EMPTY
    await wrapper.find("[data-action='default-downloads-folder']").trigger("click");
    await flushPromises();
    expect(bodyFind("[data-testid='folder-dialog']")?.textContent).toContain("D:\\data\\downloads");
    (bodyFind("[data-testid='folder-mode-empty']") as HTMLInputElement).click();
    await flushPromises();
    ops.setDownloadsFolder.mockRejectedValueOnce(
      new ApiError({
        code: "BAD_REQUEST",
        kind: "graphql",
        message: "Pause the downloads first: 2 are queued or downloading",
      }),
    );
    bodyFind("[data-action='confirm-folder']")!.click();
    await flushPromises();
    expect(ops.setDownloadsFolder).toHaveBeenLastCalledWith(null, "START_EMPTY");
    expect(bodyFind("[data-testid='folder-dialog']")?.textContent).toContain(
      "Pause the downloads first",
    );
  });

  it("says when the folder isn't reachable, and only an empty start is offered then", async () => {
    folder = { ...folder, path: "F:\\Gone", isDefault: false, reachable: false };
    await mountSettings();
    expect(wrapper.find("[data-testid='folder-unreachable']").text()).toContain("isn't reachable");
    expect(wrapper.find("[data-action='open-downloads']").attributes("disabled")).toBeDefined();

    await wrapper.find("[data-action='default-downloads-folder']").trigger("click");
    await flushPromises();
    const move = bodyFind("[data-testid='folder-mode-move']") as HTMLInputElement;
    expect(move.disabled).toBe(true);
    expect((bodyFind("[data-testid='folder-mode-empty']") as HTMLInputElement).checked).toBe(true);
    (bodyFind("[data-action='cancel-folder']") as HTMLElement).click();
    await flushPromises();

    // the drive is back: the warning goes by itself (the folder is asked again every 5 s while it is gone)
    folder = { ...folder, reachable: true };
    await vi.waitFor(
      async () => {
        await flushPromises();
        expect(wrapper.find("[data-testid='folder-unreachable']").exists()).toBe(false);
      },
      { timeout: 8000, interval: 200 },
    );
  }, 15_000);

  it("shows a failed change", async () => {
    folder = {
      ...folder,
      change: {
        mode: "MOVE",
        state: "FAILED",
        from: "D:\\data\\downloads",
        to: "E:\\Anime",
        filesDone: 3,
        filesTotal: 8,
        bytesDone: 0,
        bytesTotal: 0,
        message: "Copying to E:\\Anime failed: not enough space",
        startedAt: 1,
        finishedAt: 2,
      },
    };
    await mountSettings();
    expect(wrapper.find("[data-testid='folder-failed']").text()).toContain(
      "nothing moved: Copying to E:\\Anime failed: not enough space",
    );
  });
});

describe("SettingsView: app updates", () => {
  const appSettings = {
    checkOnStart: false,
    skippedVersion: null,
    currentVersion: "0.1.0",
    install: "nsis",
    releasesUrl: "https://github.com/james-tanuwidjaja/madoyomi/releases/latest",
  };
  let checkOnStart: boolean;
  let check: () => Promise<unknown>;
  let trayError: string | null;
  let startWithWindows: boolean | null;

  beforeEach(() => {
    checkOnStart = false;
    trayError = null;
    startWithWindows = false;
    check = async () => ({ result: "upToDate", currentVersion: "0.1.0" });
    shell.invoke.mockImplementation(async (cmd: string, args?: Record<string, unknown>) => {
      if (cmd === "get_app_update_settings") return { ...appSettings, checkOnStart };
      if (cmd === "set_app_update_check") {
        checkOnStart = args?.checkOnStart === true;
        return { ...appSettings, checkOnStart };
      }
      if (cmd === "check_app_update") return check();
      if (cmd === "get_background_settings") return { keepRunning: false, startWithWindows };
      if (cmd === "set_start_with_windows") {
        startWithWindows = args?.on === true;
        return { keepRunning: false, startWithWindows };
      }
      if (cmd === "set_keep_running") {
        if (trayError) throw new Error(trayError);
        return { keepRunning: args?.on === true, startWithWindows };
      }
      return undefined;
    });
  });

  const appSwitch = () => wrapper.find("[data-testid='app-update-switch']");

  it("keeps Madoyomi running in the background, off by default, and says why when it can't", async () => {
    await mountSettings();
    const keep = () => wrapper.find("[data-testid='keep-running-switch']");
    expect(keep().attributes("data-state")).toBe("unchecked");
    await keep().trigger("click");
    await flushPromises();
    expect(shell.invoke).toHaveBeenCalledWith("set_keep_running", { on: true });
    expect(keep().attributes("data-state")).toBe("checked");

    trayError = "Windows gave no tray icon: x";
    await keep().trigger("click");
    await flushPromises();
    expect(keep().attributes("data-state")).toBe("checked");
    expect(wrapper.find("#settings-general ~ .card [role='alert']").text()).toBe(trayError);
  });

  it("asks about extensions with unusual code by default, and can refuse them all", async () => {
    let refuse = false;
    ops.fetchRefuseRisky.mockImplementation(async () => refuse);
    ops.setRefuseRisky.mockImplementation(async (v: boolean) => (refuse = v));
    await mountSettings();
    const toggle = () => wrapper.find("[data-testid='refuse-risky-switch']");
    expect(toggle().attributes("data-state")).toBe("unchecked");
    await toggle().trigger("click");
    await flushPromises();
    expect(ops.setRefuseRisky).toHaveBeenCalledExactlyOnceWith(true);
    expect(toggle().attributes("data-state")).toBe("checked");
    await toggle().trigger("click");
    await flushPromises();
    expect(toggle().attributes("data-state")).toBe("unchecked");
  });

  it("always has the way back to 0.6.0, which asks first and stays open while it goes", async () => {
    startWithWindows = true;
    await mountSettings();
    const row = wrapper.find("[data-testid='old-design-row']");
    expect(row.text()).toContain("It won't get new features or fixes");
    const feedback = row.find("[data-action='design-feedback']");
    expect(feedback.attributes("href")).toContain("/madoyomi/discussions/new?category=ideas");

    const ask = () => row.find("[data-action='ask-go-back']").trigger("click");
    const dialog = () => document.querySelector("[data-testid='go-back-dialog']");
    await ask();
    await flushPromises();
    expect(dialog()?.textContent).toContain("Go back to 0.6.0?");
    // 0.6.0 has no switch for it
    expect(dialog()?.querySelector("[data-testid='go-back-start-warning']")).not.toBeNull();
    document.querySelector<HTMLElement>("[data-action='keep-new-design']")!.click();
    await flushPromises();
    expect(dialog()).toBeNull();
    expect(shell.invoke).not.toHaveBeenCalledWith("go_back_to_old_design");

    await ask();
    await flushPromises();
    let fail!: (e: unknown) => void;
    shell.invoke.mockReturnValueOnce(new Promise((_, reject) => (fail = reject)));
    document.querySelector<HTMLElement>("[data-action='go-back']")!.click();
    await flushPromises();
    expect(shell.invoke).toHaveBeenLastCalledWith("go_back_to_old_design");
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    await flushPromises();
    expect(dialog()).not.toBeNull();
    fail({ message: "The download failed: offline", needsRestart: false });
    await flushPromises();
    expect(dialog()?.querySelector("[role='alert']")?.textContent).toBe(
      "The download failed: offline",
    );
  });

  it("doesn't warn about Start with Windows when it's off", async () => {
    await mountSettings();
    await wrapper.find("[data-action='ask-go-back']").trigger("click");
    await flushPromises();
    expect(document.querySelector("[data-testid='go-back-dialog']")).not.toBeNull();
    expect(document.querySelector("[data-testid='go-back-start-warning']")).toBeNull();
  });

  it("has a New badge at each new feature of Settings, in the section the notification leads to", async () => {
    useNewFeaturesStore().start("nothing");
    await mountSettings();
    const inSettings = NEW_FEATURES.filter((f) => f.to.startsWith("/settings"));
    for (const f of inSettings) {
      const id = f.to.split("#")[1];
      const badge = wrapper.find(`section[aria-labelledby='${id}'] [data-feature='${f.id}']`);
      expect(badge.exists(), f.id).toBe(true);
      expect(badge.text(), f.id).toBe("New");
      expect(badge.element.closest(".row, .card, [data-feature-area]"), f.id).not.toBeNull();
      const tab = wrapper.find(`[data-section='${id!.replace("settings-", "")}']`);
      expect(tab.find("[data-testid='section-new']").exists(), f.id).toBe(true);
    }
    useNewFeaturesStore().seeAll();
    await flushPromises();
    expect(wrapper.find("[data-testid='section-new']").exists()).toBe(false);
  });

  it("starts with Windows when it is switched on, off by default", async () => {
    await mountSettings();
    const start = () => wrapper.find("[data-testid='start-with-windows-switch']");
    expect(start().attributes("data-state")).toBe("unchecked");
    await start().trigger("click");
    await flushPromises();
    expect(shell.invoke).toHaveBeenCalledWith("set_start_with_windows", { on: true });
    expect(start().attributes("data-state")).toBe("checked");
  });

  it("can't start a build with Windows that isn't installed", async () => {
    startWithWindows = null;
    await mountSettings();
    const start = wrapper.find("[data-testid='start-with-windows-switch']");
    expect(start.attributes("disabled")).toBeDefined();
    expect(wrapper.text()).toContain("This build isn't installed, so it can't start with Windows.");
  });

  it("shows the check off by default under General, and turns it on", async () => {
    await mountSettings();
    expect(wrapper.find("#settings-general").exists()).toBe(true);
    expect(wrapper.text()).toContain("Check for app updates");
    expect(appSwitch().attributes("data-state")).toBe("unchecked");
    const version = wrapper.find("button[data-testid='app-version']");
    expect(version.text()).toBe("0.1.0");
    await version.trigger("click");
    expect(useChangelogStore().open).toBe(true);

    await appSwitch().trigger("click");
    await flushPromises();
    expect(shell.invoke).toHaveBeenCalledWith("set_app_update_check", { checkOnStart: true });
    expect(appSwitch().attributes("data-state")).toBe("checked");
  });

  it("checks now and says it is up to date", async () => {
    await mountSettings();
    await wrapper.find("[data-action='check-app-update']").trigger("click");
    await flushPromises();
    expect(shell.invoke).toHaveBeenCalledWith("check_app_update", { onStart: false });
    expect(wrapper.find("[data-testid='app-check-result']").text()).toBe(
      "Madoyomi 0.1.0 is the newest version.",
    );
  });

  it("shows a failed check, offline included", async () => {
    check = () => Promise.reject("Couldn't reach the update feed (offline?): dns error");
    await mountSettings();
    await wrapper.find("[data-action='check-app-update']").trigger("click");
    await flushPromises();
    expect(wrapper.find("[data-testid='app-version-row'] [role='alert']").text()).toContain(
      "Couldn't reach the update feed",
    );
  });

  it("is not shown without the shell", async () => {
    useBackendStore().mode = "external";
    await mountSettings();
    expect(appSwitch().exists()).toBe(false);
  });
});

describe("the sections", () => {
  const shown = () =>
    wrapper
      .findAll("section[aria-labelledby]")
      .filter((s) => (s.element as HTMLElement).style.display !== "none")
      .map((s) => s.attributes("aria-labelledby"));

  it("shows General first, then the one that is picked", async () => {
    await mountSettings();
    expect(shown()).toEqual(["settings-general"]);

    await wrapper.find('[data-section="backup"]').trigger("click");
    await flushPromises();
    expect(shown()).toEqual(["settings-backup"]);
    expect(wrapper.find('[data-section="backup"]').attributes("aria-current")).toBe("true");
  });

  it("opens at the section a link names, and at General for one it doesn't know", async () => {
    const router = createTestRouter();
    await router.push("/settings#settings-downloads");
    await mountSettings(router);
    expect(shown()).toEqual(["settings-downloads"]);

    await router.push("/settings#settings-nothing");
    await flushPromises();
    expect(shown()).toEqual(["settings-general"]);
  });

  it("lists the shortcuts of the kind in use first", async () => {
    await mountSettings();
    const lists = () =>
      wrapper.findAll('section[aria-labelledby="settings-shortcuts"] h3').map((h) => h.text());
    useMediaKindStore().kind = "anime";
    await flushPromises();
    expect(lists()).toEqual(["Player", "Reader"]);
    useMediaKindStore().kind = "manga";
    await flushPromises();
    expect(lists()).toEqual(["Reader", "Player"]);
  });
});
