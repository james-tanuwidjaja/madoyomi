import { watch } from "vue";
import { useRouter } from "vue-router";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { isTauri } from "@tauri-apps/api/core";
import { useInAppPlayerStore } from "../stores/inAppPlayer";
import { usePlaybackStore } from "../stores/playback";

/**
 * Where a new playback session takes the app (App.vue, once). Every way of playing goes through the backend, which
 * picks the window from the player settings, so the app follows the session rather than the button that started
 * it: Play, History's Resume, Updates, Downloads, the next episode, a retry, a move.
 *
 * - A session in the Madoyomi window opens the player view over its anime's details page (`/anime/:id/watch`), and
 *   brings the app's window to the front (the episode may have come back from mpv's window with Ctrl+Enter).
 * - A session in a separate window needs nothing here: the player view, if open, goes back by itself (popped out,
 *   or the app's window couldn't show the picture), and stops nothing, its own session being over.
 * - A session that plays in a separate window although the settings ask for the app's says why (the notice).
 *
 * Each session is looked at once, when it first shows up.
 */
export function usePlayerRouting() {
  const router = useRouter();
  const playback = usePlaybackStore();
  const inAppPlayer = useInAppPlayerStore();
  const seen = new Set<string>();

  watch(
    () => playback.session,
    (s) => {
      if (!s || s.state !== "RUNNING" || seen.has(s.id)) return;
      seen.add(s.id);
      if (s.windowFallback) inAppPlayer.notice = s.windowFallback;
      const route = router.currentRoute.value;
      const watching = route.name === "watch";
      if (s.window === "APP") {
        if (!watching || Number(route.params.id) !== s.animeId) {
          const to = { name: "watch", params: { id: String(s.animeId) } };
          void (watching ? router.replace(to) : router.push(to));
        }
        if (isTauri()) {
          const win = getCurrentWindow();
          // it may be in the tray
          void win
            .show()
            .then(() => win.unminimize())
            .then(() => win.setFocus())
            .catch(() => null);
        }
      }
    },
  );
}
