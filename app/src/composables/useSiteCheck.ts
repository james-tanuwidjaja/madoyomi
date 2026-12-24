import { computed, reactive, ref, toValue, type MaybeRefOrGetter } from "vue";
import { invoke } from "@tauri-apps/api/core";
import { describeError } from "../api/errorText";
import { isApiError } from "../api/client";
import { passSiteCheck, type SiteClearance } from "../api/operations";
import { useBackendStore } from "../stores/backend";

/** How long after a passed check another error of the same site means that the check didn't help. */
export const PASSED_RECENTLY_MS = 60_000;

/** The sites whose check was passed: when, and the error it was passed for. */
const passed = reactive(new Map<string, { at: number; error: unknown }>());

/** The address to open for an error a Cloudflare check caused; null for any other error. */
export function siteCheckUrl(error: unknown): string | null {
  if (!isApiError(error) || error.code !== "SOURCE_FAILED") return null;
  const details = error.details as { reason?: unknown; url?: unknown } | null;
  return details?.reason === "CLOUDFLARE" && typeof details.url === "string" ? details.url : null;
}

/**
 * "Open the site" for an error a Cloudflare check caused: the shell shows the site in a window until the user passed
 * the check, and the backend gets the cookie it left. `open` tells whether that worked; `closed` that the window was
 * closed before, `refused` that the site still says no right after a passed check.
 */
export function useSiteCheck(error: MaybeRefOrGetter<unknown>) {
  const backend = useBackendStore();
  const url = computed(() => siteCheckUrl(toValue(error)));
  const host = computed(() => (url.value ? new URL(url.value).host : null));
  const opening = ref(false);
  const closed = ref(false);
  const problem = ref<string | null>(null);

  /** Only the shell can open the window. */
  const available = computed(() => url.value !== null && backend.mode === "tauri");
  const refused = computed(() => {
    const last = host.value ? passed.get(host.value) : undefined;
    return (
      last !== undefined &&
      last.error !== toValue(error) &&
      Date.now() - last.at < PASSED_RECENTLY_MS
    );
  });

  async function open(): Promise<boolean> {
    if (!url.value || !host.value || opening.value) return false;
    const site = { url: url.value, host: host.value, error: toValue(error) };
    opening.value = true;
    closed.value = false;
    problem.value = null;
    try {
      const clearance = await invoke<SiteClearance | null>("open_site_check", { url: site.url });
      if (!clearance) {
        closed.value = true;
        return false;
      }
      // the window and this page are the same WebView2, so they have the same user agent
      await passSiteCheck(site.url, clearance, navigator.userAgent);
      passed.set(site.host, { at: Date.now(), error: site.error });
      return true;
    } catch (e) {
      problem.value = describeError(e).message;
      return false;
    } finally {
      opening.value = false;
    }
  }

  return { available, host, opening, closed, refused, problem, open };
}
