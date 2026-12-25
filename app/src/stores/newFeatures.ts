import { defineStore } from "pinia";
import { computed, ref } from "vue";
import { NEW_FEATURES, type NewFeatureId } from "../utils/newFeatures";

/** `localStorage` key of the new features this PC has seen, as {@link SeenFeatures}. */
export const SEEN_FEATURES_KEY = "madoyomi.newFeatures";

interface SeenFeatures {
  /** Clicked in the notification: its dot is gone. */
  opened: string[];
  /** Was on screen where it lives: its New badge is gone the next time. */
  shown: string[];
}

/** Where a click led is given up after this long, when what should glow never came on screen. */
const TARGET_MS = 5000;

function read(): SeenFeatures {
  const ids = (v: unknown) =>
    Array.isArray(v) ? v.filter((id): id is string => typeof id === "string") : [];
  try {
    const kept = JSON.parse(localStorage.getItem(SEEN_FEATURES_KEY) ?? "null") as unknown;
    const { opened, shown } = (kept ?? {}) as Partial<Record<keyof SeenFeatures, unknown>>;
    return { opened: ids(opened), shown: ids(shown) };
  } catch {
    return { opened: [], shown: [] };
  }
}

/**
 * The new features (utils/newFeatures.ts) this PC hasn't seen: the notification that lists them after an update
 * (NewFeatures.vue), the indicator in the rail while one wasn't clicked, the New badge where each one is
 * (NewBadge.vue), and which one was just clicked, to glow there. All of it only in the shell, once
 * {@link useChangelogStore} has told an update from a new install, where nothing is new.
 */
export const useNewFeaturesStore = defineStore("newFeatures", () => {
  const ready = ref(false);
  const seen = ref(read());
  /** Whether the notification is open. */
  const open = ref(false);
  /** Whether it opened by itself, after an update. */
  const updated = ref(false);
  /** The feature that was clicked, until it glows. */
  const target = ref<NewFeatureId | null>(null);
  let giveUp: ReturnType<typeof setTimeout> | undefined;

  /** The ones not clicked yet. */
  const unopened = computed(() =>
    ready.value ? NEW_FEATURES.filter((f) => !seen.value.opened.includes(f.id)) : [],
  );
  /** The ones that weren't on screen yet. */
  const unshown = computed(() =>
    ready.value ? NEW_FEATURES.filter((f) => !seen.value.shown.includes(f.id)) : [],
  );
  const isUnopened = (id: NewFeatureId) => unopened.value.some((f) => f.id === id);
  const isUnshown = (id: NewFeatureId) => unshown.value.some((f) => f.id === id);

  function keep(change: Partial<SeenFeatures>) {
    seen.value = { ...seen.value, ...change };
    try {
      localStorage.setItem(SEEN_FEATURES_KEY, JSON.stringify(seen.value));
    } catch {
      // storage full or disabled: they are new again at the next start
    }
  }

  const allIds = () => NEW_FEATURES.map((f) => f.id);

  /** Once the app knows how it started. An update opens the notification; on a new install nothing is new. */
  function start(after: "install" | "update" | "nothing") {
    ready.value = true;
    if (after === "install") seeAll();
    if (after !== "update") return;
    updated.value = true;
    open.value = true;
  }

  /** The user clicked it in the notification. */
  function markOpened(id: NewFeatureId) {
    if (isUnopened(id)) keep({ opened: [...seen.value.opened, id] });
  }

  /** It's on screen where it lives. */
  function markShown(id: NewFeatureId) {
    if (isUnshown(id)) keep({ shown: [...seen.value.shown, id] });
  }

  /** "Mark all as seen": no dots and no badges. */
  function seeAll() {
    keep({ opened: allIds(), shown: allIds() });
  }

  /** What was clicked glows as soon as it's on screen. */
  function aim(id: NewFeatureId) {
    clearTimeout(giveUp);
    target.value = id;
    giveUp = setTimeout(() => (target.value = null), TARGET_MS);
  }

  function arrived() {
    clearTimeout(giveUp);
    target.value = null;
  }

  /** The rail's indicator opens the notification again, and closes it. */
  function toggle() {
    updated.value = false;
    open.value = !open.value;
  }

  return {
    open,
    updated,
    target,
    unopened,
    unshown,
    isUnshown,
    start,
    markOpened,
    markShown,
    seeAll,
    aim,
    arrived,
    toggle,
  };
});
