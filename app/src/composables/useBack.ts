import { computed, onBeforeUnmount, onMounted } from "vue";
import { useRouter, type RouteLocationRaw, type Router } from "vue-router";

/** Whether the app's history has a page before this one (vue-router keeps it in the history state's `back`). */
function hasPrevious(router: Router): boolean {
  const state = router.options.history.state as { back?: unknown } | null;
  return state?.back != null;
}

/**
 * Back navigation: `canGoBack` while the app's history has a page before this one, and `back`, which goes there,
 * else to `fallback` (a page's section, for a page opened with nothing before it), else nowhere.
 */
export function useBack() {
  const router = useRouter();
  // The history state changes with each navigation, before the current route does
  const canGoBack = computed(() => {
    void router.currentRoute.value;
    return hasPrevious(router);
  });
  function back(fallback?: RouteLocationRaw) {
    if (hasPrevious(router)) router.back();
    else if (fallback !== undefined) void router.push(fallback);
  }
  return { canGoBack, back };
}

/** The mouse's back button (`button` 3), or Alt+← without another modifier. */
export function isBackGesture(e: MouseEvent | KeyboardEvent): boolean {
  if ("button" in e) return e.button === 3;
  return e.key === "ArrowLeft" && e.altKey && !e.ctrlKey && !e.shiftKey && !e.metaKey;
}

/**
 * The app-wide back gestures, the mouse's back button and Alt+←, going back in the app's history (nothing when there
 * is no page before). WebView2's own handling of them is prevented, so a gesture never goes back twice, and a key a
 * page has handled itself is left alone.
 */
export function useBackGestures() {
  const { back } = useBack();
  // The browser navigates on the button's release; preventing the press too keeps it from starting anything
  function onMouseDown(e: MouseEvent) {
    if (isBackGesture(e)) e.preventDefault();
  }
  function onMouseUp(e: MouseEvent) {
    if (!isBackGesture(e)) return;
    e.preventDefault();
    back();
  }
  function onKeyDown(e: KeyboardEvent) {
    if (e.defaultPrevented || e.repeat || !isBackGesture(e)) return;
    e.preventDefault();
    back();
  }
  onMounted(() => {
    window.addEventListener("mousedown", onMouseDown);
    window.addEventListener("mouseup", onMouseUp);
    window.addEventListener("keydown", onKeyDown);
  });
  onBeforeUnmount(() => {
    window.removeEventListener("mousedown", onMouseDown);
    window.removeEventListener("mouseup", onMouseUp);
    window.removeEventListener("keydown", onKeyDown);
  });
}
