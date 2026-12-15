import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia, type Pinia } from "pinia";
import { flushPromises, type VueWrapper } from "@vue/test-utils";
import type { QueryClient } from "@tanstack/vue-query";
import type { Router } from "vue-router";

import { createQueryClient } from "../../api/realtime";
import { ApiError } from "../../api/client";
import type { BrowseParams } from "../../api/operations/sources";
import type { Source, SourcePage } from "../../api/types";
import { GLOBAL_SEARCH_KEY } from "../../stores/globalSearch";
import { useMediaKindStore } from "../../stores/mediaKind";
import { PINNED_SOURCES_KEY } from "../../stores/pinnedSources";
import { useSourceBrowseStore } from "../../stores/sourceBrowse";
import { makePage, makeSource } from "../../test/fixtures";
import { createTestRouter, mountView, setBackendReady } from "../../test/mountView";

const ops = vi.hoisted(() => ({ fetchSources: vi.fn(), browseSource: vi.fn() }));

vi.mock("../../api/operations", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  ...ops,
}));

import GlobalSearchView from "../GlobalSearchView.vue";

/* Global search against mocked `fetchSources` and `browseSource`. Made-up sources only. */
const ext = (name: string, isTrusted = true, isLoaded = true) => ({
  pkgName: `x.${name.toLowerCase().replace(/ /g, "")}`,
  name,
  isTrusted,
  isLoaded,
});
const alder = makeSource({ id: "11", name: "Alder Anime", lang: "all", extension: ext("Alder") });
const aspen = makeSource({ id: "10", name: "Aspen Anime", lang: "en", extension: ext("Aspen") });
const amber = makeSource({ id: "12", name: "Amber Anime", lang: "es", extension: ext("Amber") });
const stranger = makeSource({
  id: "14",
  name: "Stranger",
  lang: "en",
  extension: ext("Stranger", false, false),
});
const broken = makeSource({
  id: "15",
  name: "Broken",
  lang: "en",
  extension: ext("Broken", true, false),
});
const local = makeSource({
  kind: "manga",
  id: "0",
  name: "Local source",
  lang: "localsourcelang",
  extension: ext("Local Source", false, false),
});
const maple = makeSource({ kind: "manga", id: "21", name: "Maple Manga", extension: ext("Maple") });

let lists: Record<string, Source[]>;
/** Each source's answer, by id; a source without one answers with nothing. */
let answers: Record<string, (p: BrowseParams) => Promise<SourcePage>>;
/** Answers held back by a test, settled in afterEach so the shared limiter never stays busy. */
let held: (() => void)[];
let pinia: Pinia;
let queryClient: QueryClient;
let router: Router;
let wrapper: VueWrapper;

function hold(page: SourcePage) {
  let release!: () => void;
  const promise = new Promise<SourcePage>((resolve) => (release = () => resolve(page)));
  held.push(release);
  return { promise, release };
}

async function mountSearch(path = "/browse/search?q=comet") {
  router = createTestRouter();
  await router.push(path);
  wrapper = mountView(GlobalSearchView, { pinia, queryClient, router });
  await flushPromises();
}

const rows = () =>
  wrapper
    .findAll('[data-testid="search-row"]')
    .map((r) => [r.find('[data-action="open-source"]').text(), r.attributes("data-state")]);
const row = (id: string) => wrapper.find(`[data-testid="search-row"][data-id="${id}"]`);
const searched = () =>
  ops.browseSource.mock.calls.map(
    ([p]) => `${(p as BrowseParams).kind}:${(p as BrowseParams).sourceId}`,
  );

beforeEach(() => {
  localStorage.clear();
  pinia = createPinia();
  setActivePinia(pinia);
  queryClient = createQueryClient();
  setBackendReady();
  held = [];
  lists = { anime: [aspen, alder, amber, stranger, broken], manga: [local, maple] };
  answers = {
    [alder.id]: async () => makePage(100, 2, true),
    [aspen.id]: async () => makePage(200, 3, false),
    [maple.id]: async () => makePage(300, 1, false, "manga"),
  };
  ops.fetchSources.mockReset();
  ops.fetchSources.mockImplementation(async (kind: string) => lists[kind]);
  ops.browseSource.mockReset();
  ops.browseSource.mockImplementation(
    (p: BrowseParams) =>
      answers[p.sourceId]?.(p) ?? Promise.resolve({ items: [], hasNextPage: false }),
  );
});

afterEach(async () => {
  held.forEach((release) => release());
  await flushPromises();
  wrapper?.unmount();
  queryClient.clear();
});

