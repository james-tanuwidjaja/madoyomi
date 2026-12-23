import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia, type Pinia } from "pinia";
import { flushPromises } from "@vue/test-utils";
import type { QueryClient } from "@tanstack/vue-query";
import type { LibraryUpdateSettings } from "../../api/types";
import { createQueryClient } from "../../api/realtime";
import { useBackendStore } from "../../stores/backend";
import { healthyStatus } from "../../test/backendStatus";
import { withSetup } from "../../test/withSetup";

const ops = vi.hoisted(() => ({
  fetchLibraryUpdateSettings: vi.fn(),
  setLibraryUpdateSettings: vi.fn(),
}));
vi.mock("../../api/operations", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  ...ops,
}));

import {
  DEFAULT_LIBRARY_UPDATE_SETTINGS,
  useLibraryUpdateSettings,
  useSetLibraryUpdateSettings,
} from "../useLibraryUpdates";
import { queryKeys } from "../queryKeys";

/* The library update settings: a change shows at once, and goes back when the backend refuses it. */

let pinia: Pinia;
let queryClient: QueryClient;
let saved: LibraryUpdateSettings;

beforeEach(() => {
  pinia = createPinia();
  setActivePinia(pinia);
  queryClient = createQueryClient();
  const backend = useBackendStore();
  backend.info = { baseUrl: "http://127.0.0.1:50266", token: "t" };
  backend.status = healthyStatus(2);
  saved = { ...DEFAULT_LIBRARY_UPDATE_SETTINGS };
  ops.fetchLibraryUpdateSettings.mockReset().mockImplementation(async () => saved);
  ops.setLibraryUpdateSettings.mockReset();
});

async function mount() {
  const { result, unmount } = withSetup(
    () => ({ settings: useLibraryUpdateSettings(), set: useSetLibraryUpdateSettings() }),
    { pinia, queryClient },
  );
  await flushPromises();
  return { ...result, unmount };
}

describe("useLibraryUpdateSettings", () => {
  it("checks neither on a schedule nor when the app opens by default", () => {
    expect(DEFAULT_LIBRARY_UPDATE_SETTINGS).toMatchObject({ intervalHours: 0, checkOnOpen: false });
  });

  it("shows the check when the app opens at once, and leaves the next check alone", async () => {
    const { settings, set, unmount } = await mount();
    const refetched = vi.spyOn(queryClient, "invalidateQueries");
    let answer!: (s: LibraryUpdateSettings) => void;
    ops.setLibraryUpdateSettings.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    set.mutate({ checkOnOpen: true });
    await flushPromises();
    expect(settings.data.value).toEqual({ ...saved, checkOnOpen: true });
    answer({ ...saved, checkOnOpen: true });
    await flushPromises();
    expect(settings.data.value?.checkOnOpen).toBe(true);
    expect(refetched).not.toHaveBeenCalledWith({ queryKey: queryKeys.libraryCheck() });
    unmount();
  });

  it("goes back when it can't be saved", async () => {
    const { settings, set, unmount } = await mount();
    ops.setLibraryUpdateSettings.mockRejectedValue(new Error("disk full"));
    set.mutate({ checkOnOpen: true });
    await flushPromises();
    expect(settings.data.value?.checkOnOpen).toBe(false);
    unmount();
  });
});
