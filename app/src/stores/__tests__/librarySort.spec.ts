import { beforeEach, describe, expect, it } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { makeLibraryEntry } from "../../test/fixtures";
import { LIBRARY_SORT_KEY, naturalDesc, sortLibrary, useLibrarySortStore } from "../librarySort";

const DEC_10 = Date.UTC(2026, 11, 10) / 1000;
const DEC_14 = Date.UTC(2026, 11, 14) / 1000;

describe("sortLibrary by Date fetched (released)", () => {
  // two sources: the source doesn't matter, only the newest release
  const manga1 = makeLibraryEntry({ kind: "manga", id: 1, title: "Manga 1", releasedAt: DEC_10 });
  const manga2 = makeLibraryEntry({ kind: "manga", id: 2, title: "Manga 2", releasedAt: DEC_14 });
  const fetchedOnly = makeLibraryEntry({
    kind: "manga",
    id: 3,
    title: "Fetched only",
    releasedAt: DEC_10 + 3600,
    releasedFromSource: false,
  });
  const neverOpened = makeLibraryEntry({ kind: "manga", id: 4, title: "Aaa never opened" });
  const titles = (list: ReturnType<typeof sortLibrary>) => list.map((e) => e.title);

  it("puts the newest release first when descending", () => {
    expect(
      titles(
        sortLibrary([manga1, neverOpened, manga2, fetchedOnly], { by: "released", desc: true }),
      ),
    ).toEqual(["Manga 2", "Fetched only", "Manga 1", "Aaa never opened"]);
  });

  it("puts the oldest first when ascending, entries without a date still last", () => {
    expect(
      titles(
        sortLibrary([neverOpened, manga2, manga1, fetchedOnly], { by: "released", desc: false }),
      ),
    ).toEqual(["Manga 1", "Fetched only", "Manga 2", "Aaa never opened"]);
  });

  it("breaks ties by title, then id, in both directions", () => {
    const b = makeLibraryEntry({ id: 10, title: "B", releasedAt: DEC_10 });
    const a2 = makeLibraryEntry({ id: 12, title: "A", releasedAt: DEC_10 });
    const a1 = makeLibraryEntry({ id: 11, title: "A", releasedAt: DEC_10 });
    const none = [
      makeLibraryEntry({ id: 21, title: "Z" }),
      makeLibraryEntry({ id: 20, title: "Y" }),
    ];
    for (const desc of [true, false]) {
      expect(sortLibrary([b, ...none, a2, a1], { by: "released", desc }).map((e) => e.id)).toEqual([
        11, 12, 10, 20, 21,
      ]);
    }
  });

  it("starts newest first when chosen", () => {
    expect(naturalDesc("released")).toBe(true);
    expect(naturalDesc("title")).toBe(false);
  });
});

describe("the kind's sort", () => {
  beforeEach(() => {
    localStorage.clear();
    setActivePinia(createPinia());
  });

  it("keeps released:desc across sessions", () => {
    useLibrarySortStore().set("manga", { by: "released", desc: true });
    setActivePinia(createPinia());
    expect(useLibrarySortStore().sorts.manga).toEqual({ by: "released", desc: true });
    expect(JSON.parse(localStorage.getItem(LIBRARY_SORT_KEY)!).manga).toEqual({
      by: "released",
      desc: true,
    });
  });
});
