import { onBeforeUnmount, ref } from "vue";

/** A mouse that moved less than this many pixels since it last counted hasn't moved (a bumped desk, a jitter). */
const MOVE_PX = 4;
/** After `hide()` it takes this much: the hand that clicks to turn a page never holds the mouse quite still. */
const HIDDEN_MOVE_PX = 60;

/**
 * Controls that show while the mouse moves and hide once it rests for `ms`. `idle` says it rests; `wake` starts over
 * (a key, a click); `hide` hides them now, until the mouse really moves on; `onMove` takes the pointer's moves, without
 * the ones the browser makes up when the page changes under a still pointer. While the pointer is on the controls
 * themselves (`onEnter`, `onLeave`), it never counts as resting. For the player and the reader, so both feel the same.
 */
export function useAutoHide(ms: number) {
  const idle = ref(false);
  let timer: ReturnType<typeof setTimeout> | null = null;
  let over = false;
  /** Where the pointer is, and where it was when it last counted. */
  let at: { x: number; y: number } | null = null;
  let last: { x: number; y: number } | null = null;
  let hidden = false;

  function wake() {
    idle.value = false;
    hidden = false;
    if (timer) clearTimeout(timer);
    timer = over ? null : setTimeout(() => (idle.value = true), ms);
  }

  function hide() {
    if (timer) clearTimeout(timer);
    timer = null;
    over = false;
    last = at;
    hidden = true;
    idle.value = true;
  }

  function onMove(e: Pick<PointerEvent, "clientX" | "clientY">) {
    at = { x: e.clientX, y: e.clientY };
    if (last && Math.hypot(at.x - last.x, at.y - last.y) < (hidden ? HIDDEN_MOVE_PX : MOVE_PX))
      return;
    const first = last === null;
    last = at;
    // Hidden before the pointer was ever seen: its first place is no move yet
    if (!(hidden && first)) wake();
  }

  function onEnter() {
    over = true;
    wake();
  }

  function onLeave() {
    over = false;
    // Controls hidden under the pointer make it leave them, which isn't a reason to show them again
    if (!hidden) wake();
  }

  onBeforeUnmount(() => {
    if (timer) clearTimeout(timer);
  });

  return { idle, wake, hide, onMove, onEnter, onLeave };
}
