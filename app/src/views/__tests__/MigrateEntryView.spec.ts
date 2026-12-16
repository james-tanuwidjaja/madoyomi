import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia, type Pinia } from "pinia";
import { flushPromises, type VueWrapper } from "@vue/test-utils";
import type { QueryClient } from "@tanstack/vue-query";
import type { Router } from "vue-router";

import { createQueryClient } from "../../api/realtime";
import type { BrowseParams } from "../../api/operations/sources";
import { MIGRATION_OPTIONS_KEY } from "../../stores/migrationOptions";
import { makeManga, makePage, makeSource } from "../../test/fixtures";
import { createTestRouter, mountView, setBackendReady } from "../../test/mountView";

const ops = vi.hoisted(() => ({
  fetchManga: vi.fn(),
  fetchSources: vi.fn(),
  browseSource: vi.fn(),
  migrateEntry: vi.fn(),
}));

vi.mock("../../api/operations", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  ...ops,
}));

import MigrateEntryView from "../MigrateEntryView.vue";

/* Migrating one manga, against mocked operations. Made-up sources and titles only. */
const ext = (name: string) => ({
  pkgName: `x.${name.toLowerCase()}`,
  name,
  isTrusted: true,
  isLoaded: true,
});
const oldSource = makeSource({
  kind: "manga",
  id: "3436757651215440337",
  name: "Oak Manga",
  extension: ext("Oak"),
});
const maple = makeSource({ kind: "manga", id: "21", name: "Maple Manga", extension: ext("Maple") });
const birch = makeSource({ kind: "manga", id: "22", name: "Birch Manga", extension: ext("Birch") });

let pinia: Pinia;
let queryClient: QueryClient;
let router: Router;
let wrapper: VueWrapper;

async function mountMigrate() {
  router = createTestRouter();
  await router.push("/manga/34/migrate");
  wrapper = mountView(MigrateEntryView, { pinia, queryClient, router }, { kind: "manga", id: 34 });
  await flushPromises();
}

const dialogButton = (action: string) =>
  document.body.querySelector<HTMLButtonElement>(`[data-action="${action}"]`);

beforeEach(() => {
  localStorage.clear();
  pinia = createPinia();
  setActivePinia(pinia);
  queryClient = createQueryClient();
  setBackendReady();
  ops.fetchManga.mockReset().mockResolvedValue(makeManga({ inLibrary: true }));
  ops.fetchSources.mockReset().mockResolvedValue([oldSource, maple, birch]);
  ops.browseSource
    .mockReset()
    .mockImplementation(async (p: BrowseParams) =>
      p.sourceId === maple.id
        ? makePage(300, 2, false, "manga")
        : { items: [], hasNextPage: false },
    );
  ops.migrateEntry.mockReset().mockImplementation(async (r: { toId: number }) => ({
    targetId: r.toId,
    matched: 3,
    markedDone: 2,
    downloadsDeleted: 0,
  }));
});

afterEach(async () => {
  await flushPromises();
  wrapper?.unmount();
  queryClient.clear();
});

describe("MigrateEntryView", () => {
  it("searches the title on the other sources only", async () => {
    await mountMigrate();
    expect(wrapper.find('[data-testid="migrate-current"]').text()).toContain("Oak Manga");
    const searched = ops.browseSource.mock.calls.map(([p]) => p as BrowseParams);
    expect(searched.map((p) => p.sourceId).sort()).toEqual([birch.id, maple.id].sort());
    expect(searched.every((p) => p.type === "SEARCH" && p.query === "Harbor of Small Stars")).toBe(
      true,
    );
    const states = wrapper
      .findAll('[data-testid="migrate-search-row"]')
      .map((r) => [r.attributes("data-id"), r.attributes("data-state")]);
    expect(states).toEqual(
      expect.arrayContaining([
        [maple.id, "results"],
        [birch.id, "empty"],
      ]),
    );
  });

  it("migrates to the picked card with the ticked options, then opens the new title", async () => {
    await mountMigrate();
    await wrapper
      .find(`[data-testid="migrate-search-row"][data-id="${maple.id}"] [data-testid="media-card"]`)
      .trigger("click");
    await flushPromises();
    expect(document.body.querySelector('[data-testid="migrate-dialog"]')?.textContent).toContain(
      "Maple Manga",
    );

    const history = document.body.querySelector<HTMLInputElement>('[data-option="history"] input')!;
    history.click();
    await flushPromises();
    dialogButton("migrate-confirm")!.click();
    await flushPromises();

    expect(ops.migrateEntry).toHaveBeenCalledWith({
      kind: "manga",
      fromId: 34,
      toId: 300,
      options: { progress: true, categories: true, history: false, deleteDownloads: false },
      keepOld: false,
    });
    expect(router.currentRoute.value.fullPath).toBe("/manga/300");
    expect(JSON.parse(localStorage.getItem(MIGRATION_OPTIONS_KEY)!)).toMatchObject({
      history: false,
    });
  });

  it("copies with Copy, and shows a failure in the dialog", async () => {
    ops.migrateEntry.mockRejectedValueOnce(new Error("source down"));
    await mountMigrate();
    await wrapper
      .find('[data-testid="migrate-search-row"] [data-testid="media-card"]')
      .trigger("click");
    await flushPromises();
    dialogButton("migrate-copy")!.click();
    await flushPromises();
    expect(ops.migrateEntry).toHaveBeenCalledWith(expect.objectContaining({ keepOld: true }));
    expect(document.body.querySelector('[data-testid="migrate-dialog"]')?.textContent).toContain(
      "Couldn't migrate",
    );
    expect(router.currentRoute.value.fullPath).toBe("/manga/34/migrate");
  });
});
