import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia, type Pinia } from "pinia";
import { flushPromises, type VueWrapper } from "@vue/test-utils";
import type { QueryClient } from "@tanstack/vue-query";

import { createQueryClient } from "../../api/realtime";
import { ApiError } from "../../api/client";
import type { BackupExtensionSearch, BackupReport } from "../../api/types";
import { mountView, setBackendReady } from "../../test/mountView";

const ops = vi.hoisted(() => ({
  validateBackup: vi.fn(),
  restoreBackup: vi.fn(),
  findBackupExtensions: vi.fn(),
}));

vi.mock("../../api/operations", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  validateBackup: ops.validateBackup,
  restoreBackup: ops.restoreBackup,
  findBackupExtensions: ops.findBackupExtensions,
}));

import BackupRestoreDialog from "../BackupRestoreDialog.vue";

/* The restore dialog: the report, merge or replace, and the trust prompt, over mocked calls. */

const NAME = "Madoyomi_2026-11-16_21-00-00.madoyomi-backup";
const KEY = "c7d8".repeat(16);
const CERT = "ab".repeat(32);

function report(overrides: Partial<BackupReport> = {}): BackupReport {
  return {
    name: NAME,
    format: "MADOYOMI",
    createdAt: 1_700_000_000_000,
    appVersion: "0.6.0",
    automatic: false,
    anime: 6,
    seasons: 1,
    episodes: 40,
    watchedEpisodes: 12,
    animeHistory: 3,
    animeCategories: 5,
    manga: 7,
    chapters: 950,
    readChapters: 20,
    mangaHistory: 9,
    mangaCategories: 1,
    repos: [
      {
        indexUrl: "https://repo.example/index.min.json",
        kind: "ANIME",
        name: "Yarrow",
        signingKey: KEY,
        added: false,
        isPlainHttp: false,
      },
      {
        indexUrl: "https://other.example/index.pb",
        kind: "MANGA",
        name: "Keystone",
        signingKey: KEY,
        added: true,
        isPlainHttp: false,
      },
    ],
    certificates: [{ hash: CERT, trusted: false }],
    extensions: [
      {
        pkgName: "eu.kanade.tachiyomi.animeextension.en.kestrelanime",
        kind: "ANIME",
        name: "Kestrel Anime",
        versionName: "14.50",
        repoUrl: "https://repo.example/index.min.json",
        signatureHash: KEY,
        installed: false,
        inRepo: true,
        trustedAfterRestore: true,
      },
      {
        pkgName: "eu.kanade.tachiyomi.extension.en.gone",
        kind: "MANGA",
        name: "Gone",
        versionName: "1.4",
        repoUrl: null,
        signatureHash: null,
        installed: false,
        inRepo: false,
        trustedAfterRestore: false,
      },
    ],
    missingSources: [
      { id: "77", kind: "MANGA", name: "Gone", entries: 2, extension: null, builtIn: false },
    ],
    settingsFiles: ["player-settings.json", "reader-settings.json"],
    sourcePreferences: 2,
    pcSettings: [],
    ...overrides,
  };
}

let pinia: Pinia;
let queryClient: QueryClient;
let wrapper: VueWrapper | null = null;

const dialog = () => document.body.querySelector<HTMLElement>('[data-testid="restore-dialog"]');
const q = <T extends Element = HTMLElement>(sel: string) => document.body.querySelector<T>(sel);

async function open() {
  wrapper = mountView(BackupRestoreDialog, { pinia, queryClient }, { open: true, name: NAME });
  await flushPromises();
}

beforeEach(() => {
  pinia = createPinia();
  setActivePinia(pinia);
  queryClient = createQueryClient();
  setBackendReady();
  ops.restoreBackup.mockResolvedValue({
    state: "RUNNING",
    name: NAME,
    mode: "MERGE",
    step: null,
    current: 0,
    total: 0,
    title: null,
    problems: [],
    startedAt: 1,
    finishedAt: 0,
  });
});

afterEach(() => {
  wrapper?.unmount();
  wrapper = null;
  queryClient.clear();
  vi.clearAllMocks();
});

