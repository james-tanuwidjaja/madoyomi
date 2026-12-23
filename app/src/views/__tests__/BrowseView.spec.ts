import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia, type Pinia } from "pinia";
import { flushPromises, type VueWrapper } from "@vue/test-utils";
import type { QueryClient } from "@tanstack/vue-query";

import { createQueryClient } from "../../api/realtime";
import { LOCAL_VIDEOS_SOURCE_ID, type Source } from "../../api/types";
import { useExtensionFiltersStore } from "../../stores/extensionFilters";
import { useMediaKindStore } from "../../stores/mediaKind";
import { PINNED_SOURCES_KEY } from "../../stores/pinnedSources";
import { makeLocalVideos, makeSource } from "../../test/fixtures";
import { createTestRouter, mountView, setBackendReady } from "../../test/mountView";

const ops = vi.hoisted(() => ({ fetchSources: vi.fn() }));

vi.mock("../../api/operations", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  ...ops,
}));

import BrowseView from "../BrowseView.vue";

const aspenanime = makeSource();
const alderanime = makeSource({ id: "11", name: "Alder Anime", lang: "all" });
const flv = makeSource({ id: "12", name: "Amber Anime", lang: "es" });
const juniperanime = makeSource({ id: "13", name: "Juniper Anime", lang: "es" });
const stranger = makeSource({
  id: "14",
  name: "Stranger",
  extension: { pkgName: "x.stranger", name: "Stranger", isTrusted: false, isLoaded: false },
  supportsLatest: null,
  isConfigurable: null,
});
const broken = makeSource({
  id: "15",
  name: "Broken",
  extension: { pkgName: "x.broken", name: "Broken", isTrusted: true, isLoaded: false },
});
// upstream's Local source: its fake extension has no signature, so it reads as untrusted
const local = makeSource({
  kind: "manga",
  id: "0",
  name: "Local source",
  lang: "localsourcelang",
  baseUrl: null,
  extension: {
    pkgName: "eu.kanade.tachiyomi.source.local",
    name: "Local Source",
    isTrusted: false,
    isLoaded: false,
  },
});
const localVideos = makeLocalVideos();
const maplemanga = makeSource({
  kind: "manga",
  id: "21",
  name: "Maple Manga",
  extension: {
    pkgName: "eu.kanade.tachiyomi.extension.en.maplemanga",
    name: "Maple Manga",
    isTrusted: true,
    isLoaded: true,
  },
});

let lists: Record<string, Source[]>;
let pinia: Pinia;
let queryClient: QueryClient;
let wrapper: VueWrapper;

async function mountBrowse() {
  wrapper = mountView(BrowseView, { pinia, queryClient });
  await flushPromises();
}

const groups = () =>
  wrapper.findAll('[data-testid="source-group"]').map((g) => ({
    key: g.attributes("data-group"),
    title: g.find("h2").text(),
    names: g.findAll(".row-title").map((n) => n.text()),
  }));
const row = (id: string) => wrapper.find(`[data-testid="source-row"][data-id="${id}"]`);

beforeEach(() => {
  localStorage.clear();
  pinia = createPinia();
  setActivePinia(pinia);
  queryClient = createQueryClient();
  setBackendReady();
  lists = {
    anime: [aspenanime, alderanime, flv, juniperanime, stranger, broken],
    manga: [local, maplemanga],
  };
  ops.fetchSources.mockReset();
  ops.fetchSources.mockImplementation(async (kind: string) => lists[kind]);
});

afterEach(() => {
  wrapper?.unmount();
  queryClient.clear();
});

