import { onBeforeUnmount, ref } from "vue";

/** A mouse that moved less than this many pixels since it last counted hasn't moved (a bumped desk, a jitter). */
const MOVE_PX = 4;

/**
 * Controls that show while the mouse moves and hide once it rests for `ms`. `idle` says it rests; `wake` starts over
 * (a key, a click); `onMove` takes the pointer's moves, without the ones the browser makes up when the page changes
 * under a still pointer. While the pointer is on the controls themselves (`onEnter`, `onLeave`), it never counts as
 * resting. For the player and the reader, so both feel the same.
 */
export function useAutoHide(ms: number) {
  const idle = ref(false);
  let timer: ReturnType<typeof setTimeout> | null = null;
  let over = false;
  let last: { x: number; y: number } | null = null;

  function wake() {
    idle.value = false;
    if (timer) clearTimeout(timer);
    timer = over ? null : setTimeout(() => (idle.value = true), ms);
  }

  function onMove(e: Pick<PointerEvent, "clientX" | "clientY">) {
    if (last && Math.hypot(e.clientX - last.x, e.clientY - last.y) < MOVE_PX) return;
    last = { x: e.clientX, y: e.clientY };
    wake();
  }

  function onEnter() {
    over = true;
    wake();
  }

  function onLeave() {
    over = false;
    wake();
  }

  onBeforeUnmount(() => {
    if (timer) clearTimeout(timer);
  });

  return { idle, wake, onMove, onEnter, onLeave };
}