describe("BackupRestoreDialog", () => {
  it("shows what the backup holds and what isn't installed here", async () => {
    ops.validateBackup.mockResolvedValue(report());
    await open();
    expect(ops.validateBackup).toHaveBeenCalledWith(NAME);
    const d = dialog()!;
    expect(q('[data-testid="restore-anime"]')!.textContent).toBe(
      "6 entries (1 season), 40 episodes (12 watched), 3 in history, 5 categories",
    );
    expect(q('[data-testid="restore-manga"]')!.textContent).toBe(
      "7 entries, 950 chapters (20 read), 9 in history, 1 category",
    );
    expect(q('[data-testid="restore-settings-summary"]')!.textContent).toBe(
      "2 settings files, 2 sources' settings",
    );
    expect(q('[data-testid="restore-missing"]')!.textContent).toContain("Gone (manga, 2 entries)");
    expect(d.textContent).toContain("full access to this PC");
    // only what isn't here yet is offered; what can't be reinstalled is off
    expect(document.body.querySelectorAll("[data-repo]")).toHaveLength(1);
    const gone = q<HTMLInputElement>('[data-extension="eu.kanade.tachiyomi.extension.en.gone"]')!;
    expect(gone.disabled).toBe(true);
    expect(gone.checked).toBe(false);
    expect(q<HTMLInputElement>('[data-testid="mode-merge"]')!.checked).toBe(true);
    expect(q('[data-action="confirm-restore"]')!.textContent!.trim()).toBe("Trust and restore");
  });

  it("restores with what stays checked, and replace when chosen", async () => {
    ops.validateBackup.mockResolvedValue(report());
    await open();
    const repo = q<HTMLInputElement>('[data-repo="https://repo.example/index.min.json"]')!;
    repo.click();
    q<HTMLInputElement>('[data-testid="mode-replace"]')!.click();
    q<HTMLInputElement>('[data-testid="restore-settings"]')!.click();
    await flushPromises();
    q<HTMLButtonElement>('[data-action="confirm-restore"]')!.click();
    await flushPromises();
    expect(ops.restoreBackup).toHaveBeenCalledWith({
      name: NAME,
      mode: "REPLACE",
      library: true,
      settings: false,
      pcSettings: false,
      repos: [],
      certificates: [CERT],
      extensions: ["eu.kanade.tachiyomi.animeextension.en.kestrelanime"],
      matches: [],
    });
    expect(dialog()).toBeNull();
  });

  it("says plain Restore with nothing to trust, and shows a .tachibk's manga", async () => {
    ops.validateBackup.mockResolvedValue(
      report({
        format: "TACHIYOMI",
        createdAt: null,
        anime: 0,
        seasons: 0,
        episodes: 0,
        watchedEpisodes: 0,
        animeHistory: 0,
        animeCategories: 0,
        repos: [],
        certificates: [],
        extensions: [],
        missingSources: [],
      }),
    );
    await open();
    expect(q('[data-testid="restore-tachibk"]')).not.toBeNull();
    expect(q('[data-testid="restore-anime"]')).toBeNull();
    expect(q('[data-testid="restore-trust"]')).toBeNull();
    expect(q('[data-testid="restore-settings"]')).toBeNull();
    expect(q('[data-action="confirm-restore"]')!.textContent!.trim()).toBe("Restore");
  });

  it("shows the anime of an Aniyomi .tachibk", async () => {
    ops.validateBackup.mockResolvedValue(
      report({
        format: "TACHIYOMI",
        createdAt: null,
        repos: [],
        certificates: [],
        extensions: [],
        missingSources: [],
      }),
    );
    await open();
    expect(q('[data-testid="restore-tachibk"]')!.textContent).toContain("Aniyomi backup's anime");
    expect(q('[data-testid="restore-anime"]')).not.toBeNull();
    expect(q('[data-testid="restore-settings"]')).toBeNull();
  });

  describe("a .tachibk's repos and extensions", () => {
    const LINK = "https://backup.example/index.min.json";
    const BAD = "https://bad.example/index.min.json";
    const HERE = "https://here.example/index.pb";

    const source = (id: string, name: string, extra = {}) => ({
      id,
      kind: "MANGA" as const,
      name,
      entries: 2,
      extension: null,
      builtIn: false,
      ...extra,
    });
    const tachibk = () =>
      report({
        format: "TACHIYOMI",
        createdAt: null,
        repos: [
          {
            indexUrl: LINK,
            kind: "MANGA",
            name: "Linked",
            signingKey: KEY,
            added: false,
            isPlainHttp: false,
          },
          {
            indexUrl: BAD,
            kind: "MANGA",
            name: "Changed",
            signingKey: "",
            added: false,
            isPlainHttp: false,
          },
        ],
        certificates: [],
        extensions: [],
        missingSources: [
          source("1", "Harbor Scans"),
          source("2", "Lantern"),
          source("3", "Mill"),
          source("4", "Old Pier"),
          source("6969", "Merged", { builtIn: true }),
        ],
      });
    const match = (pkgName: string, name: string, id: string, repoUrl: string, extra = {}) => ({
      pkgName,
      kind: "MANGA" as const,
      name,
      versionName: "1.4.2",
      repoUrl,
      repoName: "A repo",
      repoAdded: repoUrl === HERE,
      trusted: true,
      sources: [{ id, name, entries: 2 }],
      ...extra,
    });
    const repo = (indexUrl: string, extra = {}) => ({
      indexUrl,
      kind: "MANGA" as const,
      name: indexUrl === HERE ? "Here" : "Linked",
      signingKey: KEY,
      added: indexUrl === HERE,
      error: null,
      extensionsWithoutSources: 0,
      ...extra,
    });
    const found = (): BackupExtensionSearch => ({
      repos: [repo(HERE, { extensionsWithoutSources: 3 }), repo(LINK)],
      matches: [
        match("x.extension.harbor", "Harbor Scans", "1", HERE),
        match("x.extension.lantern", "Lantern", "2", LINK),
      ],
      unmatched: [
        { id: "3", kind: "MANGA", reason: "NOT_LISTED", extension: null },
        { id: "4", kind: "MANGA", reason: "NOT_IN_INSTALLED", extension: "Pier" },
      ],
    });
    const box = (sel: string) => q<HTMLInputElement>(sel)!;
    const click = async (sel: string) => {
      q<HTMLElement>(sel)!.click();
      await flushPromises();
    };

    it("ticks none of the backup's repos and asks for nothing until told to", async () => {
      ops.validateBackup.mockResolvedValue(tachibk());
      await open();
      expect(box(`[data-repo="${LINK}"]`).checked).toBe(false);
      expect(box(`[data-repo="${BAD}"]`).checked).toBe(false);
      expect(ops.findBackupExtensions).not.toHaveBeenCalled();
      expect(q('[data-action="confirm-restore"]')!.textContent!.trim()).toBe("Restore");
      const missing = q('[data-testid="restore-missing"]')!.textContent!;
      expect(missing).toContain("look for its extension below");
      expect(missing).toContain("built into the app the backup came from");
      expect(dialog()!.textContent).toContain("the backup doesn't name its key");

      ops.findBackupExtensions.mockResolvedValue({ repos: [], matches: [], unmatched: [] });
      await click('[data-action="find-extensions"]');
      expect(ops.findBackupExtensions).toHaveBeenLastCalledWith(NAME, []);
      expect(q('[data-testid="restore-found"]')!.textContent).toContain("No extension found");
    });

    it("looks in the ticked repos, ticks only matches from repos added here, and restores the picks", async () => {
      ops.validateBackup.mockResolvedValue(tachibk());
      ops.findBackupExtensions.mockResolvedValue(found());
      await open();
      await click(`[data-repo="${LINK}"]`);
      await click('[data-action="find-extensions"]');
      expect(ops.findBackupExtensions).toHaveBeenCalledWith(NAME, [LINK]);
      expect(q('[data-testid="restore-found"]')!.textContent).toContain("Found 2 extensions");
      expect(box('[data-match="x.extension.harbor"]').checked).toBe(true);
      expect(box('[data-match="x.extension.lantern"]').checked).toBe(false);
      expect(dialog()!.textContent).toContain("Here: 3 of its extensions don't say");
      const missing = q('[data-testid="restore-missing"]')!.textContent!;
      expect(missing).toContain("in Lantern, below");
      expect(missing).toContain("no repo that was searched lists it");
      expect(missing).toContain("Pier is installed, but this version doesn't have it");

      await click('[data-match="x.extension.lantern"]');
      expect(q('[data-action="confirm-restore"]')!.textContent!.trim()).toBe("Trust and restore");
      await click('[data-action="confirm-restore"]');
      expect(ops.restoreBackup).toHaveBeenCalledWith(
        expect.objectContaining({
          repos: [LINK],
          matches: [
            { pkgName: "x.extension.harbor", kind: "MANGA", repoUrl: HERE },
            { pkgName: "x.extension.lantern", kind: "MANGA", repoUrl: LINK },
          ],
        }),
      );
    });

    it("drops a repo's extensions when the repo is unticked", async () => {
      ops.validateBackup.mockResolvedValue(tachibk());
      ops.findBackupExtensions.mockResolvedValue(found());
      await open();
      await click(`[data-repo="${LINK}"]`);
      await click('[data-action="find-extensions"]');
      await click('[data-match="x.extension.lantern"]');
      await click(`[data-repo="${LINK}"]`);
      expect(box('[data-match="x.extension.lantern"]').disabled).toBe(true);
      expect(box('[data-match="x.extension.harbor"]').checked).toBe(true);
      await click('[data-action="confirm-restore"]');
      expect(ops.restoreBackup).toHaveBeenCalledWith(
        expect.objectContaining({
          repos: [],
          matches: [{ pkgName: "x.extension.harbor", kind: "MANGA", repoUrl: HERE }],
        }),
      );
    });

    it("unticks a repo that can't be used, and hides one that is already added", async () => {
      ops.validateBackup.mockResolvedValue(tachibk());
      ops.findBackupExtensions.mockResolvedValue({
        repos: [
          repo(LINK, { added: true }),
          repo(BAD, { signingKey: null, error: "Its signing key is 11... now" }),
        ],
        matches: [],
        unmatched: [],
      });
      await open();
      await click(`[data-repo="${LINK}"]`);
      await click(`[data-repo="${BAD}"]`);
      await click('[data-action="find-extensions"]');
      expect(q(`[data-repo="${LINK}"]`)).toBeNull();
      expect(box(`[data-repo="${BAD}"]`).checked).toBe(false);
      expect(dialog()!.textContent).toContain("Couldn't use it: Its signing key is 11... now");
      await click('[data-action="confirm-restore"]');
      expect(ops.restoreBackup).toHaveBeenCalledWith(expect.objectContaining({ repos: [] }));
    });

    it("keeps a ticked repo when an anime repo added here has the same URL", async () => {
      ops.validateBackup.mockResolvedValue(tachibk());
      ops.findBackupExtensions.mockResolvedValue({
        repos: [repo(LINK, { kind: "ANIME", added: true }), repo(LINK)],
        matches: [match("x.extension.lantern", "Lantern", "2", LINK)],
        unmatched: [],
      });
      await open();
      await click(`[data-repo="${LINK}"]`);
      await click('[data-action="find-extensions"]');
      expect(box(`[data-repo="${LINK}"]`).checked).toBe(true);
      expect(box('[data-match="x.extension.lantern"]').disabled).toBe(false);
    });

    it("says so when the search fails, and still restores", async () => {
      ops.validateBackup.mockResolvedValue(tachibk());
      ops.findBackupExtensions.mockRejectedValue(
        new ApiError({ kind: "graphql", code: "INTERNAL", message: "went wrong" }),
      );
      await open();
      await click('[data-action="find-extensions"]');
      expect(dialog()!.textContent).toContain("Couldn't look for the extensions");
      expect(q<HTMLButtonElement>('[data-action="confirm-restore"]')!.disabled).toBe(false);
    });
  });

  it("says why a file can't be read", async () => {
    ops.validateBackup.mockRejectedValue(
      new ApiError({
        kind: "graphql",
        code: "BAD_REQUEST",
        message: "Not a backup file: it isn't gzipped",
      }),
    );
    await open();
    expect(dialog()!.textContent).toContain("Couldn't read this backup");
    expect(dialog()!.textContent).toContain("it isn't gzipped");
    expect(q<HTMLButtonElement>('[data-action="confirm-restore"]')!.disabled).toBe(true);
  });

  it("takes the backup's programs and folders only when ticked, and says why not to", async () => {
    const line = "mpv (Settings, Player): C:/theirs/mpv.exe";
    ops.validateBackup.mockResolvedValue(report({ pcSettings: [line] }));
    await open();
    const box = q<HTMLInputElement>('[data-testid="restore-pc-settings-box"]')!;
    const text = q('[data-testid="restore-pc-settings"]')!.textContent!;
    expect(box.checked).toBe(false);
    expect(text).toContain("Not recommended");
    expect(text).toContain(line);
    expect(text).toContain("start a program");
    box.click();
    await flushPromises();
    q<HTMLButtonElement>('[data-action="confirm-restore"]')!.click();
    await flushPromises();
    expect(ops.restoreBackup).toHaveBeenCalledWith(expect.objectContaining({ pcSettings: true }));
  });

  it("marks a repo at an http address", async () => {
    const [repo] = report().repos;
    ops.validateBackup.mockResolvedValue(report({ repos: [{ ...repo!, isPlainHttp: true }] }));
    await open();
    expect(q('[data-testid="restore-http"]')!.textContent).toContain("isn't protected");
  });
});
