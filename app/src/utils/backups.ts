import type {
  BackupExtensionMatch,
  BackupExtensionSearch,
  BackupFile,
  BackupReport,
  BackupSourceReport,
  RestoreStatus,
  RestoreStep,
} from "../api/types";
import { formatBytes } from "./downloads";
import { clockTime } from "./updates";

/* Settings → Backup's wording and the restore dialog's defaults. */

/** The schedule's choices: off (the default), daily, weekly. */
export const BACKUP_INTERVALS = [
  { value: 0, label: "Off" },
  { value: 24, label: "Every day" },
  { value: 168, label: "Every week" },
] as const;

/** How many scheduled backups to keep. */
export const BACKUP_KEEP = [1, 3, 5, 7, 10, 14, 30] as const;

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** A backup file's line under its name: "Nov 16, 9:05 PM · 84 KB · Scheduled". */
export function backupFileText(file: BackupFile, now: Date = new Date()): string {
  const parts = [clockTime(file.modifiedAt, now), formatBytes(file.size)];
  // a .tachibk is neither (Suwayomi's own schedule made the ones in a data dir; the live check)
  if (file.format === "TACHIYOMI") parts.push("Mihon/Aniyomi backup");
  else parts.push(file.automatic ? "Scheduled" : "Manual");
  return parts.join(" · ");
}

/** The anime line of a report: "5 entries (1 season), 120 episodes (40 watched), 12 in history, 4 categories". */
export function animeSummary(r: BackupReport): string {
  const entries =
    plural(r.anime, "entry", "entries") +
    (r.seasons > 0 ? ` (${plural(r.seasons, "season")})` : "");
  return [
    entries,
    `${plural(r.episodes, "episode")} (${r.watchedEpisodes} watched)`,
    `${r.animeHistory} in history`,
    plural(r.animeCategories, "category", "categories"),
  ].join(", ");
}

/** The manga line of a report: "7 entries, 930 chapters (12 read), 9 in history, 2 categories". */
export function mangaSummary(r: BackupReport): string {
  return [
    plural(r.manga, "entry", "entries"),
    `${plural(r.chapters, "chapter")} (${r.readChapters} read)`,
    `${r.mangaHistory} in history`,
    plural(r.mangaCategories, "category", "categories"),
  ].join(", ");
}

/** The settings line of a report: "1 settings file, 3 sources' settings" (the exit run: it said "1 settings files"). */
export function settingsSummary(r: BackupReport): string {
  return [
    plural(r.settingsFiles.length, "settings file"),
    plural(r.sourcePreferences, "source's settings", "sources' settings"),
  ].join(", ");
}

/**
 * What the trust prompt starts with: the repos not added, the certificates not trusted, the extensions to reinstall.
 * Nothing for a `.tachibk`: its repos are only links in a file, and may come from someone else.
 */
export function restoreDefaults(r: BackupReport): {
  repos: string[];
  certificates: string[];
  extensions: string[];
} {
  if (r.format === "TACHIYOMI") return { repos: [], certificates: [], extensions: [] };
  return {
    repos: r.repos.filter((x) => !x.added).map((x) => x.indexUrl),
    certificates: r.certificates.filter((x) => !x.trusted).map((x) => x.hash),
    extensions: r.extensions.filter((x) => !x.installed && x.inRepo).map((x) => x.pkgName),
  };
}

/** A match's key in the dialog. */
export const matchKey = (m: Pick<BackupExtensionMatch, "kind" | "pkgName">) =>
  `${m.kind}:${m.pkgName}`;

/** The matches that start ticked: those from repos the user had added before, never those from the backup's repos. */
export const matchDefaults = (s: BackupExtensionSearch): string[] =>
  s.matches.filter((m) => m.repoAdded).map(matchKey);

const entriesText = (n: number) => plural(n, "entry", "entries");

/** What a match is for: "For Harbor Scans (12 entries), Harbor Scans ES (1 entry)". */
export const matchSourcesText = (m: BackupExtensionMatch): string =>
  `For ${m.sources.map((s) => `${s.name || `source ${s.id}`} (${entriesText(s.entries)})`).join(", ")}`;

/** What happens to a source that isn't installed, before (`search` null) and after looking for its extension. */
export function missingSourceText(
  s: BackupSourceReport,
  search: BackupExtensionSearch | null,
  canSearch: boolean,
): string {
  if (s.extension) return "comes back with its extension below";
  if (s.builtIn) return "built into the app the backup came from, so no extension has it";
  const later = "the entries come back and open once you install one";
  if (!canSearch) return `no extension in the backup provides it; ${later}`;
  if (!search) return "look for its extension below";
  const match = search.matches.find(
    (m) => m.kind === s.kind && m.sources.some((x) => x.id === s.id),
  );
  if (match) return `in ${match.name}, below`;
  const left = search.unmatched.find((u) => u.kind === s.kind && u.id === s.id);
  if (left?.reason === "NOT_IN_INSTALLED") {
    return `${left.extension ?? "its extension"} is installed, but this version doesn't have it: check for an update`;
  }
  return `no repo that was searched lists it; ${later}`;
}

const STEP_TEXT: Record<RestoreStep, string> = {
  SETTINGS: "Restoring the settings",
  REPOS: "Adding the repos",
  CERTIFICATES: "Trusting the certificates",
  EXTENSIONS: "Installing the extensions",
  SOURCE_PREFERENCES: "Restoring the source settings",
  CATEGORIES: "Restoring the categories",
  ANIME: "Restoring the anime",
  MANGA: "Restoring the manga",
};

/** The status line: "Restoring the anime: 2 of 5, Lumen Drift", "Restored", "The restore failed". */
export function restoreStatusText(s: RestoreStatus): string {
  if (s.state === "SUCCESS") {
    return s.problems.length > 0
      ? `Restored, with ${plural(s.problems.length, "problem")}`
      : "Restored";
  }
  if (s.state === "FAILURE") return "The restore failed";
  if (s.state !== "RUNNING") return "";
  if (!s.step) return "Starting the restore…";
  const count = s.total > 0 ? `: ${s.current} of ${s.total}` : "";
  const title = s.title ? `, ${s.title}` : "";
  return `${STEP_TEXT[s.step]}${count}${title}`;
}

/** A hash shortened for a line ("ab12cd34…"); the full one is in the title. */
export const shortHash = (hash: string) => (hash.length > 16 ? `${hash.slice(0, 16)}…` : hash);
