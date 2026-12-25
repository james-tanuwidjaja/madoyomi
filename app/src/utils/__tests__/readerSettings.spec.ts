import { describe, expect, it } from "vitest";
import {
  DEFAULT_READER_PREFS,
  genreToken,
  isStrip,
  isWebtoonSource,
  MANGA_DIRECTION_KEY,
  MANGA_MODE_KEY,
  modeOptionLabel,
  modeOriginLabel,
  needsShape,
  parseMangaMeta,
  parseMangaShape,
  parseReaderPrefs,
  READER_MODES,
  resolveDirection,
  resolveReaderMode,
  statedDirection,
  webtoonGenre,
} from "../readerSettings";

/* The reader's settings: the stored values read field by field, a manga's meta, and the mode by
   the manga's own, the mode for webtoons (its genres, its source's name) and the mode for manga. */

describe("parseReaderPrefs", () => {
  it("gives the defaults for nothing, or for something that isn't an object", () => {
    expect(parseReaderPrefs(null)).toEqual(DEFAULT_READER_PREFS);
    expect(parseReaderPrefs("webtoon")).toEqual(DEFAULT_READER_PREFS);
    expect(parseReaderPrefs([1, 2])).toEqual(DEFAULT_READER_PREFS);
  });

  it("keeps the known values and replaces each unknown one by its default", () => {
    expect(
      parseReaderPrefs({
        mode: "webtoon",
        webtoonDetection: "off",
        webtoonMode: "longstrip-manga",
        direction: "ltr",
        fit: "width",
        stripWidth: 1200,
        background: "white",
        preload: 8,
        autoScrollSpeed: 250,
        pageSeconds: 25,
        autoNextChapter: false,
        look: "classic",
      }),
    ).toEqual({
      mode: "webtoon",
      webtoonDetection: "off",
      webtoonMode: "longstrip-manga",
      direction: "ltr",
      fit: "width",
      stripWidth: 1200,
      background: "white",
      preload: 8,
      autoScrollSpeed: 250,
      pageSeconds: 25,
      autoNextChapter: false,
      look: "classic",
    });
    expect(
      parseReaderPrefs({
        mode: "vertical",
        webtoonDetection: "clever",
        webtoonMode: "strip",
        direction: "ttb",
        fit: "stretch",
        stripWidth: 700,
        background: "#123456",
        preload: 100,
        autoScrollSpeed: 5000,
        pageSeconds: "10",
        autoNextChapter: "yes",
        look: "modern",
        extra: 1,
      }),
    ).toEqual(DEFAULT_READER_PREFS);
    // a partial object (an older version's): the rest are defaults
    expect(parseReaderPrefs({ fit: "original", stripWidth: 0 })).toEqual({
      ...DEFAULT_READER_PREFS,
      fit: "original",
      stripWidth: 0,
    });
  });

  it("turns the page gap of 0.5.1 and before into Long Strip (Manga), and drops it", () => {
    const gap = (o: object) => parseReaderPrefs({ ...o, pageGap: true });
    expect(gap({ mode: "webtoon", stripWidth: 600 })).toEqual({
      ...DEFAULT_READER_PREFS,
      mode: "longstrip-manga",
      stripWidth: 600,
    });
    // the gap did nothing in the paged modes
    expect(gap({ mode: "double" })).toEqual({ ...DEFAULT_READER_PREFS, mode: "double" });
    expect(gap({})).toEqual(DEFAULT_READER_PREFS);
    expect(parseReaderPrefs({ mode: "webtoon", pageGap: false }).mode).toBe("webtoon");
    expect(parseReaderPrefs({ mode: "webtoon", pageGap: "yes" }).mode).toBe("webtoon");
  });

  it("defaults to Single, webtoons detected and in their strip, right to left, fit screen, 800 px, dark, 4 pages, 100 px/s, 10 s", () => {
    expect(DEFAULT_READER_PREFS).toEqual({
      mode: "paged",
      webtoonDetection: "smart",
      webtoonMode: "webtoon",
      direction: "rtl",
      fit: "screen",
      stripWidth: 800,
      background: "dark",
      preload: 4,
      autoScrollSpeed: 100,
      pageSeconds: 10,
      autoNextChapter: true,
      look: "over",
    });
  });
});