describe("BrowseView", () => {
  it("groups the current kind's sources by language, multi-language first, by name", async () => {
    await mountBrowse();

    expect(ops.fetchSources).toHaveBeenCalledWith("anime", expect.anything());
    expect(groups()).toEqual([
      { key: "lang:all", title: "All languages", names: ["Alder Anime"] },
      { key: "lang:en", title: "EN", names: ["Aspen Anime", "Broken", "Stranger"] },
      { key: "lang:es", title: "ES", names: ["Amber Anime", "Juniper Anime"] },
    ]);
    expect(row(aspenanime.id).find("a").attributes("href")).toBe(`/browse/${aspenanime.id}`);
  });

  it("pins sources to the top, in pin order, and keeps the pins across sessions", async () => {
    await mountBrowse();

    await row(flv.id).find('[data-action="pin"]').trigger("click");
    await row(aspenanime.id).find('[data-action="pin"]').trigger("click");

    expect(groups()[0]).toEqual({
      key: "pinned",
      title: "Pinned",
      names: ["Amber Anime", "Aspen Anime"],
    });
    // a pinned source shows once, with its language
    expect(
      groups()
        .flatMap((g) => g.names)
        .filter((n) => n === "Aspen Anime"),
    ).toHaveLength(1);
    expect(row(flv.id).find(".row-sub").text()).toContain("ES");
    expect(row(flv.id).find('[data-action="pin"]').attributes("aria-pressed")).toBe("true");
    expect(JSON.parse(localStorage.getItem(PINNED_SOURCES_KEY)!)).toEqual({
      anime: [flv.id, aspenanime.id],
      manga: [],
    });

    // a new session reads them back
    wrapper.unmount();
    pinia = createPinia();
    setActivePinia(pinia);
    setBackendReady();
    await mountBrowse();
    expect(groups()[0].names).toEqual(["Amber Anime", "Aspen Anime"]);

    // unpinned, it goes back to its language
    await row(flv.id).find('[data-action="pin"]').trigger("click");
    expect(groups()[0].names).toEqual(["Aspen Anime"]);
    expect(groups().find((g) => g.key === "lang:es")?.names).toEqual([
      "Amber Anime",
      "Juniper Anime",
    ]);
  });

  it("keeps pins per kind", async () => {
    await mountBrowse();
    await row(aspenanime.id).find('[data-action="pin"]').trigger("click");

    useMediaKindStore().set("manga");
    await flushPromises();

    expect(groups().map((g) => g.key)).not.toContain("pinned");
  });

  it("shows the Local source as built in, never as untrusted, and browsable", async () => {
    useMediaKindStore().set("manga");
    await mountBrowse();

    expect(groups()).toEqual([
      { key: "lang:en", title: "EN", names: ["Maple Manga"] },
      { key: "builtIn", title: "Built in", names: ["Local source"] },
    ]);
    const localRow = row("0");
    expect(localRow.attributes("data-access")).toBe("builtIn");
    expect(localRow.text()).toContain("Built in");
    expect(localRow.text()).not.toContain("Untrusted");
    expect(localRow.find("a").attributes("href")).toBe("/browse/0");
  });

  it("doesn't open a source the backend can't use, and points to Extensions instead", async () => {
    await mountBrowse();

    const untrusted = row(stranger.id);
    expect(untrusted.attributes("data-access")).toBe("untrusted");
    expect(untrusted.find(".badge.warn").text()).toBe("Untrusted");
    expect(untrusted.find("a").exists()).toBe(false);
    expect(row(broken.id).find(".badge.warn").text()).toBe("Not loaded");
    expect(row(broken.id).find("a").exists()).toBe(false);

    const router = wrapper.vm.$router;
    await untrusted.find('[data-action="open-extensions"]').trigger("click");
    await flushPromises();

    expect(router.currentRoute.value.path).toBe("/extensions");
    const filters = useExtensionFiltersStore();
    expect(filters.tab).toBe("installed");
    expect(filters.search).toBe("x.stranger");
  });

  it("links a configurable source to its settings", async () => {
    lists.anime = [
      makeSource({ id: "21", name: "Kestrel Anime", isConfigurable: true }),
      aspenanime,
    ];
    await mountBrowse();

    expect(row("21").find('[data-action="source-settings"]').attributes("href")).toBe(
      "/settings/source/21",
    );
    expect(row(aspenanime.id).find('[data-action="source-settings"]').exists()).toBe(false);
  });

  it("says when there are no sources yet", async () => {
    lists.anime = [];
    await mountBrowse();

    expect(wrapper.find('[data-testid="sources-empty"]').text()).toContain(
      "No anime extensions yet",
    );
  });

  it("lists Local videos as built in, and still points to Extensions while there is nothing else", async () => {
    lists.anime = [localVideos];
    await mountBrowse();

    expect(groups()).toEqual([{ key: "builtIn", title: "Built in", names: ["Local videos"] }]);
    const localRow = row(LOCAL_VIDEOS_SOURCE_ID);
    expect(localRow.text()).toContain("Your own video files");
    expect(localRow.text()).not.toContain("Untrusted");
    expect(localRow.find("a").attributes("href")).toBe(`/browse/${LOCAL_VIDEOS_SOURCE_ID}`);
    expect(wrapper.find('[data-testid="sources-empty"]').exists()).toBe(true);

    lists.anime = [aspenanime, localVideos];
    await queryClient.invalidateQueries();
    await flushPromises();
    expect(groups().map((g) => g.names)).toEqual([["Aspen Anime"], ["Local videos"]]);
    expect(wrapper.find('[data-testid="sources-empty"]').exists()).toBe(false);
  });

  describe("search all sources", () => {
    it("opens global search with the trimmed query, and ignores an empty box", async () => {
      const router = createTestRouter();
      await router.push("/browse");
      wrapper = mountView(BrowseView, { pinia, queryClient, router });
      await flushPromises();

      const input = wrapper.find('[data-testid="global-search-input"]');
      expect(input.attributes("placeholder")).toBe("Search all anime sources");

      await input.setValue("   ");
      await wrapper.find("form.global-search").trigger("submit");
      await flushPromises();
      expect(router.currentRoute.value.path).toBe("/browse");

      await input.setValue("  paper comet ");
      await wrapper.find("form.global-search").trigger("submit");
      await flushPromises();
      expect(router.currentRoute.value.name).toBe("global-search");
      expect(router.currentRoute.value.query).toEqual({ q: "paper comet" });
    });

    it("names the kind the switch is on", async () => {
      useMediaKindStore().set("manga");
      await mountBrowse();
      expect(wrapper.find('[data-testid="global-search-input"]').attributes("placeholder")).toBe(
        "Search all manga sources",
      );
    });
  });
});
