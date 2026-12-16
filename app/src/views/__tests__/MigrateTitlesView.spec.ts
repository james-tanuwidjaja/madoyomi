import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia, type Pinia } from "pinia";
import { flushPromises, type VueWrapper } from "@vue/test-utils";
import type { QueryClient } from "@tanstack/vue-query";

import { createQueryClient } from "../../api/realtime";
import type { BrowseParams } from "../../api/operations/sources";
import type { EntrySummary } from "../../api/types";
import { useMediaKindStore } from "../../stores/mediaKind";
import { makeLibraryEntry, makeSource } from "../../test/fixtures";
import { mountView, setBackendReady } from "../../test/mountView";

const ops = vi.hoisted(() => ({
  fetchLibrary: vi.fn(),
  fetchSources: vi.fn(),
  browseSource: vi.fn(),
  migrateEntry: vi.fn(),
}));

vi.mock("../../api/operations", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  ...ops,
}));

import MigrateSourcesView from "../MigrateSourcesView.vue";
import MigrateTitlesView from "../MigrateTitlesView.vue";

/* Browse's Migrate tab and the bulk migration of one source, against mocked operations. Made-up data only. */
const ext = (name: string) => ({
  pkgName: `x.${name.toLowerCase()}`,
  name,
  isTrusted: true,
  isLoaded: true,
});
const oak = makeSource({ kind: "manga", id: "20", name: "Oak Manga", extension: ext("Oak") });
const maple = makeSource({ kind: "manga", id: "21", name: "Maple Manga", extension: ext("Maple") });
const birch = makeSource({ kind: "manga", id: "22", name: "Birch Manga", extension: ext("Birch") });
const card = (id: number, title: string): EntrySummary => ({
  kind: "manga",
  id,
  title,
  thumbnailUrl: null,
  inLibrary: false,
});
const library = [
  makeLibraryEntry({ kind: "manga", id: 1, sourceId: oak.id, title: "Harbor of Small Stars" }),
  makeLibraryEntry({ kind: "manga", id: 2, sourceId: oak.id, title: "Lantern Street" }),
  makeLibraryEntry({ kind: "manga", id: 3, sourceId: "99", title: "Gone Away" }),
];

let pinia: Pinia;
let queryClient: QueryClient;
let wrapper: VueWrapper;

beforeEach(() => {
  localStorage.clear();
  pinia = createPinia();
  setActivePinia(pinia);
  useMediaKindStore().set("manga");
  queryClient = createQueryClient();
  setBackendReady();
  ops.fetchLibrary.mockReset().mockResolvedValue(library);
  ops.fetchSources.mockReset().mockResolvedValue([oak, maple, birch]);
  ops.browseSource.mockReset().mockImplementation(async (p: BrowseParams) => {
    if (p.sourceId === maple.id && p.query === "Harbor of Small Stars") {
      return { items: [card(101, "Harbor of Small Stars")], hasNextPage: false };
    }
    if (p.sourceId === birch.id)
      return { items: [card(201, "Something Else")], hasNextPage: false };
    return { items: [], hasNextPage: false };
  });
  ops.migrateEntry.mockReset().mockImplementation(async (r: { toId: number }) => ({
    targetId: r.toId,
    matched: 1,
    markedDone: 1,
    downloadsDeleted: 0,
  }));
});

afterEach(async () => {
  await flushPromises();
  wrapper?.unmount();
  queryClient.clear();
});

describe("MigrateSourcesView", () => {
  it("lists the sources of the library's titles, the ones not installed last", async () => {
    wrapper = mountView(MigrateSourcesView, { pinia, queryClient });
    await flushPromises();
    const rows = wrapper.findAll('[data-testid="migrate-source-row"]');
    expect(rows.map((r) => r.attributes("data-id"))).toEqual([oak.id, "99"]);
    expect(rows[0]!.text()).toContain("2 titles");
    expect(rows[1]!.text()).toContain("Source not installed (99)");
    expect(rows[1]!.text()).toContain("Not installed");
  });
});

describe("MigrateTitlesView", () => {
  const rowOf = (id: number) => wrapper.find(`[data-testid="migrate-review-row"][data-id="${id}"]`);

  it("finds a match per title, lets one be skipped, and migrates the rest", async () => {
    wrapper = mountView(MigrateTitlesView, { pinia, queryClient }, { sourceId: oak.id });
    await flushPromises();
    const ticked = wrapper.findAll('[data-testid="migrate-pick-titles"] input:checked');
    expect(ticked).toHaveLength(2);
    const sources = wrapper
      .findAll('[data-testid="migrate-pick-sources"] label')
      .map((l) => l.attributes("data-id"));
    expect(sources).toEqual([birch.id, maple.id]);

    await wrapper.find('[data-action="find-matches"]').trigger("click");
    await flushPromises();

    // the close title on Maple wins over Birch's first result, searched first
    expect(rowOf(1).attributes("data-state")).toBe("found");
    expect(rowOf(1).text()).toContain("Maple Manga");
    expect(rowOf(1).text()).not.toContain("Check this match");
    // no close title anywhere: Birch's first result, to check
    expect(rowOf(2).text()).toContain("Something Else");
    expect(rowOf(2).text()).toContain("Check this match");

    await rowOf(2).find('[data-action="skip"]').trigger("click");
    await wrapper.find('[data-action="migrate-all"]').trigger("click");
    await flushPromises();
    expect(document.body.querySelector('[data-testid="migrate-dialog"]')?.textContent).toContain(
      "1 title",
    );
    document.body.querySelector<HTMLButtonElement>('[data-action="migrate-confirm"]')!.click();
    await flushPromises();

    expect(ops.migrateEntry).toHaveBeenCalledTimes(1);
    expect(ops.migrateEntry).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "manga", fromId: 1, toId: 101, keepOld: false }),
    );
    expect(rowOf(1).attributes("data-run")).toBe("done");
    expect(rowOf(2).attributes("data-run")).toBe("idle");
  });

  it("keeps a failed row to try again", async () => {
    ops.migrateEntry.mockRejectedValueOnce(new Error("source down"));
    wrapper = mountView(MigrateTitlesView, { pinia, queryClient }, { sourceId: oak.id });
    await flushPromises();
    await wrapper.find('[data-action="toggle-all"]').trigger("click");
    await wrapper.find('[data-testid="migrate-pick-titles"] input').setValue(true);
    await wrapper.find('[data-action="find-matches"]').trigger("click");
    await flushPromises();
    await wrapper.find('[data-action="migrate-all"]').trigger("click");
    await flushPromises();
    document.body.querySelector<HTMLButtonElement>('[data-action="migrate-copy"]')!.click();
    await flushPromises();
    expect(ops.migrateEntry).toHaveBeenCalledWith(
      expect.objectContaining({ fromId: 1, keepOld: true }),
    );
    expect(rowOf(1).attributes("data-run")).toBe("failed");
    expect(rowOf(1).text()).toContain("Couldn't migrate it");
    expect(wrapper.find('[data-testid="migrate-summary"]').text()).toContain("1 title ready");
  });
});
