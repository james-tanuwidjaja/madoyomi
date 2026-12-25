import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia, type Pinia } from "pinia";
import { flushPromises, type VueWrapper } from "@vue/test-utils";
import type { QueryClient } from "@tanstack/vue-query";

import { createQueryClient } from "../../api/realtime";
import { ApiError } from "../../api/client";
import type { LocalVideoFolder } from "../../api/types";
import type { LocalVideoFolderChange } from "../../api/operations";
import { useBackendStore } from "../../stores/backend";
import { mountView, setBackendReady } from "../../test/mountView";

const shell = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock("@tauri-apps/api/core", () => ({ isTauri: () => false, invoke: shell.invoke }));

const ops = vi.hoisted(() => ({
  fetchLocalVideoFolders: vi.fn(),
  changeLocalVideoFolders: vi.fn(),
  syncLocalVideos: vi.fn(),
}));
vi.mock("../../api/operations", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  ...ops,
}));

import LocalVideosSettings from "../LocalVideosSettings.vue";

/* Settings, Local videos, over a mocked folder picker and mocked operations. */
const videos: LocalVideoFolder = {
  key: "Videos",
  path: "D:\\Videos",
  reachable: true,
  showInLibrary: true,
};
const gone: LocalVideoFolder = {
  key: "More",
  path: "F:\\More",
  reachable: false,
  showInLibrary: true,
};

let folders: LocalVideoFolder[];
let pinia: Pinia;
let queryClient: QueryClient;
let wrapper: VueWrapper;

async function mountIt(mode: "tauri" | "external" = "tauri") {
  useBackendStore().mode = mode;
  wrapper = mountView(LocalVideosSettings, { pinia, queryClient });
  await flushPromises();
}

const rows = () => wrapper.findAll('[data-testid="video-folder"]');

async function click(action: string, row = 0) {
  await wrapper.findAll(`[data-action="${action}"]`)[row]!.trigger("click");
  await flushPromises();
}

beforeEach(() => {
  pinia = createPinia();
  setActivePinia(pinia);
  queryClient = createQueryClient();
  setBackendReady();
  folders = [];
  ops.fetchLocalVideoFolders.mockImplementation(async () => folders);
  ops.changeLocalVideoFolders.mockImplementation(async (c: LocalVideoFolderChange) => {
    if (c.action === "add") folders = [...folders, { ...videos, path: c.path }];
    if (c.action === "change")
      folders = folders.map((f) => (f.key === c.key ? { ...f, path: c.path, reachable: true } : f));
    if (c.action === "show")
      folders = folders.map((f) => (f.key === c.key ? { ...f, showInLibrary: c.inLibrary } : f));
    if (c.action === "remove") folders = folders.filter((f) => f.key !== c.key);
    return folders;
  });
  ops.syncLocalVideos.mockResolvedValue({ added: 0, removed: 0, updated: 0 });
});

afterEach(() => {
  wrapper.unmount();
  queryClient.clear();
  vi.clearAllMocks();
});

describe("LocalVideosSettings", () => {
  it("adds the picked folder, and nothing when the picker is cancelled", async () => {
    await mountIt();
    expect(wrapper.find('[data-testid="no-video-folders"]').exists()).toBe(true);
    expect(wrapper.text()).toContain("never moved, changed or deleted");

    shell.invoke.mockResolvedValueOnce(null);
    await click("add-video-folder");
    expect(ops.changeLocalVideoFolders).not.toHaveBeenCalled();

    shell.invoke.mockResolvedValueOnce("D:\\Videos");
    await click("add-video-folder");
    expect(ops.changeLocalVideoFolders).toHaveBeenCalledWith({
      action: "add",
      path: "D:\\Videos",
    });
    expect(rows().map((r) => r.find("code").text())).toEqual(["D:\\Videos"]);
    expect(wrapper.find('[data-testid="no-video-folders"]').exists()).toBe(false);
  });

  it("says which folder is out of reach, and takes its new place under the same key", async () => {
    folders = [videos, gone];
    await mountIt();
    expect(rows()[0]!.find('[data-testid="video-folder-unreachable"]').exists()).toBe(false);
    expect(rows()[1]!.find('[data-testid="video-folder-unreachable"]').exists()).toBe(true);
    expect(rows()[1]!.find('[data-action="open-video-folder"]').attributes("disabled")).toBe("");

    shell.invoke.mockResolvedValueOnce("G:\\More");
    await click("change-video-folder", 1);
    expect(shell.invoke).toHaveBeenLastCalledWith("pick_folder", {
      title: "Where is this folder now?",
      start: "F:\\More",
    });
    expect(ops.changeLocalVideoFolders).toHaveBeenCalledWith({
      action: "change",
      key: "More",
      path: "G:\\More",
    });
    expect(rows()[1]!.find("code").text()).toBe("G:\\More");
    expect(rows()[1]!.find('[data-testid="video-folder-unreachable"]').exists()).toBe(false);
  });

  it("removes a folder from the list, and shows an error of the backend or the picker", async () => {
    folders = [videos, gone];
    await mountIt();
    await click("remove-video-folder");
    expect(ops.changeLocalVideoFolders).toHaveBeenCalledWith({ action: "remove", key: "Videos" });
    expect(rows()).toHaveLength(1);

    ops.changeLocalVideoFolders.mockRejectedValueOnce(
      new ApiError({
        kind: "graphql",
        code: "BAD_REQUEST",
        message: "That folder is already in the list.",
      }),
    );
    shell.invoke.mockResolvedValueOnce("F:\\More");
    await click("add-video-folder");
    expect(wrapper.text()).toContain("The folders weren't changed");
    expect(rows()).toHaveLength(1);

    shell.invoke.mockRejectedValueOnce("no picker");
    await click("add-video-folder");
    expect(wrapper.text()).toContain("Couldn't open the folder picker: no picker");
  });

  it("shows a folder's titles in the library, unless it is switched off", async () => {
    folders = [videos, gone];
    await mountIt();
    const show = () => wrapper.findAll('[data-testid="show-in-library"]');
    expect(show().map((s) => s.attributes("data-state"))).toEqual(["checked", "checked"]);
    expect(ops.syncLocalVideos).not.toHaveBeenCalled();

    const invalidate = vi.spyOn(queryClient, "invalidateQueries");
    await show()[0]!.trigger("click");
    await flushPromises();
    expect(ops.changeLocalVideoFolders).toHaveBeenCalledWith({
      action: "show",
      key: "Videos",
      inLibrary: false,
    });
    expect(show().map((s) => s.attributes("data-state"))).toEqual(["unchecked", "checked"]);
    expect(rows()[0]!.text()).toContain("Add the titles you want from Browse.");
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["api", "library", "anime"] });
    expect(ops.syncLocalVideos).toHaveBeenCalledOnce();
  });

  it("reads the folders again after a change made while they were being read", async () => {
    ops.syncLocalVideos.mockReturnValue(new Promise(() => {}));
    await mountIt();
    for (const path of ["D:\\Videos", "F:\\More"]) {
      shell.invoke.mockResolvedValueOnce(path);
      await click("add-video-folder");
    }
    expect(ops.syncLocalVideos).toHaveBeenCalledTimes(2);
  });

  it("only lists the folders without the shell", async () => {
    folders = [videos];
    await mountIt("external");
    expect(rows()).toHaveLength(1);
    expect(wrapper.find('[data-action="add-video-folder"]').exists()).toBe(false);
    expect(wrapper.find('[data-action="remove-video-folder"]').exists()).toBe(false);
  });
});
