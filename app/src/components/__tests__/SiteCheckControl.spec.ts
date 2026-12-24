import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia, type Pinia } from "pinia";
import { flushPromises, type VueWrapper } from "@vue/test-utils";
import type { QueryClient } from "@tanstack/vue-query";

import { createQueryClient } from "../../api/realtime";
import { ApiError } from "../../api/client";
import { PASSED_RECENTLY_MS } from "../../composables/useSiteCheck";
import { useBackendStore } from "../../stores/backend";
import { mountView, setBackendReady } from "../../test/mountView";

const ops = vi.hoisted(() => ({ passSiteCheck: vi.fn() }));
vi.mock("../../api/operations", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  ...ops,
}));
const invoke = vi.hoisted(() => vi.fn());
vi.mock("@tauri-apps/api/core", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  invoke,
}));

import ErrorNotice from "../ErrorNotice.vue";

/* "Open the site" on the error of a source behind a Cloudflare check, over a mocked shell and backend. */
let pinia: Pinia;
let queryClient: QueryClient;
let wrapper: VueWrapper;
let now = 1_000_000;

const clearance = { value: "abc", domain: "example.com", path: "/", expiresAt: 2_000_000_000 };
const check = (url: string | null = "https://api.example.com/list?page=1") =>
  new ApiError({
    kind: "graphql",
    code: "SOURCE_FAILED",
    message: "The site wants a Cloudflare check passed first",
    details: { reason: "CLOUDFLARE", ...(url ? { url } : {}) },
  });

const button = () => wrapper.find('[data-action="open-site"]');
const has = (id: string) => wrapper.find(`[data-testid="${id}"]`).exists();

function mount(error: unknown, onRetry = vi.fn()) {
  wrapper = mountView(ErrorNotice, { pinia, queryClient }, { error, onRetry });
  return onRetry;
}

beforeEach(() => {
  now += 10 * PASSED_RECENTLY_MS;
  vi.spyOn(Date, "now").mockImplementation(() => now);
  pinia = createPinia();
  setActivePinia(pinia);
  queryClient = createQueryClient();
  setBackendReady();
  useBackendStore().mode = "tauri";
  ops.passSiteCheck.mockResolvedValue("example.com");
});

afterEach(() => {
  wrapper.unmount();
  queryClient.clear();
  vi.restoreAllMocks();
  invoke.mockReset();
  ops.passSiteCheck.mockReset();
});

describe("Open the site", () => {
  it("waits for the check, gives the backend its cookie, and loads the source again", async () => {
    let pass: (c: typeof clearance) => void = () => {};
    invoke.mockReturnValue(new Promise((resolve) => (pass = resolve)));
    const onRetry = mount(check());
    expect(wrapper.text()).toContain("Cloudflare");

    await button().trigger("click");
    expect(invoke).toHaveBeenCalledWith("open_site_check", {
      url: "https://api.example.com/list?page=1",
    });
    expect(has("site-check-waiting")).toBe(true);
    expect(button().attributes("disabled")).toBeDefined();
    expect(onRetry).not.toHaveBeenCalled();

    pass(clearance);
    await flushPromises();
    expect(ops.passSiteCheck).toHaveBeenCalledWith(
      "https://api.example.com/list?page=1",
      clearance,
      navigator.userAgent,
    );
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(has("site-check-refused")).toBe(false);
  });

  it("says when the site still refuses right after a passed check, and forgets it later", async () => {
    invoke.mockResolvedValue(clearance);
    mount(check());
    await button().trigger("click");
    await flushPromises();
    await wrapper.setProps({ error: check() });
    expect(has("site-check-refused")).toBe(true);
    wrapper.unmount();

    now += PASSED_RECENTLY_MS;
    mount(check());
    expect(has("site-check-refused")).toBe(false);
  });

  it("does nothing when the window is closed, and says why the check couldn't be used", async () => {
    invoke.mockResolvedValueOnce(null);
    const onRetry = mount(check());
    await button().trigger("click");
    await flushPromises();
    expect(has("site-check-closed")).toBe(true);
    expect(ops.passSiteCheck).not.toHaveBeenCalled();

    invoke.mockRejectedValueOnce("not a web address");
    await button().trigger("click");
    await flushPromises();
    expect(wrapper.find('[data-testid="site-check-problem"]').text()).toContain(
      "not a web address",
    );
    expect(onRetry).not.toHaveBeenCalled();
  });

  it("is only there for a check that can be passed, and in the desktop app", async () => {
    mount(check(null));
    expect(button().exists()).toBe(false);
    wrapper.unmount();

    mount(new ApiError({ kind: "graphql", code: "SOURCE_FAILED", message: "HTTP error 500" }));
    expect(button().exists()).toBe(false);
    wrapper.unmount();

    useBackendStore().mode = "browser";
    mount(check());
    expect(button().exists()).toBe(false);
  });
});
