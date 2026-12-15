import { describe, expect, it } from "vitest";
import { releaseDate, releaseLabel } from "../releaseDate";

describe("releaseDate", () => {
  it("prefers the source's date, milliseconds floored to seconds", () => {
    expect(releaseDate("1765670400999", "1765000000")).toEqual({
      at: 1765670400,
      fromSource: true,
    });
    expect(releaseDate(1765670400000, 0)).toEqual({ at: 1765670400, fromSource: true });
  });

  it("falls back to the fetch time (already seconds) when the source gives no date", () => {
    expect(releaseDate("0", "1765000000")).toEqual({ at: 1765000000, fromSource: false });
    expect(releaseDate(null, "1765000000")).toEqual({ at: 1765000000, fromSource: false });
  });

  it("is 0 without either date, or with unreadable ones", () => {
    expect(releaseDate(undefined, undefined)).toEqual({ at: 0, fromSource: false });
    expect(releaseDate("0", "0")).toEqual({ at: 0, fromSource: false });
    expect(releaseDate("x", "y")).toEqual({ at: 0, fromSource: false });
  });
});

describe("releaseLabel", () => {
  const at = 1765670400;
  const date = new Date(at * 1000).toLocaleDateString();

  it("names where the date came from", () => {
    expect(releaseLabel({ releasedAt: at, releasedFromSource: true })).toBe(`Released ${date}`);
    expect(releaseLabel({ releasedAt: at, releasedFromSource: false })).toBe(`Fetched ${date}`);
  });

  it("is empty without a date", () => {
    expect(releaseLabel({ releasedAt: 0, releasedFromSource: false })).toBe("");
  });
});
