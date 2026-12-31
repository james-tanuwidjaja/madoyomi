// The user guide's content screenshots (docs/public/screenshots/<name>.png), in the order the guide uses them.
//
// - path: the app route; ready: what to wait for (default: the page's <main>).
// - storage: localStorage before the app loads; state: the mock backend's switches (mock-server.mjs);
//   status: the backend status the shell reports (tauri-shim.mjs); update: the app update check's outcome.
// - setup(page): clicks and typing before the shot.
// - element: shoot only this element; clip(page): shoot this rectangle.

import { NOW } from "./mock-data.mjs";
import { PLACEHOLDER_URL, videoFrameUrl } from "./shot-helpers.mjs";

const anime = { "madoyomi.kind": "anime" };
const manga = { "madoyomi.kind": "manga" };
const reader = (mode, look = "over") => ({
  ...manga,
  "madoyomi.reader": JSON.stringify({ mode, look }),
});
/** The reader's controls show while the mouse moves. */
const showControls = async (page) => {
  await page.mouse.move(640, 300);
  await page.mouse.move(660, 330);
};

/** Two colour themes of the user's own (app/src/utils/customTheme.ts). */
const ownThemes = {
  "madoyomi.customThemes": JSON.stringify(
    [
      ["Late summer", "#ff8a5c", "#241a14"],
      ["Matcha", "#8fd14f", "#152016"],
    ].map(([name, accent, background], i) => ({
      id: `custom-${i + 1}`,
      name,
      advanced: false,
      colors: { accent, background },
      modes: null,
    })),
  ),
};
const editTheme = async (page) => {
  // A clock that runs: with a fixed one Vue skips the menu's own click handler, and it stays open
  await page.clock.setSystemTime(NOW);
  await page.locator("[data-own-theme=custom-1] .own-menu button").click();
  await page.locator("[data-action=edit-theme]").click();
  await page.locator("[data-testid=theme-editor]").waitFor();
};

/** Settings from its section buttons down to the end of the open section, whose page fits TALL. */
const settingsSection = (id) => (page) =>
  page.evaluate((id) => {
    const tabs = document.querySelector("[data-testid=settings-sections]").getBoundingClientRect();
    const box = document
      .querySelector(`section[aria-labelledby="settings-${id}"]`)
      .getBoundingClientRect();
    const left = box.left - 20;
    const top = tabs.top - 20;
    return { x: left, y: top, width: box.width + 40, height: box.bottom + 20 - top };
  }, id);
const TALL = { width: 1280, height: 1800 };

const clickText = (page, text, role = "button") =>
  page.getByRole(role, { name: text, exact: true }).first().click();