describe("GlobalSearchView", () => {
  it("asks nothing without a query", async () => {
    await mountSearch("/browse/search");

    expect(wrapper.find('[data-testid="search-prompt"]').text()).toContain(
      "search all your anime sources",
    );
    expect(ops.browseSource).not.toHaveBeenCalled();

    await mountSearch("/browse/search?q=%20%20");
    expect(ops.browseSource).not.toHaveBeenCalled();
  });

  it("searches page 1 of every usable source, in Browse's order, the others listed last", async () => {
    await mountSearch();

    expect(ops.browseSource).toHaveBeenCalledWith({
      kind: "anime",
      sourceId: alder.id,
      type: "SEARCH",
      page: 1,
      query: "comet",
    });
    expect(searched().sort()).toEqual(["anime:10", "anime:11", "anime:12"]);
    expect(rows()).toEqual([
      ["Alder Anime", "results"],
      ["Aspen Anime", "results"],
      ["Amber Anime", "empty"],
    ]);
    expect(row(aspen.id).findAll('[data-testid="media-card"]')).toHaveLength(3);
    expect(row(amber.id).text()).toContain("Nothing found");
    // the box shows the query
    expect(
      wrapper.find<HTMLInputElement>('[data-testid="global-search-input"]').element.value,
    ).toBe("comet");

    const unusable = wrapper.findAll('[data-testid="search-row-unusable"]');
    expect(unusable.map((r) => [r.attributes("data-id"), r.attributes("data-access")])).toEqual([
      [broken.id, "notLoaded"],
      [stranger.id, "untrusted"],
    ]);
    expect(unusable[1]!.text()).toContain("Not searched: Untrusted");
    expect(unusable[1]!.find('[data-action="open-extensions"]').exists()).toBe(true);
  });

  it("searches the built-in Local source too, last", async () => {
    useMediaKindStore().set("manga");
    await mountSearch();

    expect(searched().sort()).toEqual(["manga:0", "manga:21"]);
    expect(rows().map((r) => r[0])).toEqual(["Maple Manga", "Local source"]);
    expect(wrapper.find('[data-testid="search-row-unusable"]').exists()).toBe(false);
  });

  it("fills each row in as its source answers", async () => {
    const slow = hold(makePage(400, 1, false));
    answers[amber.id] = () => slow.promise;
    await mountSearch();

    expect(rows()).toEqual([
      ["Alder Anime", "results"],
      ["Aspen Anime", "results"],
      ["Amber Anime", "loading"],
    ]);
    expect(row(amber.id).text()).toContain("Searching");

    slow.release();
    await flushPromises();
    expect(row(amber.id).attributes("data-state")).toBe("results");
  });

  it("shows one source's error in its row, with a retry of that source only", async () => {
    let fail = true;
    answers[alder.id] = async () => {
      if (fail) throw new ApiError({ kind: "graphql", code: "SOURCE_FAILED", message: "HTTP 503" });
      return makePage(100, 2, true);
    };
    await mountSearch();

    expect(rows()).toEqual([
      ["Alder Anime", "error"],
      ["Aspen Anime", "results"],
      ["Amber Anime", "empty"],
    ]);
    expect(row(alder.id).text()).toContain("Couldn't search Alder Anime");
    expect(row(alder.id).text()).toContain("HTTP 503");

    fail = false;
    ops.browseSource.mockClear();
    await row(alder.id).find(".error-notice button").trigger("click");
    await flushPromises();
    expect(searched()).toEqual(["anime:11"]);
    expect(row(alder.id).attributes("data-state")).toBe("results");
  });

  it("asks at most 5 sources at once", async () => {
    lists.anime = Array.from({ length: 8 }, (_, i) =>
      makeSource({ id: String(50 + i), name: `Source ${i}`, extension: ext(`Source ${i}`) }),
    );
    const pending = lists.anime.map(() => hold({ items: [], hasNextPage: false }));
    lists.anime.forEach((s, i) => (answers[s.id] = () => pending[i]!.promise));
    await mountSearch();

    expect(ops.browseSource).toHaveBeenCalledTimes(5);
    pending[0]!.release();
    pending[1]!.release();
    await flushPromises();
    expect(ops.browseSource).toHaveBeenCalledTimes(7);
    pending.forEach((p) => p.release());
    await flushPromises();
    expect(ops.browseSource).toHaveBeenCalledTimes(8);
  });

  it("searches the other kind's sources for the same query when the switch flips", async () => {
    await mountSearch();
    ops.browseSource.mockClear();

    useMediaKindStore().set("manga");
    await flushPromises();
    expect(searched().sort()).toEqual(["manga:0", "manga:21"]);
    expect(ops.browseSource.mock.calls.every(([p]) => (p as BrowseParams).query === "comet")).toBe(
      true,
    );
    expect(rows().map((r) => r[0])).toEqual(["Maple Manga", "Local source"]);
    expect(router.currentRoute.value.query).toEqual({ q: "comet" });

    // and back: the anime rows come from the cache
    ops.browseSource.mockClear();
    useMediaKindStore().set("anime");
    await flushPromises();
    expect(ops.browseSource).not.toHaveBeenCalled();
    expect(rows().map((r) => r[0])).toEqual(["Alder Anime", "Aspen Anime", "Amber Anime"]);
  });

  it("searches a new query from its own box", async () => {
    await mountSearch();
    ops.browseSource.mockClear();

    await wrapper.find('[data-testid="global-search-input"]').setValue(" lantern ");
    await wrapper.find("form.global-search").trigger("submit");
    await flushPromises();

    expect(router.currentRoute.value.query).toEqual({ q: "lantern" });
    expect(searched().sort()).toEqual(["anime:10", "anime:11", "anime:12"]);
    expect(
      ops.browseSource.mock.calls.every(([p]) => (p as BrowseParams).query === "lantern"),
    ).toBe(true);
  });

  describe("Pinned only", () => {
    const toggle = () => wrapper.find('[data-testid="search-pinned-only"]');

    it("shows a hint to pin sources when none are pinned", async () => {
      await mountSearch();
      ops.browseSource.mockClear();

      await toggle().trigger("click");
      await flushPromises();
      expect(wrapper.find('[data-testid="search-no-pins"]').text()).toContain("Pin sources in");
      expect(wrapper.find('[data-testid="search-no-pins"] a').attributes("href")).toBe("/browse");
      expect(rows()).toEqual([]);
      expect(ops.browseSource).not.toHaveBeenCalled();
    });

    it("searches only the pinned sources, first, kept per kind, and reuses their answers when turned off", async () => {
      localStorage.setItem(PINNED_SOURCES_KEY, JSON.stringify({ anime: [amber.id], manga: [] }));
      localStorage.setItem(
        GLOBAL_SEARCH_KEY,
        JSON.stringify({ anime: { pinnedOnly: true, hideEmpty: false } }),
      );
      await mountSearch();

      expect(toggle().attributes("data-state")).toBe("checked");
      expect(searched()).toEqual(["anime:12"]);
      expect(rows().map((r) => r[0])).toEqual(["Amber Anime"]);

      // manga keeps its own (off)
      useMediaKindStore().set("manga");
      await flushPromises();
      expect(toggle().attributes("data-state")).toBe("unchecked");
      useMediaKindStore().set("anime");
      await flushPromises();

      // off: the rest are searched, the pinned row first, from the cache
      ops.browseSource.mockClear();
      await toggle().trigger("click");
      await flushPromises();
      expect(searched().sort()).toEqual(["anime:10", "anime:11"]);
      expect(rows().map((r) => r[0])).toEqual(["Amber Anime", "Alder Anime", "Aspen Anime"]);
      expect(JSON.parse(localStorage.getItem(GLOBAL_SEARCH_KEY)!)).toEqual({
        anime: { pinnedOnly: false, hideEmpty: false },
        manga: { pinnedOnly: false, hideEmpty: false },
      });
    });
  });

  it("hides the rows of sources with no results when asked, and remembers it", async () => {
    await mountSearch();
    expect(rows().map((r) => r[0])).toContain("Amber Anime");

    await wrapper.find('[data-testid="search-hide-empty"]').trigger("click");
    await flushPromises();
    expect(rows().map((r) => r[0])).toEqual(["Alder Anime", "Aspen Anime"]);
    expect(JSON.parse(localStorage.getItem(GLOBAL_SEARCH_KEY)!).anime.hideEmpty).toBe(true);

    // nothing anywhere: says so
    answers = {};
    await wrapper.find('[data-testid="global-search-input"]').setValue("nothing");
    await wrapper.find("form.global-search").trigger("submit");
    await flushPromises();
    expect(rows()).toEqual([]);
    expect(wrapper.find('[data-testid="search-all-empty"]').exists()).toBe(true);
  });

  it("opens a row's source on its Search tab with the query", async () => {
    await mountSearch();

    await row(aspen.id).find('[data-action="open-source"]').trigger("click");
    await flushPromises();

    expect(router.currentRoute.value.path).toBe(`/browse/${aspen.id}`);
    const page = useSourceBrowseStore().page("anime", aspen.id);
    expect(page.tab).toBe("SEARCH");
    expect(page.query).toBe("comet");
  });
});
