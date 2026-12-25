import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia, type Pinia } from "pinia";
import { flushPromises, type VueWrapper } from "@vue/test-utils";
import type { QueryClient } from "@tanstack/vue-query";

import { createQueryClient } from "../../api/realtime";
import { ApiError } from "../../api/client";
import type { LibraryCategory, LibraryEntry, MediaKind } from "../../api/types";
import { LIBRARY_CATEGORY_KEY } from "../../stores/libraryCategory";
import { LIBRARY_FILTERS_KEY } from "../../stores/libraryFilters";
import { LIBRARY_SORT_KEY } from "../../stores/librarySort";
import { makeCategory, makeDefaultCategory, makeLibraryCheck } from "../../test/fixtures";
import { useMediaKindStore } from "../../stores/mediaKind";
import { mountView, setBackendReady } from "../../test/mountView";

const ops = vi.hoisted(() => ({
  fetchLibrary: vi.fn(),
  fetchCategories: vi.fn(),
  setCategoryMeta: vi.fn(),
  setEntriesCategories: vi.fn(),
  setManyInLibrary: vi.fn(),
  fetchLibraryCheck: vi.fn(),
  fetchUpdateMarks: vi.fn(),
  startLibraryUpdate: vi.fn(),
  syncLocalVideos: vi.fn(),
}));

vi.mock("../../api/operations", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  ...ops,
}));

import LibraryView from "../LibraryView.vue";

/* The Library against a mocked `fetchLibrary`, `fetchCategories` and the category calls. */
const entry = (
  kind: MediaKind,
  id: number,
  title: string,
  inLibraryAt: number,
  categoryIds: number[] = [],
  unreadCount = 0,
  lastReadAt = 0,
  releasedAt = 0,
): LibraryEntry => ({
  kind,
  id,
  sourceId: "1",
  title,
  thumbnailUrl: `/api/v1/${kind}/${id}/thumbnail`,
  inLibrary: true,
  inLibraryAt,
  categoryIds,
  unreadCount,
  lastReadAt,
  releasedAt,
  releasedFromSource: releasedAt > 0,
});

const libraries: Record<MediaKind, LibraryEntry[]> = { anime: [], manga: [] };
const categoryLists: Record<MediaKind, LibraryCategory[]> = { anime: [], manga: [] };

let pinia: Pinia;
let queryClient: QueryClient;
let wrapper: VueWrapper;

async function mountLibrary() {
  wrapper = mountView(LibraryView, { pinia, queryClient });
  await flushPromises();
}

/** Opens a menu of the page's icon buttons; its items are in <body>. */
async function openMenu(action: "library-filters" | "library-more") {
  await wrapper.find(`[data-action="${action}"]`).trigger("click");
  await flushPromises();
}

/** Clicks an item of the open menu, or a filter's checkbox. */
async function pick(selector: string) {
  document.body.querySelector<HTMLElement>(selector)!.click();
  await flushPromises();
}

async function startSelecting() {
  await openMenu("library-more");
  await pick('[data-action="select"]');
}

/** The cards' titles: their tooltip's first line (a second one is the release date). */
const titles = () =>
  wrapper.findAll('[data-testid="media-card"]').map((c) => c.attributes("title")?.split("\n")[0]);

beforeEach(() => {
  localStorage.clear();
  pinia = createPinia();
  setActivePinia(pinia);
  queryClient = createQueryClient();
  setBackendReady();
  libraries.anime = [
    entry("anime", 1, "Bocchi the Rock!", 300),
    entry("anime", 2, "akira", 100),
    entry("anime", 3, "Cowboy Bebop", 200),
  ];
  libraries.manga = [entry("manga", 9, "Harbor of Small Stars", 50)];
  ops.fetchLibrary.mockImplementation(async (kind: MediaKind) => libraries[kind]);
  categoryLists.anime = [makeDefaultCategory()];
  categoryLists.manga = [makeDefaultCategory()];
  ops.fetchCategories.mockImplementation(async (kind: MediaKind) => categoryLists[kind]);
  ops.setCategoryMeta.mockResolvedValue(undefined);
  ops.setEntriesCategories.mockResolvedValue(undefined);
  ops.setManyInLibrary.mockResolvedValue(undefined);
  ops.fetchLibraryCheck.mockResolvedValue(makeLibraryCheck());
  ops.fetchUpdateMarks.mockResolvedValue({});
  ops.syncLocalVideos.mockResolvedValue({ added: 0, removed: 0, updated: 0 });
});