export const shots = [
  // Welcome, Install
  {
    name: "library-anime",
    path: "/library",
    storage: { ...anime, "madoyomi.libraryCategory": "" },
  },
  {
    name: "library-filters",
    path: "/library",
    storage: {
      ...anime,
      "madoyomi.libraryCategory": "",
      "madoyomi.libraryFilters": JSON.stringify({
        anime: { unread: true, downloaded: false, started: true },
      }),
    },
    setup: async (page) => {
      await page.click("[data-action=library-filters]");
      await page.waitForSelector("[data-testid=library-filters]");
    },
  },
  {
    name: "first-launch-starting",
    path: "/library",
    storage: anime,
    status: { state: "starting", elapsedMs: 6000, baseUrl: null },
    ready: "text=Starting the backend",
  },
  {
    name: "first-launch",
    path: "/library",
    storage: anime,
    state: { empty: true },
    ready: "[data-testid=library-empty]",
  },

  // Add a repo
  {
    name: "extensions-empty",
    path: "/extensions",
    storage: anime,
    state: { empty: true },
    ready: "[data-testid=extensions-empty]",
  },
  {
    name: "repos-add",
    path: "/repos",
    storage: anime,
    state: { empty: true },
    ready: "[data-testid=repo-url]",
    setup: (page) => page.fill("[data-testid=repo-url]", PLACEHOLDER_URL),
  },
  {
    name: "repos-added",
    path: "/repos",
    storage: anime,
    state: { empty: true },
    ready: "[data-testid=repo-url]",
    setup: async (page) => {
      await page.fill("[data-testid=repo-url]", PLACEHOLDER_URL);
      await page.click("[data-action=add-repo]");
      await page.waitForSelector("[data-testid=repo-added]");
      await page.waitForSelector("[data-testid=repo-row]");
    },
  },

  // Extensions
  {
    name: "extensions-available",
    path: "/extensions",
    storage: anime,
    ready: "[data-testid=extension-list]",
  },
  {
    name: "extension-question",
    path: "/extensions",
    storage: anime,
    state: { unusual: true },
    ready: "[data-testid=extension-list]",
    element: "[data-testid=risk-dialog]",
    setup: async (page) => {
      await clickText(page, "Install");
      await page.waitForSelector("[data-testid=risk-dialog]");
    },
  },
  {
    name: "extensions-installed",
    path: "/extensions",
    storage: anime,
    ready: "[data-testid=extension-list]",
    setup: (page) => page.click("[data-tab=installed]"),
  },
  {
    name: "trust-dialog",
    path: "/extensions",
    storage: anime,
    ready: "[data-testid=extension-list]",
    setup: async (page) => {
      await page.click("[data-tab=installed]");
      await clickText(page, "Trust\u2026");
      await page.waitForSelector("[data-testid=trust-dialog]");
    },
  },

  // Browse and library
  { name: "browse", path: "/browse", storage: anime },
  {
    name: "global-search-anime",
    path: "/browse/search?q=ar",
    storage: anime,
    ready: "[data-testid=search-row]",
    // every row filled in
    setup: (page) =>
      page.waitForFunction(
        () =>
          document.querySelectorAll("[data-testid=search-row]").length === 3 &&
          !document.querySelector("[data-testid=search-row][data-state=loading]"),
      ),
  },
  { name: "source", path: "/browse/1001", storage: anime, ready: "[data-testid=results]" },
  {
    name: "source-filters",
    path: "/browse/1001",
    storage: anime,
    ready: "[data-testid=results]",
    setup: async (page) => {
      await clickText(page, "Filters");
      await page.getByRole("dialog").waitFor();
      // The genres group, open
      await page
        .getByRole("dialog")
        .getByText("Genres")
        .first()
        .click()
        .catch(() => {});
    },
  },
  { name: "details-add", path: "/anime/14", ready: "text=Add to library" },
  {
    name: "library-categories",
    path: "/library",
    storage: anime,
    setup: async (page) => {
      await page.click("[data-action=library-more]");
      await page.click("[data-action=manage-categories]");
      await page.getByRole("dialog").waitFor();
    },
  },
  {
    name: "category-picker",
    path: "/anime/1",
    setup: async (page) => {
      await page
        .getByRole("button", { name: /^Categories/ })
        .first()
        .click();
      await page.getByRole("dialog").waitFor();
    },
  },
  {
    name: "migrate-search",
    path: "/anime/1/migrate",
    storage: anime,
    ready: "[data-testid=migrate-search-row][data-state=results]",
  },
  {
    name: "migrate-dialog",
    path: "/anime/1/migrate",
    storage: anime,
    ready: "[data-testid=migrate-search-row][data-state=results]",
    setup: async (page) => {
      await page
        .locator("[data-testid=migrate-search-row] [data-testid=media-card]")
        .first()
        .click();
      await page.getByRole("dialog").waitFor();
    },
  },
  {
    name: "migrate-sources",
    path: "/browse/migrate",
    storage: anime,
    ready: "[data-testid=migrate-source-row]",
  },
  {
    name: "migrate-review",
    path: "/browse/migrate/1001",
    storage: anime,
    ready: "[data-action=find-matches]",
    // every title searched
    setup: async (page) => {
      await page.locator("[data-action=find-matches]").click();
      await page.waitForFunction(
        () =>
          document.querySelectorAll("[data-testid=migrate-review-row]").length > 0 &&
          !document.querySelector(
            "[data-testid=migrate-review-row][data-state=searching], [data-testid=migrate-review-row][data-state=waiting]",
          ),
      );
    },
  },
  {
    name: "source-settings",
    path: "/settings/source/1001",
    storage: anime,
    ready: "text=Preferred quality",
  },

  // Reading manga
  { name: "manga-details", path: "/manga/101", storage: manga },
  {
    name: "reader-single",
    path: "/manga/101/read/10110",
    storage: reader("paged"),
    ready: "img",
    setup: showControls,
  },
  {
    name: "reader-classic",
    path: "/manga/101/read/10110",
    storage: reader("paged", "classic"),
    ready: "img",
    setup: showControls,
  },
  {
    name: "reader-double",
    path: "/manga/101/read/10110",
    storage: reader("double"),
    ready: "img",
    setup: showControls,
  },
  {
    name: "reader-webtoon",
    path: "/manga/101/read/10110",
    storage: reader("webtoon"),
    ready: "img",
    setup: showControls,
  },
  {
    name: "reader-chapter-end",
    path: "/manga/101/read/10110",
    storage: reader("paged"),
    ready: "img",
    setup: async (page) => {
      await page.keyboard.press("End");
      await page.waitForTimeout(300);
      await page.keyboard.press("PageDown");
      await page.getByText(/^Finished:/).waitFor();
    },
  },
  {
    name: "reader-settings",
    path: "/manga/101/read/10110",
    storage: reader("paged"),
    ready: "img",
    setup: async (page) => {
      await page.locator("[data-action=settings]").click();
      await page.getByRole("dialog").waitFor();
    },
  },

  // Watching anime
  {
    name: "settings-player",
    path: "/settings#settings-player",
    viewport: TALL,
    storage: anime,
    ready: "section[aria-labelledby=settings-player]",
    clip: settingsSection("player"),
  },
  {
    name: "video-picker",
    path: "/anime/1",
    setup: async (page) => {
      await page.getByRole("button", { name: "Play Episode 5", exact: true }).click();
      await page.waitForSelector("[data-testid=video-picker]");
      await page.getByText("You stopped at").waitFor();
    },
  },
  {
    name: "player",
    path: "/anime/1/watch",
    state: { playing: "APP" },
    ready: "body",
    setup: async (page, { backendUrl }) => {
      await page.addStyleTag({ content: videoFrameCss(backendUrl) });
      await page.mouse.move(640, 400);
      await page.mouse.move(660, 420);
    },
    settle: 600,
  },
  {
    name: "player-subtitles",
    path: "/anime/1/watch",
    state: { playing: "APP" },
    ready: "body",
    setup: async (page, { backendUrl }) => {
      await page.addStyleTag({ content: videoFrameCss(backendUrl) });
      await page.mouse.move(640, 400);
      await page.getByRole("button", { name: "Subtitles", exact: true }).click();
    },
    settle: 600,
  },
  {
    name: "player-classic",
    path: "/anime/1/watch",
    storage: { ...anime, "madoyomi.playerLook": "classic" },
    state: { playing: "APP" },
    ready: "body",
    setup: async (page, { backendUrl }) => {
      await page.addStyleTag({ content: videoFrameCss(backendUrl) });
      await page.mouse.move(640, 400);
    },
    settle: 600,
  },
  {
    name: "settings-shortcuts",
    path: "/settings#settings-shortcuts",
    storage: anime,
    ready: "section[aria-labelledby=settings-shortcuts]",
    // one key being set, to show what that looks like
    setup: async (page) => {
      await page.locator("[data-shortcut=back5] .key").first().click();
      await page.keyboard.press("j");
      await page.getByTestId("shortcut-hint").waitFor();
    },
  },
  {
    name: "settings-local-videos",
    path: "/settings#settings-local-videos",
    viewport: TALL,
    storage: anime,
    ready: "[data-testid=video-folder]",
    clip: settingsSection("local-videos"),
  },
  {
    name: "library-local-videos",
    path: "/library",
    state: { localVideos: true },
    storage: { ...anime, "madoyomi.libraryCategory": JSON.stringify({ anime: 4, manga: null }) },
    ready: "[data-testid=media-card]",
  },
  {
    name: "local-videos",
    path: "/browse/1883143175514989321",
    storage: anime,
    ready: "[data-testid=results]",
  },

  // Downloads
  {
    name: "details-downloads",
    path: "/anime/1",
    setup: (page) => page.getByText("Episode 6", { exact: true }).scrollIntoViewIfNeeded(),
  },
  { name: "downloads", path: "/downloads", storage: anime },
  {
    name: "settings-downloads",
    path: "/settings#settings-downloads",
    viewport: TALL,
    storage: anime,
    ready: "section[aria-labelledby=settings-downloads]",
    clip: settingsSection("downloads"),
  },

  // Updates and history
  { name: "library-update", path: "/library", storage: anime, state: { updating: true } },
  {
    name: "settings-updates",
    path: "/settings#settings-updates",
    viewport: TALL,
    storage: anime,
    ready: "section[aria-labelledby=settings-updates]",
    clip: settingsSection("updates"),
  },
  { name: "updates", path: "/updates", storage: anime },
  { name: "history", path: "/history", storage: anime },

  // Backups
  {
    name: "settings-backup",
    path: "/settings#settings-backup",
    viewport: TALL,
    storage: anime,
    ready: "section[aria-labelledby=settings-backup]",
    clip: settingsSection("backup"),
  },
  {
    name: "backup-restore",
    path: "/settings#settings-backup",
    storage: anime,
    ready: "section[aria-labelledby=settings-backup]",
    setup: async (page) => {
      await page.getByRole("button", { name: "Restore\u2026", exact: true }).first().click();
      await page.getByText("Restore this backup?").waitFor();
      await page
        .getByText("Reading the backup")
        .waitFor({ state: "detached" })
        .catch(() => {});
    },
  },

  {
    name: "backup-extensions",
    path: "/settings#settings-backup",
    storage: anime,
    state: { tachibk: true },
    viewport: { width: 1280, height: 1240 },
    ready: "section[aria-labelledby=settings-backup]",
    setup: async (page) => {
      await page.getByRole("button", { name: "Restore\u2026", exact: true }).first().click();
      await page.getByRole("checkbox", { name: "Sample Manga Repo" }).check();
      await page.getByRole("button", { name: "Find extensions" }).click();
      await page.getByRole("checkbox", { name: "Test Comics" }).check();
    },
    clip: (page) => page.getByTestId("restore-dialog").boundingBox(),
  },

  // App updates and data
  {
    name: "settings-general",
    path: "/settings#settings-general",
    viewport: TALL,
    storage: { ...anime, ...ownThemes },
    ready: "section[aria-labelledby=settings-general]",
    clip: settingsSection("general"),
  },
  {
    name: "theme-editor",
    path: "/settings#settings-general",
    storage: { ...anime, ...ownThemes },
    ready: "[data-own-theme=custom-1]",
    setup: editTheme,
  },
  {
    name: "theme-editor-advanced",
    path: "/settings#settings-general",
    viewport: { width: 1280, height: 1150 },
    storage: { ...anime, ...ownThemes },
    ready: "[data-own-theme=custom-1]",
    element: "[data-testid=theme-editor]",
    setup: async (page) => {
      await editTheme(page);
      await page.locator("[data-level=advanced]").click();
      await page.locator("[data-part=sidebar] .hex").fill("#3b1f1a");
      await page.locator("[data-testid=theme-split]").click();
    },
  },
  {
    name: "app-update",
    path: "/library",
    storage: anime,
    update: {
      result: "available",
      update: {
        version: "1.1.0",
        currentVersion: "1.0.0",
        notes:
          "- Library updates can skip a category.\n- The reader remembers the zoom of each chapter.\n- Downloads resume after the PC wakes from sleep.",
        date: "2026-11-27T12:00:00Z",
        canInstall: true,
      },
    },
    setup: (page) => page.getByText("Madoyomi 1.1.0 is out").waitFor(),
  },
  {
    name: "close-question",
    path: "/library",
    storage: anime,
    setup: async (page) => {
      await page.evaluate(() => window.__shellEvent("close-asked"));
      await page.locator("[data-testid=close-dialog]").waitFor();
    },
  },
  {
    name: "changelog",
    path: "/library",
    storage: anime,
    setup: async (page) => {
      await page.locator(".rail [data-action=show-changelog]").click();
      await page.locator("[data-testid=changelog-dialog]").waitFor();
    },
  },
  {
    name: "new-features",
    path: "/library",
    storage: { ...anime, "madoyomi.newFeatures": "{}" },
    setup: async (page) => {
      await page.locator("[data-action=show-new-features]").click();
      await page.locator("[data-testid=new-features]").waitFor();
    },
  },
  {
    name: "new-feature-shown",
    path: "/library",
    storage: { ...anime, "madoyomi.newFeatures": "{}" },
    setup: async (page) => {
      await page.locator("[data-action=show-new-features]").click();
      await page.locator("[data-new-feature=keep-running]").click();
      await page.locator(".feature-glow").waitFor();
    },
  },
  {
    name: "go-back",
    path: "/settings#settings-general",
    viewport: TALL,
    storage: anime,
    ready: "[data-testid=old-design-row]",
    element: "[data-testid=go-back-dialog]",
    setup: async (page) => {
      await page.locator("[data-testid=old-design-row] [data-action=ask-go-back]").click();
      await page.locator("[data-testid=go-back-dialog]").waitFor();
    },
  },
  {
    name: "new-design-notice",
    path: "/library",
    storage: { ...anime, "madoyomi.lastVersion": "0.6.0" },
    element: "[data-testid=new-design]",
    ready: "[data-testid=new-design]",
  },
  {
    name: "settings-backend",
    path: "/settings#settings-backend",
    viewport: TALL,
    storage: anime,
    ready: "section[aria-labelledby=settings-backend]",
    clip: settingsSection("backend"),
  },

  // Troubleshooting
  {
    name: "backend-failed",
    path: "/library",
    storage: anime,
    status: {
      state: "failed",
      attempt: 3,
      baseUrl: null,
      error: "The backend exited with code 1 before it was ready",
      exitCode: 1,
    },
    ready: "text=The backend could not start",
  },
];

/** The "video" under the in-window player: mpv draws there in the app; here a still frame does. */
function videoFrameCss(backendUrl) {
  return `[data-testid=player-picture] { background: #000 url("${videoFrameUrl(backendUrl)}") center / cover no-repeat; }`;
}
