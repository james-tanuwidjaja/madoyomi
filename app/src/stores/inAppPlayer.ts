import { defineStore } from "pinia";
import { ref, shallowRef } from "vue";

/**
 * The player view (episodes in the Madoyomi window) and the anime's details page under it, which keeps the
 * next-episode offer and the video picker (EpisodeList, useNextEpisode): what each needs of the other.
 *
 * - `active` while the player view is open: the next-episode toast is drawn above it.
 * - `upNext` while the details page offers the next episode, and `pickerOpen` while its picker is open: the player
 *   view stays for the first and makes room for the second.
 * - `play(episodeId)`: the player's previous and next buttons ask the details page to play that episode, as the
 *   next-episode toast's "Play now" does (the remembered video, from its resume point).
 * - `notice`: why an episode plays in a separate window although the settings ask for the app's (shown app-wide).
 */
export const useInAppPlayerStore = defineStore("inAppPlayer", () => {
  const active = ref(false);
  const upNext = ref(false);
  const pickerOpen = ref(false);
  const request = shallowRef<{ episodeId: number } | null>(null);
  const notice = ref<string | null>(null);

  function play(episodeId: number) {
    request.value = { episodeId };
  }

  return { active, upNext, pickerOpen, request, notice, play };
});
