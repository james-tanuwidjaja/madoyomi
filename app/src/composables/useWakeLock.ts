import { onScopeDispose, toValue, watch, type MaybeRefOrGetter } from "vue";

/*
 * Keeps the screen on while `active` (the Screen Wake Lock API, which WebView2 has). The browser drops the lock when
 * the window is hidden, so it is asked for again once the window is visible. Without the API, or when Windows refuses
 * (battery saver), nothing happens: reading goes on and the screen turns off as usual.
 */
export function useWakeLock(active: MaybeRefOrGetter<boolean>) {
  let lock: WakeLockSentinel | null = null;
  let asking = false;
  let disposed = false;

  const wanted = () => !disposed && toValue(active) && document.visibilityState === "visible";

  async function sync() {
    if (!wanted()) {
      const held = lock;
      lock = null;
      await held?.release().catch(() => {});
      return;
    }
    if (asking || (lock && !lock.released) || !("wakeLock" in navigator)) return;
    asking = true;
    try {
      lock = await navigator.wakeLock.request("screen");
    } catch (e) {
      console.debug("couldn't keep the screen on", e);
      return;
    } finally {
      asking = false;
    }
    // Paused while it was asking.
    if (!wanted()) void sync();
  }

  const onVisible = () => void sync();
  watch(
    () => toValue(active),
    () => void sync(),
    { immediate: true },
  );
  document.addEventListener("visibilitychange", onVisible);
  onScopeDispose(() => {
    disposed = true;
    document.removeEventListener("visibilitychange", onVisible);
    void sync();
  });
}
