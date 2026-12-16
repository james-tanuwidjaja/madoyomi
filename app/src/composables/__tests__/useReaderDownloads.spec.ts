import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { nextTick, ref } from "vue";
import { createPinia } from "pinia";
import { QueryClient } from "@tanstack/vue-query";
import { flushPromises } from "@vue/test-utils";

import { queryKeys } from "../queryKeys";
import { useReaderDownloads } from "../useReaderDownloads";
import { withSetup } from "../../test/withSetup";

/* The reader's calls for Download ahead and Delete after reading. */
let queryClient: QueryClient;
let unmount: () => void;
const calls: string[] = [];
let opened: ReturnType<typeof vi.fn<(id: number) => Promise<number>>>;
let left: ReturnType<typeof vi.fn<(id: number) => Promise<boolean>>>;
let releaseSave: () => void;

function setup(start: number) {
  const chapterId = ref(start);
  const s = withSetup(
    () =>
      useReaderDownloads({
        mangaId: 34,
        chapterId,
        // the progress's last save is still on its way until releaseSave()
        settled: () =>
          new Promise<void>((resolve) => {
            releaseSave = () => {
              calls.push("saved");
              resolve();
            };
          }),
        opened,
        left,
      }),
    { pinia: createPinia(), queryClient },
  );
  unmount = s.unmount;
  return chapterId;
}

beforeEach(() => {
  queryClient = new QueryClient();
  calls.length = 0;
  opened = vi.fn(async (id: number) => {
    calls.push(`opened ${id}`);
    return 0;
  });
  left = vi.fn(async (id: number) => {
    calls.push(`left ${id}`);
    return id === 2;
  });
});

afterEach(() => {
  queryClient.clear();
});

describe("useReaderDownloads", () => {
  it("tells the backend each chapter opened, and a chapter left once its progress is saved", async () => {
    const chapterId = setup(1);
    expect(calls).toEqual(["opened 1"]);

    chapterId.value = 2;
    await nextTick();
    expect(calls).toEqual(["opened 1", "opened 2"]);
    releaseSave();
    await flushPromises();
    expect(calls).toEqual(["opened 1", "opened 2", "saved", "left 1"]);

    // closing the reader leaves the chapter shown; a deleted download refreshes the chapter list
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");
    unmount();
    releaseSave();
    await flushPromises();
    expect(calls[calls.length - 1]).toBe("left 2");
    expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.chapters(34) });
  });

  it("only logs a failure", async () => {
    const debug = vi.spyOn(console, "debug").mockImplementation(() => {});
    opened.mockRejectedValueOnce(new Error("down"));
    left.mockRejectedValueOnce(new Error("down"));
    setup(5);
    await flushPromises();
    unmount();
    releaseSave();
    await flushPromises();
    expect(debug).toHaveBeenCalledTimes(2);
    debug.mockRestore();
  });
});
