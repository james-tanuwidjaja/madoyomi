/** The user guide site (docs/), which Help opens in the browser. */
export const USER_GUIDE_URL = "https://james-tanuwidjaja.github.io/madoyomi/";

/** The guide's page (and heading) about each of the app's pages, by route name. */
const PAGES: Record<string, string> = {
  library: "browse-and-library#your-library",
  updates: "updates-and-history#the-updates-page",
  history: "updates-and-history#history",
  browse: "browse-and-library",
  "global-search": "browse-and-library#search-all-sources",
  source: "browse-and-library",
  migrate: "browse-and-library#move-a-title-to-another-source",
  "migrate-source": "browse-and-library#several-titles-at-once",
  "anime-migrate": "browse-and-library#one-title",
  "manga-migrate": "browse-and-library#one-title",
  anime: "watching-anime#play-an-episode",
  manga: "reading-manga#open-a-chapter",
  extensions: "extensions",
  repos: "add-a-repo",
  downloads: "downloads#the-downloads-page",
  settings: "app-updates-and-data",
  "source-settings": "browse-and-library#source-settings",
};

/** The same for the sections of Settings, by the section's id. */
const SETTINGS: Record<string, string> = {
  "settings-general": "app-updates-and-data",
  "settings-updates": "updates-and-history#on-a-schedule",
  "settings-downloads": "downloads#download-settings",
  "settings-local-videos": "watching-anime#your-own-videos",
  "settings-backup": "backups",
  "settings-player": "watching-anime#player-settings",
  "settings-reader": "reading-manga#reader-settings",
  "settings-shortcuts": "watching-anime#keyboard-shortcuts",
  "settings-backend": "troubleshooting",
  "settings-sources": "browse-and-library#source-settings",
};

/** Every guide page and heading Help can open, for the test that they exist. */
export const GUIDE_TARGETS: readonly string[] = [
  ...Object.values(PAGES),
  ...Object.values(SETTINGS),
];

/** The guide's URL for a page of the app: about that page, else the guide's list of pages. */
export function userGuideUrl(route: { name?: unknown; hash?: string }): string {
  const section = route.name === "settings" ? SETTINGS[(route.hash ?? "").slice(1)] : undefined;
  const page = section ?? PAGES[String(route.name)];
  return `${USER_GUIDE_URL}guide${page ? `/${page}` : ""}`;
}
