import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia, type Pinia } from "pinia";
import { flushPromises, type VueWrapper } from "@vue/test-utils";
import type { QueryClient } from "@tanstack/vue-query";

import { createQueryClient } from "../../api/realtime";
import { ApiError } from "../../api/client";
import type { SourceBrowser } from "../../api/types";
import { BROWSER_POLL_MS } from "../../composables/useSourceBrowser";
import { mountView, setBackendReady } from "../../test/mountView";

const ops = vi.hoisted(() => ({ fetchSourceBrowser: vi.fn(), setSourceBrowser: vi.fn() }));
vi.mock("../../api/operations", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  ...ops,
}));

import ErrorNotice from "../ErrorNotice.vue";
import SourceBrowserControl from "../SourceBrowserControl.vue";

/* The hidden browser's download, on the error of a source that needs it and in Settings, over mocked operations. */
let browser: SourceBrowser;
let pinia: Pinia;
let queryClient: QueryClient;
let wrapper: VueWrapper;

const action = (name: string) => wrapper.find(`[data-action="${name}"]`);

async function click(name: string) {
  await action(name).trigger("click");
  await flushPromises();
}

/** The backend moves on, and the next poll sees it. */
async function poll(next: Partial<SourceBrowser>) {
  browser = { ...browser, ...next };
  await vi.advanceTimersByTimeAsync(BROWSER_POLL_MS + 10);
  await flushPromises();
}

const needed = () =>
  new ApiError({ kind: "graphql", code: "BROWSER_NEEDED", message: "The hidden browser is off" });

beforeEach(() => {
  vi.useFakeTimers();
  pinia = createPinia();
  setActivePinia(pinia);
  queryClient = createQueryClient();
  setBackendReady();
  browser = { state: "OFF", percent: null, error: null };
  ops.fetchSourceBrowser.mockImplementation(async () => browser);
  ops.setSourceBrowser.mockImplementation(async (enabled: boolean) => {
    browser = { state: enabled ? "DOWNLOADING" : "OFF", percent: null, error: null };
    return browser;
  });
});

afterEach(() => {
  wrapper.unmount();
  queryClient.clear();
  vi.clearAllMocks();
  vi.useRealTimers();
});

describe("on a source's error", () => {
  it("offers the download, shows its progress, and loads the source again once it is there", async () => {
    const onRetry = vi.fn();
    wrapper = mountView(
      ErrorNotice,
      { pinia, queryClient },
      { error: needed(), title: "Couldn't load Kestrel Manga", onRetry },
    );
    await flushPromises();
    expect(wrapper.text()).toContain("hidden browser");
    expect(ops.setSourceBrowser).not.toHaveBeenCalled();

    await click("download-source-browser");
    expect(ops.setSourceBrowser).toHaveBeenCalledWith(true);
    const progress = () => wrapper.find('[data-testid="source-browser-progress"]').text();
    expect(progress()).toContain("Starting the download");
    await poll({ percent: 42 });
    expect(progress()).toBe("Downloading: 42% of 268 MB");
    expect(wrapper.find("progress").attributes("value")).toBe("42");
    await poll({ percent: 100 });
    expect(progress()).toContain("Unpacking");
    expect(onRetry).not.toHaveBeenCalled();

    await poll({ state: "READY", percent: null });
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("doesn't retry by itself when the browser was there all along", async () => {
    browser = { state: "READY", percent: null, error: null };
    const onRetry = vi.fn();
    wrapper = mountView(ErrorNotice, { pinia, queryClient }, { error: needed(), onRetry });
    await flushPromises();
    expect(onRetry).not.toHaveBeenCalled();
    expect(action("download-source-browser").exists()).toBe(false);
  });

  it("isn't there for other errors", async () => {
    wrapper = mountView(ErrorNotice, { pinia, queryClient }, { error: new Error("boom") });
    await flushPromises();
    expect(wrapper.find('[data-testid="source-browser"]').exists()).toBe(false);
    expect(ops.fetchSourceBrowser).not.toHaveBeenCalled();
  });
});

describe("SourceBrowserControl", () => {
  it("cancels a download, and says why one failed with another try", async () => {
    wrapper = mountView(SourceBrowserControl, { pinia, queryClient });
    await flushPromises();
    await click("download-source-browser");
    await click("cancel-source-browser");
    expect(ops.setSourceBrowser).toHaveBeenLastCalledWith(false);
    expect(action("download-source-browser").exists()).toBe(true);

    await click("download-source-browser");
    await poll({ state: "FAILED", error: "no route to host" });
    expect(wrapper.find('[data-testid="source-browser-problem"]').text()).toContain(
      "no route to host",
    );
    expect(action("download-source-browser").text()).toBe("Download again");
    expect(action("remove-source-browser").exists()).toBe(false);
  });

  it("turns it off only where it is managed", async () => {
    browser = { state: "READY", percent: null, error: null };
    wrapper = mountView(SourceBrowserControl, { pinia, queryClient }, { manage: true });
    await flushPromises();
    await click("remove-source-browser");
    expect(ops.setSourceBrowser).toHaveBeenCalledWith(false);
    expect(action("download-source-browser").exists()).toBe(true);
  });
});