describe("parseMangaMeta", () => {
  it("reads the manga's own mode and direction among its other meta", () => {
    expect(
      parseMangaMeta([
        { key: "flutter_readerMode", value: "x" },
        { key: MANGA_MODE_KEY, value: "double" },
        { key: MANGA_DIRECTION_KEY, value: "ltr" },
      ]),
    ).toEqual({ mode: "double", direction: "ltr" });
    expect(parseMangaMeta([{ key: MANGA_MODE_KEY, value: "longstrip-manga" }]).mode).toBe(
      "longstrip-manga",
    );
  });

  it("reads none, or an unknown value, as not set", () => {
    expect(parseMangaMeta([])).toEqual({ mode: null, direction: null });
    expect(
      parseMangaMeta([
        { key: MANGA_MODE_KEY, value: "Webtoon" },
        { key: MANGA_DIRECTION_KEY, value: "" },
      ]),
    ).toEqual({ mode: null, direction: null });
  });
});

describe("the mode by content", () => {
  it("normalizes a genre: case, parentheses, spaces, hyphens", () => {
    expect(genreToken("Long Strip")).toBe("longstrip");
    expect(genreToken("long-strip")).toBe("longstrip");
    expect(genreToken("Manhwa (Korean)")).toBe("manhwa");
    expect(genreToken(" MANHUA ")).toBe("manhua");
  });

  it("finds the genres and tags that mean a vertical strip, and not the others", () => {
    expect(webtoonGenre(["Action", "Long Strip", "Full Color"])).toBe("Long Strip");
    expect(webtoonGenre(["Long strip"])).toBe("Long strip");
    expect(webtoonGenre(["Fantasy", "Manhwa (Korean)"])).toBe("Manhwa (Korean)");
    expect(webtoonGenre(["Manhua"])).toBe("Manhua");
    expect(webtoonGenre(["Webtoons"])).toBe("Webtoons");
    expect(webtoonGenre(["Webtoon"])).toBe("Webtoon");
    expect(webtoonGenre(["Action", "Manga", "Fantasy", "Strip Club", "Long"])).toBeNull();
    expect(webtoonGenre([])).toBeNull();
  });

  it("knows a webtoon site by its source's name", () => {
    expect(isWebtoonSource("Webtoons.com")).toBe(true);
    expect(isWebtoonSource("WEBTOON XYZ")).toBe(true);
    expect(isWebtoonSource("Maple Manga")).toBe(false);
    expect(isWebtoonSource(null)).toBe(false);
    expect(isWebtoonSource(undefined)).toBe(false);
  });

  const prefs = { mode: "double", webtoonDetection: "smart", webtoonMode: "webtoon" } as const;

  it("picks the manga's own mode first, then what the source states, a webtoon site, the pages, the genres, then the mode for manga", () => {
    const all = {
      manga: "paged",
      stated: "RIGHT_TO_LEFT",
      sourceName: "Webtoons.com",
      shape: "pages",
      genres: ["Long Strip"],
      prefs,
    } as const;
    expect(resolveReaderMode(all)).toEqual({ mode: "paged", origin: { kind: "manga" } });
    expect(resolveReaderMode({ ...all, manga: null })).toEqual({
      mode: "double",
      origin: { kind: "stated", webtoon: false },
    });
    expect(resolveReaderMode({ ...all, manga: null, stated: null })).toEqual({
      mode: "webtoon",
      origin: { kind: "source", source: "Webtoons.com" },
    });
    const rest = { ...all, manga: null, stated: null, sourceName: "Maple Manga" };
    expect(resolveReaderMode(rest)).toEqual({
      mode: "double",
      origin: { kind: "shape", webtoon: false },
    });
    expect(resolveReaderMode({ ...rest, shape: "strip", genres: ["Fantasy"] })).toEqual({
      mode: "webtoon",
      origin: { kind: "shape", webtoon: true },
    });
    for (const shape of ["unclear", null] as const) {
      expect(resolveReaderMode({ ...rest, shape })).toEqual({
        mode: "webtoon",
        origin: { kind: "genre", genre: "Long Strip" },
      });
    }
    expect(resolveReaderMode({ ...all, manga: null, stated: "LONG_STRIP" })).toEqual({
      mode: "webtoon",
      origin: { kind: "stated", webtoon: true },
    });
    expect(
      resolveReaderMode({
        manga: null,
        genres: ["Fantasy"],
        sourceName: "Maple Manga",
        prefs,
      }),
    ).toEqual({ mode: "double", origin: { kind: "default" } });
    expect(
      resolveReaderMode({ manga: null, genres: [], prefs: { ...prefs, mode: "paged" } }),
    ).toEqual({
      mode: "paged",
      origin: { kind: "default" },
    });
  });

  it("opens a detected webtoon in the mode for webtoons, whatever that is", () => {
    const p = { ...prefs, webtoonMode: "longstrip-manga" } as const;
    expect(resolveReaderMode({ manga: null, genres: ["Manhwa"], prefs: p })).toEqual({
      mode: "longstrip-manga",
      origin: { kind: "genre", genre: "Manhwa" },
    });
    expect(
      resolveReaderMode({ manga: null, genres: [], sourceName: "Webtoons.com", prefs: p }).mode,
    ).toBe("longstrip-manga");
  });

  it("detects nothing with the detection off: the manga's own mode, else the mode for manga", () => {
    const off = { ...prefs, webtoonDetection: "off" } as const;
    const base = { genres: ["Long Strip"], sourceName: "Webtoons.com", prefs: off };
    expect(resolveReaderMode({ ...base, manga: null })).toEqual({
      mode: "double",
      origin: { kind: "default" },
    });
    expect(resolveReaderMode({ ...base, manga: "webtoon" })).toEqual({
      mode: "webtoon",
      origin: { kind: "manga" },
    });
  });

  it("goes only by the genres, then the source's name, with the basic detection", () => {
    const basic = { ...prefs, webtoonDetection: "basic" } as const;
    const base = { manga: null, stated: "RIGHT_TO_LEFT", shape: "pages", prefs: basic } as const;
    expect(
      resolveReaderMode({ ...base, genres: ["Manhwa"], sourceName: "Webtoons.com" }).origin,
    ).toEqual({ kind: "genre", genre: "Manhwa" });
    expect(resolveReaderMode({ ...base, genres: [], sourceName: "Webtoons.com" })).toEqual({
      mode: "webtoon",
      origin: { kind: "source", source: "Webtoons.com" },
    });
    expect(
      resolveReaderMode({ ...base, genres: [], stated: "LONG_STRIP", shape: "strip" }),
    ).toEqual({ mode: "double", origin: { kind: "default" } });
  });

  it("looks at the pages only when nothing surer says what the title is", () => {
    const base = { genres: ["Manhwa"], sourceName: "Maple Manga" };
    expect(needsShape(base)).toBe(true);
    expect(needsShape({ ...base, stated: "LONG_STRIP" })).toBe(false);
    expect(needsShape({ ...base, sourceName: "Webtoons.com" })).toBe(false);
    for (const shape of ["strip", "pages", "unclear"] as const) {
      expect(needsShape({ ...base, shape })).toBe(false);
    }
  });

  it("reads the kept shape among the manga's meta, unknown values as not looked at yet", () => {
    expect(parseMangaShape([{ key: "madoyomi.reader.shape", value: "strip" }])).toBe("strip");
    expect(parseMangaShape([{ key: "madoyomi.reader.shape", value: "round" }])).toBeNull();
    expect(parseMangaShape([{ key: "madoyomi.reader.mode", value: "paged" }])).toBeNull();
  });

  it("knows the strips from the paged modes, and tells them apart in a dropdown", () => {
    expect(READER_MODES.filter(isStrip)).toEqual(["webtoon", "longstrip-manga"]);
    expect(READER_MODES.map(modeOptionLabel)).toEqual([
      "Single",
      "Double",
      "Long Strip (Webtoon): pages run together",
      "Long Strip (Manga): a space between pages",
    ]);
  });

  it("takes the manga's direction, else the one its source states, else the global one", () => {
    expect(resolveDirection("ltr", "rtl", "rtl")).toBe("ltr");
    expect(resolveDirection(null, "rtl", "ltr")).toBe("ltr");
    expect(statedDirection("RIGHT_TO_LEFT")).toBe("rtl");
    expect(statedDirection("LEFT_TO_RIGHT")).toBe("ltr");
    expect(statedDirection("LONG_STRIP")).toBeNull();
    expect(statedDirection(null)).toBeNull();
    expect(resolveDirection("ltr", "rtl")).toBe("ltr");
    expect(resolveDirection(null, "rtl")).toBe("rtl");
  });

  it("says where a mode came from", () => {
    expect(modeOriginLabel({ kind: "manga" })).toBe("This manga's");
    expect(modeOriginLabel({ kind: "genre", genre: "Manhwa" })).toBe(
      "Detected as a webtoon from the genre \u201cManhwa\u201d",
    );
    expect(modeOriginLabel({ kind: "source", source: "Webtoons.com" })).toBe(
      "Detected as a webtoon from the source (Webtoons.com)",
    );
    expect(modeOriginLabel({ kind: "stated", webtoon: true })).toBe(
      "A webtoon, as its source says",
    );
    expect(modeOriginLabel({ kind: "stated", webtoon: false })).toBe(
      "The mode for manga, as its source says",
    );
    expect(modeOriginLabel({ kind: "shape", webtoon: true })).toBe(
      "Detected as a webtoon from its long pages",
    );
    expect(modeOriginLabel({ kind: "shape", webtoon: false })).toBe(
      "The mode for manga, from the shape of its pages",
    );
    expect(modeOriginLabel({ kind: "default" })).toBe("The mode for manga");
  });
});
