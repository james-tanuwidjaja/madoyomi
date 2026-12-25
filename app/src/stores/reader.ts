import { defineStore } from "pinia";
import { reactive, ref, watch } from "vue";
import {
  DEFAULT_READER_PREFS,
  parseReaderPrefs,
  type ReaderMode,
  type ReaderPrefs,
} from "../utils/readerSettings";

export { READER_MODES, type ReaderMode } from "../utils/readerSettings";

/** `localStorage` key of the reader's global settings (one JSON object, read field by field). */
export const READER_PREFS_KEY = "madoyomi.reader";

function save(prefs: ReaderPrefs) {
  try {
    localStorage.setItem(READER_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // storage full or disabled: kept for this session
  }
}

function stored(): ReaderPrefs {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(READER_PREFS_KEY) ?? "null");
    const prefs = parseReaderPrefs(raw);
    // The page gap of 0.5.1 and before became a mode of its own, and the detection's switch of 1.0.1 and before a choice
    // of three (parseReaderPrefs): upgraded once, here.
    if (raw && typeof raw === "object" && ("pageGap" in raw || "detectWebtoons" in raw)) {
      save(prefs);
    }
    return prefs;
  } catch {
    return { ...DEFAULT_READER_PREFS };
  }
}

/**
 * The reader's global settings, kept on this device like the theme: the look of the controls, the modes for manga and
 * for webtoons and how webtoons are detected, the default direction (a manga's own mode and direction, in its meta, come first:
 * `useMangaReaderSettings`), the page fit of the paged modes, the strip's width, the background, the preload count
 * and auto-scroll's speed, page timer and next chapter (whether it runs isn't kept).
 * A value that isn't known reads as its default
 * (utils/readerSettings.ts). The double-page "shift by one" stays a switch for the app session: it is about
 * how a chapter's spreads fall, not a preference.
 */
export const useReaderStore = defineStore("reader", () => {
  const prefs = reactive<ReaderPrefs>(stored());
  const shift = ref(false);

  watch(prefs, save, { deep: true, flush: "sync" });

  /** Changes the given settings; values that aren't known are ignored. */
  function set(patch: Partial<ReaderPrefs>) {
    const next = parseReaderPrefs({ ...prefs, ...patch });
    Object.assign(prefs, next);
  }

  function setMode(m: ReaderMode) {
    set({ mode: m });
  }

  function toggleShift() {
    shift.value = !shift.value;
  }

  /** Every global setting back to its default. */
  function reset() {
    Object.assign(prefs, DEFAULT_READER_PREFS);
  }

  return { prefs, shift, set, setMode, toggleShift, reset };
});
