import { onScopeDispose, readonly, ref } from "vue";
import { isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { WINDOW_HIDDEN_EVENT } from "../stores/background";
import { createAutoScrollClock, type AutoScrollTarget } from "../utils/autoScroll";
import { useWakeLock } from "./useWakeLock";

/*
 * The reader's auto-scroll (the Long Strip modes) and page timer (Single and Double): whether it runs, and the frames
 * that drive it (utils/autoScroll.ts). It lives in the reader, not in the strip, which is a new one for each chapter.
 * Off each time the reader opens. The screen stays on while it runs; hiding the window pauses it (`onHidden`). In the
 * app a minimized window, or one in the tray, still counts as visible to the page (WebView2), but the shell reports the
 * first as a resize and the second as an event of its own.
 */
export function useAutoScroll(target: AutoScrollTarget & { onHidden?: () => void }) {
  const running = ref(false);
  const clock = createAutoScrollClock(target);
  let frame = 0;
  let last: number | null = null;
  let disposed = false;

  function onFrame(now: number) {
    const elapsed = last === null ? 0 : now - last;
    last = now;
    if (!clock.tick(elapsed)) pause();
    if (running.value) frame = requestAnimationFrame(onFrame);
  }

  function start() {
    if (running.value || disposed) return;
    running.value = true;
    last = null;
    clock.restart();
    frame = requestAnimationFrame(onFrame);
  }

  function pause() {
    running.value = false;
    cancelAnimationFrame(frame);
  }

  function hidden() {
    if (!running.value) return;
    pause();
    target.onHidden?.();
  }

  const onVisibility = () => {
    if (document.visibilityState === "hidden") hidden();
  };
  document.addEventListener("visibilitychange", onVisibility);
  const shell = isTauri() ? getCurrentWindow() : null;
  const unlisten =
    shell &&
    Promise.all([
      shell.onResized(async () => {
        if (running.value && (await shell.isMinimized())) hidden();
      }),
      shell.listen(WINDOW_HIDDEN_EVENT, hidden),
    ]).catch((e: unknown) => console.warn("auto-scroll: no window events", e));
  onScopeDispose(() => {
    disposed = true;
    document.removeEventListener("visibilitychange", onVisibility);
    void unlisten?.then((stops) => stops?.forEach((stop) => stop()));
    pause();
  });
  useWakeLock(running);

  return { running: readonly(running), start, pause, restart: clock.restart };
}
