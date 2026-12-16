import { describe, expect, it } from "vitest";
import type { EntrySummary, Source } from "../../api/types";
import { makeLibraryEntry } from "../../test/fixtures";
import {
  bestMatch,
  entriesBySource,
  findMatch,
  normalizeTitle,
  sourceLabel,
  titleSimilarity,
} from "../migration";

const card = (id: number, title: string): EntrySummary => ({
  kind: "manga",
  id,
  title,
  thumbnailUrl: null,
  inLibrary: false,
});

describe("normalizeTitle / titleSimilarity", () => {
  it("ignores case, accents and punctuation", () => {
    expect(normalizeTitle("  Caf\u00e9: The  Story! ")).toBe("cafe the story");
    expect(titleSimilarity("Caf\u00e9: The Story", "cafe the story")).toBe(1);
  });

  it("scores close titles high and different ones low", () => {
    expect(titleSimilarity("The Long Road Home", "Long Road Home")).toBeGreaterThan(0.8);
    expect(titleSimilarity("The Long Road Home", "Short Walk Out")).toBeLessThan(0.4);
    expect(titleSimilarity("", "x")).toBe(0);
  });
});

describe("bestMatch", () => {
  it("picks the closest title when it is close enough", () => {
    const items = [
      card(1, "Road Home Side Story"),
      card(2, "The Long Road Home"),
      card(3, "Other"),
    ];
    expect(bestMatch("Long Road Home", items)?.id).toBe(2);
  });

  it("picks nothing when no title is close", () => {
    expect(bestMatch("Long Road Home", [card(1, "Something Else")])).toBeNull();
    expect(bestMatch("Long Road Home", [])).toBeNull();
  });

  it("keeps the first of equally good results", () => {
    expect(bestMatch("Same", [card(1, "same"), card(2, "SAME")])?.id).toBe(1);
  });
});

describe("entriesBySource", () => {
  const source = (id: string, name: string) => ({ id, name }) as Source;

  it("groups by source, installed ones by name first, titles sorted", () => {
    const rows = entriesBySource(
      [
        makeLibraryEntry({ id: 1, sourceId: "20", title: "B" }),
        makeLibraryEntry({ id: 2, sourceId: "10", title: "Z" }),
        makeLibraryEntry({ id: 3, sourceId: "99", title: "Gone" }),
        makeLibraryEntry({ id: 4, sourceId: "20", title: "A" }),
      ],
      [source("10", "Zeta"), source("20", "Alpha")],
    );
    expect(rows.map((r) => r.sourceId)).toEqual(["20", "10", "99"]);
    expect(rows[0]!.entries.map((e) => e.title)).toEqual(["A", "B"]);
    expect(rows[2]!.source).toBeNull();
    expect(sourceLabel("99", rows[2]!.source)).toBe("Source not installed (99)");
    expect(sourceLabel("20", rows[0]!.source)).toBe("Alpha");
  });
});

describe("findMatch", () => {
  const results: Record<string, EntrySummary[] | Error> = {
    a: [card(1, "Unrelated")],
    b: new Error("down"),
    c: [card(3, "The Long Road Home")],
    d: [card(4, "Long Road Home")],
  };
  const search = (s: string) => {
    const r = results[s]!;
    return r instanceof Error ? Promise.reject(r) : Promise.resolve(r);
  };

  it("returns the first close match in source order, passing over failures", async () => {
    const found = await findMatch("Long Road Home", ["a", "b", "c", "d"], search);
    expect(found).toEqual({ entry: card(3, "The Long Road Home"), source: "c", close: true });
  });

  it("falls back to the first result when nothing is close", async () => {
    const found = await findMatch("Nothing Like It", ["b", "a", "c"], search);
    expect(found).toEqual({ entry: card(1, "Unrelated"), source: "a", close: false });
    expect(await findMatch("x", ["b"], search)).toBeNull();
  });

  it("stops when asked", async () => {
    let calls = 0;
    const found = await findMatch(
      "Long Road Home",
      ["a", "c"],
      (s) => {
        calls++;
        return search(s);
      },
      () => calls >= 1,
    );
    expect(calls).toBe(1);
    expect(found?.close).toBe(false);
  });
});
