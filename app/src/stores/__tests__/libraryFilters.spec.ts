import { beforeEach, describe, expect, it } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { makeLibraryEntry } from "../../test/fixtures";
import {
  activeLibraryFilters,
  filterLibrary,
  LIBRARY_FILTERS_KEY,
  NO_LIBRARY_FILTERS,
  useLibraryFiltersStore,
} from "../libraryFilters";

describe("filterLibrary", () => {
  const unread = makeLibraryEntry({ id: 1, title: "Caf\u00e9 Journeys", unreadCount: 3 });
  const downloaded = makeLibraryEntry({ id: 2, title: "Made-up Show", downloadCount: 2 });
  const started = makeLibraryEntry({ id: 3, title: "Another Show", lastReadAt: 1_700_000_000 });
  const all = makeLibraryEntry({
    id: 4,
    title: "Everything",
    unreadCount: 1,
    downloadCount: 1,
    lastReadAt: 1,
  });
  const entries = [unread, downloaded, started, all];
  const ids = (list: ReturnType<typeof filterLibrary>) => list.map((e) => e.id);

  it("keeps everything with no filter and no search", () => {
    expect(ids(filterLibrary(entries, NO_LIBRARY_FILTERS, "  "))).toEqual([1, 2, 3, 4]);
  });

  it("each filter shows only its titles, and they combine", () => {
    const on = (f: Partial<typeof NO_LIBRARY_FILTERS>) =>
      ids(filterLibrary(entries, { ...NO_LIBRARY_FILTERS, ...f }, ""));
    expect(on({ unread: true })).toEqual([1, 4]);
    expect(on({ downloaded: true })).toEqual([2, 4]);
    expect(on({ started: true })).toEqual([3, 4]);
    expect(on({ unread: true, downloaded: true, started: true })).toEqual([4]);
  });

  it("finds titles by every word, in any order, ignoring case and accents", () => {
    expect(ids(filterLibrary(entries, NO_LIBRARY_FILTERS, "cafe"))).toEqual([1]);
    expect(ids(filterLibrary(entries, NO_LIBRARY_FILTERS, "SHOW"))).toEqual([2, 3]);
    expect(ids(filterLibrary(entries, NO_LIBRARY_FILTERS, "show made"))).toEqual([2]);
    expect(ids(filterLibrary(entries, NO_LIBRARY_FILTERS, "nothing"))).toEqual([]);
    expect(ids(filterLibrary(entries, { ...NO_LIBRARY_FILTERS, started: true }, "show"))).toEqual([
      3,
    ]);
  });

  it("counts the filters that are on", () => {
    expect(activeLibraryFilters(NO_LIBRARY_FILTERS)).toBe(0);
    expect(activeLibraryFilters({ unread: true, downloaded: false, started: true })).toBe(2);
  });
});

describe("useLibraryFiltersStore", () => {
  beforeEach(() => {
    localStorage.clear();
    setActivePinia(createPinia());
  });

  it("keeps the filters per kind across sessions", () => {
    const store = useLibraryFiltersStore();
    expect(store.filters.anime).toEqual(NO_LIBRARY_FILTERS);
    store.set("anime", { unread: true, downloaded: false, started: true });
    expect(JSON.parse(localStorage.getItem(LIBRARY_FILTERS_KEY)!).anime).toEqual({
      unread: true,
      downloaded: false,
      started: true,
    });

    setActivePinia(createPinia());
    const next = useLibraryFiltersStore();
    expect(next.filters.anime).toEqual({ unread: true, downloaded: false, started: true });
    expect(next.filters.manga).toEqual(NO_LIBRARY_FILTERS);
    next.clear("anime");
    expect(next.filters.anime).toEqual(NO_LIBRARY_FILTERS);
  });

  it("ignores what it can't read", () => {
    localStorage.setItem(LIBRARY_FILTERS_KEY, '{"anime":{"unread":"yes","started":true},"manga":3');
    expect(useLibraryFiltersStore().filters.anime).toEqual(NO_LIBRARY_FILTERS);
    localStorage.setItem(LIBRARY_FILTERS_KEY, '{"anime":{"unread":"yes","started":true}}');
    setActivePinia(createPinia());
    expect(useLibraryFiltersStore().filters.anime).toEqual({
      unread: false,
      downloaded: false,
      started: true,
    });
  });
});
