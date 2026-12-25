import { defineStore } from "pinia";
import { ref } from "vue";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { playbackControl } from "../api/operations";
import { usePlaybackStore } from "./playback";

/** The shell's events (src-tauri/src/background.rs): the first close asks, and the window went to the tray. */
export const CLOSE_ASKED_EVENT = "close-asked";
export const WINDOW_HIDDEN_EVENT = "window-hidden";

/** Mirrors `BackgroundSettings`. */
export interface BackgroundSettings {
  keepRunning: boolean;
  /** Whether Madoyomi starts with Windows, in the tray; null when this build isn't installed. */
  startWithWindows: boolean | null;
}

/** Mirrors `CloseAnswer`. */
export type CloseAnswer = "quit" | "background" | "cancel";

/**
 * "Keep running in the background": closing the window hides it to the system tray. "Start with Windows": Madoyomi
 * opens there at sign-in. The shell does both and keeps the settings; here is the question at the first close (CloseDialog), the switches in Settings, and what has to stop when
 * nobody sees the window.
 */
export const useBackgroundStore = defineStore("background", () => {
  /** Null until {@link loadSettings}, and in a plain browser. */
  const settings = ref<BackgroundSettings | null>(null);
  /** Whether the question at the first close is open. */
  const asking = ref(false);

  async function start() {
    if (!isTauri()) return;
    await Promise.all([
      listen(CLOSE_ASKED_EVENT, () => (asking.value = true)),
      listen(WINDOW_HIDDEN_EVENT, pauseEpisode),
    ]).catch((e: unknown) => console.warn("background: no window events", e));
  }

  /** An episode in the Madoyomi window; one in a window of its own plays on. */
  function pauseEpisode() {
    const { session } = usePlaybackStore();
    if (session?.window !== "APP" || session.paused) return;
    playbackControl(session.id, { pause: true }).catch(() => null);
  }

  async function loadSettings() {
    try {
      settings.value = (await invoke<BackgroundSettings | null>("get_background_settings")) ?? null;
    } catch (e) {
      console.error("get_background_settings failed:", e);
    }
  }

  async function setKeepRunning(on: boolean) {
    settings.value = await invoke<BackgroundSettings>("set_keep_running", { on });
  }

  async function setStartWithWindows(on: boolean) {
    settings.value = await invoke<BackgroundSettings>("set_start_with_windows", { on });
  }

  async function answer(value: CloseAnswer) {
    asking.value = false;
    await invoke("answer_close", { answer: value });
    if (settings.value && value === "background") await loadSettings();
  }

  return { settings, asking, start, loadSettings, setKeepRunning, setStartWithWindows, answer };
});
