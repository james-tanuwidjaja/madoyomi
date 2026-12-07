import { defineStore } from "pinia";
import { ref, shallowRef } from "vue";
import type { PlaybackEvent, PlaybackSession } from "../api/types";

/**
 * The session mpv is playing, as the backend's `playbackEvents` report it: the episode list draws
 * its row's progress from here while it plays (PROGRESS at most once a second), so nothing is refetched for it. Set
 * by every event of a session, cleared by its CLOSED (the stored progress is then the episode's own).
 *
 * `retrying` while the backend fetches the videos of a session that couldn't open its video again
 * (RETRYING, until that session's CLOSED), and the last ENDED and ERROR events, for the details page to act on (the
 * next-episode toast, the picker reopened with the next video). Each is a new object per event, so a watcher sees
 * every one; nothing is kept from before the app started.
 *
 * `closed`, the last CLOSED (its reason says "moved" when the episode plays on in a new session), for the player
 * view; and `started`, for a play's answer: the session shows at once, before its first event.
 */
export const usePlaybackStore = defineStore("playback", () => {
  const session = ref<PlaybackSession | null>(null);
  const retrying = ref(false);
  const ended = shallowRef<PlaybackEvent | null>(null);
  const failed = shallowRef<PlaybackEvent | null>(null);
  const closed = shallowRef<PlaybackEvent | null>(null);
  /** Sessions that are over: a play's late answer doesn't bring one back. */
  const over = new Set<string>();

  function apply(event: PlaybackEvent) {
    if (event.type === "CLOSED") {
      over.add(event.session.id);
      closed.value = event;
      if (!session.value || session.value.id === event.session.id) {
        session.value = null;
        retrying.value = false;
      }
      return;
    }
    if (over.has(event.session.id)) return;
    if (session.value?.id !== event.session.id) retrying.value = false;
    session.value = event.session;
    if (event.type === "RETRYING") retrying.value = true;
    else if (event.type === "ENDED") ended.value = event;
    else if (event.type === "ERROR") failed.value = event;
  }

  /** A session a play (or a move to the other window) just started, from the mutation's answer. */
  function started(s: PlaybackSession) {
    if (over.has(s.id) || session.value?.id === s.id) return;
    session.value = s;
    retrying.value = false;
  }

  function clear() {
    session.value = null;
    retrying.value = false;
  }

  return { session, retrying, ended, failed, closed, apply, started, clear };
});
