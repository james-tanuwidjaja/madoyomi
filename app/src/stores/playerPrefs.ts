import { defineStore } from "pinia";
import { ref, watch } from "vue";
import { PLAYER_LOOKS, type PlayerLook } from "../utils/player";

/** `localStorage` key of "auto-play the next episode" (`"true"`/`"false"`; unset: on). */
export const AUTO_PLAY_NEXT_KEY = "madoyomi.autoPlayNext";

/** `localStorage` key of the player's look (`"classic"`; unset: over the picture). */
export const PLAYER_LOOK_KEY = "madoyomi.playerLook";

/** Seconds the next-episode toast counts down before it plays the next episode (with auto-play on). */
export const NEXT_EPISODE_COUNTDOWN_SECONDS = 10;

function stored(): boolean {
  try {
    return localStorage.getItem(AUTO_PLAY_NEXT_KEY) !== "false";
  } catch {
    return true;
  }
}

function storedLook(): PlayerLook {
  try {
    const v = localStorage.getItem(PLAYER_LOOK_KEY);
    return PLAYER_LOOKS.find((l) => l === v) ?? "over";
  } catch {
    return "over";
  }
}

/**
 * Player preferences kept on this device, like the other UI preferences: whether the next-episode toast plays the next
 * episode by itself when its countdown ends (default on; off, the toast only offers it), and how the controls look in
 * the Madoyomi window (default: over the picture).
 */
export const usePlayerPrefsStore = defineStore("playerPrefs", () => {
  const autoPlayNext = ref(stored());

  watch(
    autoPlayNext,
    (v) => {
      try {
        localStorage.setItem(AUTO_PLAY_NEXT_KEY, String(v));
      } catch {
        // storage full or disabled: kept for this session only
      }
    },
    { flush: "sync" },
  );

  const look = ref(storedLook());

  watch(
    look,
    (v) => {
      try {
        localStorage.setItem(PLAYER_LOOK_KEY, v);
      } catch {
        // storage full or disabled: kept for this session only
      }
    },
    { flush: "sync" },
  );

  return { autoPlayNext, look };
});
