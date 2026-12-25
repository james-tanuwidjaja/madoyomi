import { defineStore } from "pinia";
import { computed, ref } from "vue";
import { getVersion } from "@tauri-apps/api/app";
import { invoke, isTauri } from "@tauri-apps/api/core";
// The repo's own file, put into the app when it's built: it needs no internet and is always this version's
import changelog from "../../../CHANGELOG.md?raw";
import { changelogReleases, isNewer, releasesFrom } from "../utils/changelog";
import { USER_GUIDE_URL } from "../utils/userGuide";
import { useNewFeaturesStore } from "./newFeatures";

/** `localStorage` key of the version that ran last, which tells an update from any other start. */
export const LAST_VERSION_KEY = "madoyomi.lastVersion";

/** The version that brought the new design, and the last one before it, which every version can go back to. */
export const NEW_DESIGN_VERSION = "1.0.0";
export const OLD_VERSION = "0.6.0";
/** The user guide's page about the new design. */
export const NEW_DESIGN_URL = `${USER_GUIDE_URL}guide/new-design`;
/**
 * Where users say what they don't like about the new design: GitHub's form for a new discussion, opened in the
 * browser. Nothing is sent until they post it there.
 */
export const DESIGN_FEEDBACK_URL =
  "https://github.com/james-tanuwidjaja/madoyomi/discussions/new?category=ideas&title=New%20design%3A%20";

function kept(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** The version that ran last. "0.0.0" for one before 1.0.0, which only left its data, and null on a new install. */
async function lastVersion(): Promise<string | null> {
  const last = kept(LAST_VERSION_KEY);
  if (last) return last;
  try {
    return (await invoke<boolean>("had_data")) ? "0.0.0" : null;
  } catch {
    return null;
  }
}

/**
 * Madoyomi's version and its changelog, which a click on the version opens (VersionButton, ChangelogDialog). It also
 * tells an update from any other start: once after one, the notification with the new features opens (NewFeatures), or,
 * coming from the old design, the dialog with the notice about the new one.
 */
export const useChangelogStore = defineStore("changelog", () => {
  /** Null in a plain browser (`pnpm dev`), and until the shell has answered. */
  const version = ref<string | null>(null);
  const open = ref(false);
  /** Whether the dialog opened by itself, after an update. */
  const updated = ref(false);
  /** Whether the dialog has the notice about the new design: until Madoyomi closes, after an update from before it. */
  const newDesign = ref(false);

  const all = changelogReleases(changelog);
  const releases = computed(() => releasesFrom(all, version.value));

  async function start() {
    if (!isTauri()) return;
    try {
      version.value = (await getVersion()) || null;
    } catch {
      version.value = null;
    }
    const now = version.value;
    if (!now) return;
    const previous = await lastVersion();
    try {
      localStorage.setItem(LAST_VERSION_KEY, now);
    } catch {
      // storage full or disabled: without the mark, What's new would come back at every start
      return;
    }
    const isUpdate =
      previous !== null && isNewer(now, previous) && all.some((r) => r.version === now);
    newDesign.value = isUpdate && isNewer(NEW_DESIGN_VERSION, previous);
    if (newDesign.value) {
      updated.value = true;
      open.value = true;
    }
    useNewFeaturesStore().start(
      previous === null ? "install" : isUpdate && !newDesign.value ? "update" : "nothing",
    );
  }

  function show() {
    updated.value = false;
    open.value = true;
  }

  return { version, open, updated, newDesign, releases, start, show };
});