afterEach(() => {
  wrapper.unmount();
  queryClient.clear();
  vi.clearAllMocks();
  localStorage.clear();
});

describe("LibraryView", () => {
  it("brings the local videos in when it opens, for anime only, without waiting for them", async () => {
    let done!: (r: { added: number; removed: number; updated: number }) => void;
    ops.syncLocalVideos.mockReturnValue(new Promise((resolve) => (done = resolve)));
    await mountLibrary();
    expect(titles()).toHaveLength(3);
    expect(ops.syncLocalVideos).toHaveBeenCalledOnce();

    const tab = makeCategory({ id: 7, name: "Local videos" });
    categoryLists.anime = [makeDefaultCategory(), tab];
    libraries.anime = [...libraries.anime, entry("anime", 50, "Harbor Walk", 1, [7])];
    done({ added: 1, removed: 0, updated: 0 });
    await flushPromises();
    const tabs = wrapper.findAll('[data-testid="category-tab"]');
    expect(tabs.map((t) => t.text())).toEqual(["Default3", "Local videos1"]);

    useMediaKindStore().set("manga");
    await flushPromises();
    expect(ops.syncLocalVideos).toHaveBeenCalledOnce();
  });

  it("doesn't call the library empty while the first local videos are looked up", async () => {
    libraries.anime = [];
    let fail!: (e: Error) => void;
    ops.syncLocalVideos.mockReturnValue(new Promise((_, reject) => (fail = reject)));
    await mountLibrary();
    expect(wrapper.find('[data-testid="library-empty"]').exists()).toBe(false);
    fail(new ApiError({ kind: "graphql", code: "INTERNAL", message: "x" }));
    await flushPromises();
    expect(wrapper.find('[data-testid="library-empty"]').exists()).toBe(true);
  });

  it("shows the saved entries, newest additions first, without the in-library badge", async () => {
    await mountLibrary();

    expect(ops.fetchLibrary).toHaveBeenCalledWith("anime", expect.anything());
    expect(titles()).toEqual(["Bocchi the Rock!", "Cowboy Bebop", "akira"]);
    expect(wrapper.text()).toContain("3 saved anime");
    expect(wrapper.find('[data-testid="in-library"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="media-card"]').attributes("href")).toBe("/anime/1");
  });

  it("sorts by title or date added, either way, and keeps the sort", async () => {
    await mountLibrary();

    await wrapper.find('[data-testid="library-sort"]').setValue("title");
    expect(titles()).toEqual(["akira", "Bocchi the Rock!", "Cowboy Bebop"]);
    await wrapper.find('[data-action="library-direction"]').trigger("click");
    expect(titles()).toEqual(["Cowboy Bebop", "Bocchi the Rock!", "akira"]);
    expect(wrapper.find('[data-action="library-direction"]').text()).toBe("Z to A");

    // back to the date: newest first again, then flipped
    await wrapper.find('[data-testid="library-sort"]').setValue("added");
    expect(titles()).toEqual(["Bocchi the Rock!", "Cowboy Bebop", "akira"]);
    await wrapper.find('[data-action="library-direction"]').trigger("click");
    expect(titles()).toEqual(["akira", "Cowboy Bebop", "Bocchi the Rock!"]);
    expect(wrapper.find('[data-action="library-direction"]').text()).toBe("Oldest first");
    expect(JSON.parse(localStorage.getItem(LIBRARY_SORT_KEY)!).anime).toEqual({
      by: "added",
      desc: false,
    });
  });

  it("shows the unwatched/unread count on the cards above 0", async () => {
    libraries.anime = [entry("anime", 1, "A", 1, [], 12), entry("anime", 2, "B", 2, [], 0)];
    libraries.manga = [entry("manga", 9, "M", 1, [], 1)];
    await mountLibrary();

    const counts = () =>
      wrapper.findAll('[data-testid="media-card"]').map((c) => {
        const badge = c.find('[data-testid="unread-count"]');
        return badge.exists() ? [badge.text(), badge.attributes("aria-label")] : null;
      });
    expect(counts()).toEqual([null, ["12", "12 unwatched"]]);

    useMediaKindStore().set("manga");
    await flushPromises();
    expect(counts()).toEqual([["1", "1 unread"]]);
  });

  it("sorts by the unwatched count and by last watched, never-watched last", async () => {
    libraries.anime = [
      entry("anime", 1, "A", 1, [], 3, 500),
      entry("anime", 2, "B", 2, [], 9, 0),
      entry("anime", 3, "C", 3, [], 0, 900),
    ];
    await mountLibrary();
    const sortSelect = wrapper.find('[data-testid="library-sort"]');
    expect(sortSelect.findAll("option").map((o) => o.text())).toEqual([
      "Date added",
      "Date fetched",
      "Title",
      "Unwatched",
      "Last watched",
    ]);

    await sortSelect.setValue("unread");
    expect(titles()).toEqual(["B", "A", "C"]);
    expect(wrapper.find('[data-action="library-direction"]').text()).toBe("Most first");
    await wrapper.find('[data-action="library-direction"]').trigger("click");
    expect(titles()).toEqual(["C", "A", "B"]);

    await sortSelect.setValue("lastRead");
    expect(titles()).toEqual(["C", "A", "B"]);
    await wrapper.find('[data-action="library-direction"]').trigger("click");
    expect(titles()).toEqual(["A", "C", "B"]);
    expect(JSON.parse(localStorage.getItem(LIBRARY_SORT_KEY)!).anime).toEqual({
      by: "lastRead",
      desc: false,
    });

    useMediaKindStore().set("manga");
    await flushPromises();
    const options = wrapper.find('[data-testid="library-sort"]').findAll("option");
    expect(options.map((o) => o.text()).slice(3)).toEqual(["Unread", "Last read"]);
  });

  it("sorts by Date fetched, the newest release first, entries without one last", async () => {
    const dec10 = Date.UTC(2026, 11, 10) / 1000;
    const dec14 = Date.UTC(2026, 11, 14) / 1000;
    libraries.manga = [
      entry("manga", 1, "Manga 1", 2, [], 0, 0, dec10),
      entry("manga", 2, "Manga 2", 1, [], 0, 0, dec14),
      entry("manga", 3, "Never opened", 3),
    ];
    useMediaKindStore().set("manga");
    await mountLibrary();

    await wrapper.find('[data-testid="library-sort"]').setValue("released");
    expect(titles()).toEqual(["Manga 2", "Manga 1", "Never opened"]);
    expect(wrapper.find('[data-action="library-direction"]').text()).toBe("Newest first");
    expect(JSON.parse(localStorage.getItem(LIBRARY_SORT_KEY)!).manga).toEqual({
      by: "released",
      desc: true,
    });

    await wrapper.find('[data-action="library-direction"]').trigger("click");
    expect(titles()).toEqual(["Manga 1", "Manga 2", "Never opened"]);
    expect(wrapper.find('[data-action="library-direction"]').text()).toBe("Oldest first");

    // the date on hover, under the title; none without one
    const cards = wrapper.findAll('[data-testid="media-card"]');
    expect(cards[0]!.attributes("title")).toBe(
      `Manga 1\nReleased ${new Date(dec10 * 1000).toLocaleDateString()}`,
    );
    expect(cards[2]!.attributes("title")).toBe("Never opened");
  });

  it("re-sorts by Date fetched when the library comes back with newer releases", async () => {
    libraries.anime = [
      entry("anime", 1, "A", 1, [], 0, 0, 100),
      entry("anime", 2, "B", 2, [], 0, 0, 200),
    ];
    await mountLibrary();
    await wrapper.find('[data-testid="library-sort"]').setValue("released");
    expect(titles()).toEqual(["B", "A"]);

    // a library update found a new episode of A
    libraries.anime = [{ ...libraries.anime[0]!, releasedAt: 300 }, libraries.anime[1]!];
    await queryClient.invalidateQueries();
    await flushPromises();
    expect(titles()).toEqual(["A", "B"]);
  });

  it("searches titles and shows only unwatched, downloaded or started ones, kept per kind", async () => {
    libraries.anime = [
      { ...entry("anime", 1, "Harbor Lights", 300, [], 4), downloadCount: 2 },
      entry("anime", 2, "Quiet Harbor", 200, [], 0, 1_700_000_000),
      entry("anime", 3, "Paper Moon", 100, [], 2, 1_700_000_100),
    ];
    await mountLibrary();
    const search = wrapper.find('[data-testid="library-search"]');

    await search.setValue("harbor");
    expect(titles()).toEqual(["Harbor Lights", "Quiet Harbor"]);
    expect(wrapper.find('[data-testid="library-shown"]').text()).toBe("2 titles shown");
    await search.setValue("");

    await openMenu("library-filters");
    await pick('[data-testid="library-filter-unread"]');
    expect(titles()).toEqual(["Harbor Lights", "Paper Moon"]);
    expect(
      document.body.querySelector('[data-testid="library-filter-unread"]')!.parentElement!
        .textContent,
    ).toContain("Unwatched");
    await pick('[data-testid="library-filter-started"]');
    expect(titles()).toEqual(["Paper Moon"]);
    await pick('[data-testid="library-filter-downloaded"]');
    expect(titles()).toEqual([]);
    expect(wrapper.find('[data-testid="library-no-match"]').exists()).toBe(true);
    expect(JSON.parse(localStorage.getItem(LIBRARY_FILTERS_KEY)!).anime).toEqual({
      unread: true,
      downloaded: true,
      started: true,
    });

    // the manga library has its own filters, and the search is cleared on the switch
    await search.setValue("moon");
    useMediaKindStore().set("manga");
    await flushPromises();
    expect(titles()).toEqual(["Harbor of Small Stars"]);
    expect((wrapper.find('[data-testid="library-search"]').element as HTMLInputElement).value).toBe(
      "",
    );
    useMediaKindStore().set("anime");
    await flushPromises();
    expect(titles()).toEqual([]);

    await wrapper
      .find('[data-testid="library-no-match"] [data-action="clear-library-filters"]')
      .trigger("click");
    expect(titles()).toEqual(["Harbor Lights", "Quiet Harbor", "Paper Moon"]);
    expect(wrapper.find('[data-testid="library-shown"]').exists()).toBe(false);
  });

  it("shows the other kind's library after the switch", async () => {
    await mountLibrary();

    useMediaKindStore().set("manga");
    await flushPromises();

    expect(ops.fetchLibrary).toHaveBeenLastCalledWith("manga", expect.anything());
    expect(titles()).toEqual(["Harbor of Small Stars"]);
    expect(wrapper.text()).toContain("1 saved manga");
  });

  it("links an empty library to Browse", async () => {
    libraries.anime = [];
    await mountLibrary();

    const empty = wrapper.find('[data-testid="library-empty"]');
    expect(empty.text()).toContain("Your anime library is empty.");
    expect(empty.find('[data-action="browse"]').attributes("href")).toBe("/browse");
    expect(wrapper.find('[data-testid="library-grid"]').exists()).toBe(false);
  });

  it("shows an error with a retry", async () => {
    ops.fetchLibrary.mockRejectedValueOnce(
      new ApiError({ kind: "graphql", code: "INTERNAL", message: "boom" }),
    );
    await mountLibrary();

    expect(wrapper.text()).toContain("Couldn't load your anime library");
    await wrapper.find('[role="alert"] button').trigger("click");
    await flushPromises();
    expect(titles()).toHaveLength(3);
  });

  describe("categories", () => {
    const tabs = () =>
      wrapper
        .findAll('[data-testid="category-tab"]')
        .map((t) => [t.find(".tab-name").text(), t.find(".tab-count").text()]);
    const bodyButton = (action: string) =>
      document.body.querySelector<HTMLButtonElement>(`[data-action="${action}"]`)!;

    beforeEach(() => {
      categoryLists.anime = [
        makeDefaultCategory(),
        makeCategory({ id: 1, order: 1, name: "Watching" }),
        makeCategory({
          id: 2,
          order: 2,
          name: "Later",
          meta: [{ key: "madoyomi.library.sort", value: "title:asc" }],
        }),
      ];
      libraries.anime = [
        entry("anime", 1, "Bocchi the Rock!", 300, [1]),
        entry("anime", 2, "akira", 100, [1, 2]),
        entry("anime", 3, "Cowboy Bebop", 200),
        entry("anime", 4, "Hollow Bell Valley", 400, [2]),
      ];
    });

    it("shows a tab per category with its count, Default only while it holds entries", async () => {
      await mountLibrary();

      expect(tabs()).toEqual([
        ["Default", "1"],
        ["Watching", "2"],
        ["Later", "2"],
      ]);
      expect(titles()).toEqual(["Cowboy Bebop"]);
      expect(wrapper.text()).toContain("4 saved anime");

      await wrapper.findAll('[data-testid="category-tab"]')[1]!.trigger("click");
      expect(titles()).toEqual(["Bocchi the Rock!", "akira"]);
      expect(JSON.parse(localStorage.getItem(LIBRARY_CATEGORY_KEY)!).anime).toBe(1);

      // with every entry in a category, Default's tab goes
      libraries.anime = libraries.anime.map((e) => (e.id === 3 ? { ...e, categoryIds: [2] } : e));
      await queryClient.invalidateQueries();
      await flushPromises();
      expect(tabs().map((t) => t[0])).toEqual(["Watching", "Later"]);
    });

    it("opens the remembered tab, and moves between tabs with the arrow keys", async () => {
      localStorage.setItem(LIBRARY_CATEGORY_KEY, JSON.stringify({ anime: 2 }));
      await mountLibrary();

      expect(wrapper.find('[aria-selected="true"]').text()).toContain("Later");
      await wrapper.find('[role="tablist"]').trigger("keydown", { key: "ArrowRight" });
      expect(wrapper.find('[aria-selected="true"]').text()).toContain("Default");
      await wrapper.find('[role="tablist"]').trigger("keydown", { key: "ArrowLeft" });
      expect(wrapper.find('[aria-selected="true"]').text()).toContain("Later");
    });

    it("keeps a sort per category in its meta, and a category without one uses the last chosen", async () => {
      localStorage.setItem(LIBRARY_CATEGORY_KEY, JSON.stringify({ anime: 2 }));
      await mountLibrary();

      // Later's own sort: by title, A to Z
      expect(titles()).toEqual(["akira", "Hollow Bell Valley"]);
      expect(wrapper.find('[data-action="library-direction"]').text()).toBe("A to Z");

      await wrapper.find('[data-action="library-direction"]').trigger("click");
      expect(titles()).toEqual(["Hollow Bell Valley", "akira"]);
      expect(ops.setCategoryMeta).toHaveBeenLastCalledWith(
        "anime",
        2,
        "madoyomi.library.sort",
        "title:desc",
      );

      // Watching has none: the last chosen one (title, Z to A) until it gets its own
      await wrapper.findAll('[data-testid="category-tab"]')[1]!.trigger("click");
      expect(titles()).toEqual(["Bocchi the Rock!", "akira"]);
      await wrapper.find('[data-testid="library-sort"]').setValue("added");
      expect(titles()).toEqual(["Bocchi the Rock!", "akira"]);
      expect(ops.setCategoryMeta).toHaveBeenLastCalledWith(
        "anime",
        1,
        "madoyomi.library.sort",
        "added:desc",
      );
      // Later kept its own
      await wrapper.findAll('[data-testid="category-tab"]')[2]!.trigger("click");
      expect(titles()).toEqual(["Hollow Bell Valley", "akira"]);
    });

    it("reads and writes a category's own Date fetched sort", async () => {
      categoryLists.anime[1] = makeCategory({
        id: 1,
        order: 1,
        name: "Watching",
        meta: [{ key: "madoyomi.library.sort", value: "released:desc" }],
      });
      libraries.anime = [
        entry("anime", 1, "Quiet Lantern", 300, [1]),
        entry("anime", 2, "Paper Comet", 100, [1], 0, 0, 900),
        entry("anime", 3, "Outside", 200),
      ];
      localStorage.setItem(LIBRARY_CATEGORY_KEY, JSON.stringify({ anime: 1 }));
      await mountLibrary();

      expect(wrapper.find<HTMLSelectElement>('[data-testid="library-sort"]').element.value).toBe(
        "released",
      );
      expect(titles()).toEqual(["Paper Comet", "Quiet Lantern"]);

      await wrapper.find('[data-action="library-direction"]').trigger("click");
      expect(ops.setCategoryMeta).toHaveBeenLastCalledWith(
        "anime",
        1,
        "madoyomi.library.sort",
        "released:asc",
      );
      // without a date still last
      expect(titles()).toEqual(["Paper Comet", "Quiet Lantern"]);
    });

    it("selects entries by click and Shift+click, and sets their categories at once", async () => {
      localStorage.setItem(LIBRARY_CATEGORY_KEY, JSON.stringify({ anime: 1 }));
      libraries.anime[2]!.categoryIds = [1];
      await mountLibrary();
      // Watching, newest first: Bocchi (300), Cowboy (200), akira (100)
      expect(titles()).toEqual(["Bocchi the Rock!", "Cowboy Bebop", "akira"]);

      await startSelecting();
      const cards = () => wrapper.findAll('[data-testid="media-card"]');
      expect(cards()[0]!.element.tagName).toBe("BUTTON");
      await cards()[0]!.trigger("click");
      await cards()[2]!.trigger("click", { shiftKey: true });
      expect(wrapper.find('[data-testid="selected-count"]').text()).toBe("3 selected");
      await cards()[1]!.trigger("click");
      expect(wrapper.find('[data-testid="selected-count"]').text()).toBe("2 selected");
      expect(cards()[1]!.attributes("aria-pressed")).toBe("false");

      await wrapper.find('[data-action="set-categories"]').trigger("click");
      await flushPromises();
      const choices = [
        ...document.body.querySelectorAll<HTMLInputElement>('[data-testid="picker-choice"] input'),
      ];
      // Bocchi and akira: both in Watching, only akira in Later
      expect(choices.map((c) => c.dataset.state)).toEqual(["all", "some"]);
      choices[1]!.click();
      choices[0]!.click();
      bodyButton("picker-save").click();
      await flushPromises();

      expect(ops.setEntriesCategories).toHaveBeenCalledWith("anime", [1, 2], {
        addToCategories: [2],
        removeFromCategories: [1],
      });
      expect(wrapper.find('[data-testid="library-bulk"]').exists()).toBe(false);
    });

    it("removes the selected entries from the library after a second click", async () => {
      await mountLibrary();
      await wrapper.findAll('[data-testid="category-tab"]')[1]!.trigger("click");
      await startSelecting();
      await wrapper.find('[data-action="select-all"]').trigger("click");
      expect(wrapper.find('[data-testid="selected-count"]').text()).toBe("2 selected");

      await wrapper.find('[data-action="remove-selected"]').trigger("click");
      expect(ops.setManyInLibrary).not.toHaveBeenCalled();
      expect(wrapper.find('[data-action="remove-selected"]').text()).toBe("Remove 2 entries?");
      await wrapper.find('[data-action="remove-selected"]').trigger("click");
      await flushPromises();

      expect(ops.setManyInLibrary).toHaveBeenCalledWith("anime", [1, 2], false);
      expect(wrapper.find('[data-testid="library-bulk"]').exists()).toBe(false);
    });

    it("ends the selection with Esc, and cards link to the details again", async () => {
      await mountLibrary();
      await startSelecting();
      await wrapper.find('[data-testid="media-card"]').trigger("click");
      await wrapper.find(".body").trigger("keydown", { key: "Escape" });

      expect(wrapper.find('[data-testid="library-bulk"]').exists()).toBe(false);
      expect(wrapper.find('[data-testid="media-card"]').attributes("href")).toBe("/anime/3");
    });
  });

  describe("library updates", () => {
    it("starts a check of the kind's library, or of the open tab, and shows the running check with Stop", async () => {
      ops.startLibraryUpdate.mockResolvedValue(
        makeLibraryCheck({ running: true, total: 3, done: 1 }),
      );
      await mountLibrary();
      await openMenu("library-more");
      expect(document.body.querySelector('[data-action="select"]')).not.toBeNull();
      expect(document.body.querySelector('[data-action="update-category"]')).toBeNull();

      await wrapper.find('[data-action="update-library"]').trigger("click");
      await flushPromises();
      expect(ops.startLibraryUpdate).toHaveBeenCalledWith("anime", undefined);
      expect(wrapper.find('[data-testid="update-progress"]').text()).toBe("Checking 1 of 3…");
      expect(wrapper.find('[data-action="stop-update"]').exists()).toBe(true);
      expect(wrapper.find('[data-action="update-library"]').exists()).toBe(false);
    });

    it("has Update <tab> for the open category", async () => {
      categoryLists.anime = [
        makeDefaultCategory(),
        makeCategory({ id: 1, order: 1, name: "Watching" }),
      ];
      libraries.anime = libraries.anime.map((e) => (e.id === 1 ? { ...e, categoryIds: [1] } : e));
      localStorage.setItem(LIBRARY_CATEGORY_KEY, JSON.stringify({ anime: 1 }));
      ops.startLibraryUpdate.mockResolvedValue(makeLibraryCheck({ running: true, total: 1 }));
      await mountLibrary();

      await openMenu("library-more");
      const item = document.body.querySelector('[data-action="update-category"]')!;
      expect(item.textContent!.trim()).toBe("Update Watching");
      await pick('[data-action="update-category"]');
      expect(ops.startLibraryUpdate).toHaveBeenCalledWith("anime", 1);
    });

    it("shows the New mark on the cards a check found new items in", async () => {
      ops.fetchUpdateMarks.mockResolvedValue({ 1: 2 });
      await mountLibrary();

      const marked = wrapper
        .findAll('[data-testid="media-card"]')
        .filter((c) => c.find('[data-testid="new-count"]').exists())
        .map((c) => [c.attributes("title"), c.find('[data-testid="new-count"]').text()]);
      expect(marked).toEqual([["Bocchi the Rock!", "2 new"]]);
      expect(ops.fetchUpdateMarks).toHaveBeenCalledWith("anime", expect.anything());
    });
  });
});
