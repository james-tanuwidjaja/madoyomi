import { describe, expect, it } from "vitest";
import { pageShape, samplePages, shapeOf, type PageSize } from "../pageShape";

/** Pages 800 px wide at these heights. */
const pages = (...heights: number[]): PageSize[] =>
  heights.map((height) => ({ width: 800, height }));

describe("the shape of the pages", () => {
  it("knows a book: every page about 1.4 times as tall as wide, spreads and one odd page aside", () => {
    expect(shapeOf(pages(1136, 1140, 1130, 1136))).toBe("pages");
    expect(shapeOf(pages(1136, 560, 1136, 1136))).toBe("pages"); // a spread
    expect(shapeOf(pages(1300, 1136, 1140, 1136))).toBe("pages"); // a cover
    expect(shapeOf(pages(1000, 1250))).toBe("pages");
  });

  it("knows a webtoon by pages at least twice as tall as wide, or one that no book has", () => {
    expect(shapeOf(pages(1600, 2400, 2000, 1900))).toBe("strip");
    expect(shapeOf(pages(1136, 2400, 2000, 1900))).toBe("strip"); // a cover first
    expect(shapeOf(pages(15000))).toBe("strip");
    expect(shapeOf(pages(1136, 1136, 12000))).toBe("strip");
  });

  it("leaves open what could be either", () => {
    expect(shapeOf([])).toBe("unclear");
    expect(shapeOf(pages(1136))).toBe("unclear"); // one page
    expect(shapeOf(pages(1280, 1280, 1280, 1280))).toBe("unclear"); // a strip cut every 1280 px
    expect(shapeOf(pages(900, 1700, 1136, 1400))).toBe("unclear"); // cut where the panels end
    expect(shapeOf(pages(500, 400, 560, 300))).toBe("unclear");
    expect(shapeOf([{ width: 0, height: 0 }, ...pages(1136)])).toBe("unclear");
  });

  it("answers once every page is settled, or before when enough of them agree", () => {
    const [a, b, c] = pages(1136, 1136, 1136);
    expect(pageShape([a, b, undefined, undefined])).toBeNull();
    expect(pageShape([a, b, c, undefined])).toBe("pages");
    expect(pageShape([a, b, null, null])).toBe("pages");
    expect(pageShape([null, null])).toBe("unclear");
    expect(pageShape([...pages(1280, 1280, 1280), undefined])).toBeNull();
  });

  it("looks at four pages from the one it opens on, or the chapter's last four", () => {
    expect(samplePages(0, 20)).toEqual([0, 1, 2, 3]);
    expect(samplePages(7, 20)).toEqual([7, 8, 9, 10]);
    expect(samplePages(18, 20)).toEqual([18, 19, 17, 16]);
    expect(samplePages(1, 2)).toEqual([1, 0]);
    expect(samplePages(-1, 1)).toEqual([0]);
    expect(samplePages(0, 0)).toEqual([]);
  });
});
