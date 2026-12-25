import { beforeEach, describe, expect, it } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { READER_PREFS_KEY, useReaderStore } from "../reader";
import { DEFAULT_READER_PREFS } from "../../utils/readerSettings";

/* The reader's global settings on this device: kept in one localStorage value, read field by field;
   "shift by one" stays for the session. */

const stored = () => JSON.parse(localStorage.getItem(READER_PREFS_KEY) ?? "null") as unknown;

beforeEach(() => {
  localStorage.clear();
  setActivePinia(createPinia());
});

describe("useReaderStore", () => {
  it("starts from the defaults when nothing is stored", () => {
    const r = useReaderStore();
    expect({ ...r.prefs }).toEqual(DEFAULT_READER_PREFS);
    expect(r.shift).toBe(false);
  });

  it("keeps each change, and a new app session starts from it", () => {
    const r = useReaderStore();
    r.set({ mode: "webtoon", fit: "width", background: "white", preload: 8 });
    r.set({ webtoonDetection: "off", webtoonMode: "longstrip-manga" });
    expect(stored()).toEqual({
      ...DEFAULT_READER_PREFS,
      mode: "webtoon",
      fit: "width",
      background: "white",
      preload: 8,
      webtoonDetection: "off",
      webtoonMode: "longstrip-manga",
    });

    setActivePinia(createPinia());
    const again = useReaderStore();
    expect(again.prefs.mode).toBe("webtoon");
    expect(again.prefs.webtoonDetection).toBe("off");
    expect(again.prefs.webtoonMode).toBe("longstrip-manga");
    expect(again.prefs.preload).toBe(8);
  });

  it("reads an old or hand-edited value field by field, and unreadable JSON as the defaults", () => {
    localStorage.setItem(
      READER_PREFS_KEY,
      JSON.stringify({ mode: "double", fit: "zoom", preload: 3 }),
    );
    expect({ ...useReaderStore().prefs }).toEqual({ ...DEFAULT_READER_PREFS, mode: "double" });

    setActivePinia(createPinia());
    localStorage.setItem(READER_PREFS_KEY, "{not json");
    expect({ ...useReaderStore().prefs }).toEqual(DEFAULT_READER_PREFS);
  });

  it("upgrades a stored page gap once: the strip with the gap is Long Strip (Manga)", () => {
    const old = { mode: "webtoon", direction: "ltr", stripWidth: 1000, pageGap: true };
    localStorage.setItem(READER_PREFS_KEY, JSON.stringify(old));
    const upgraded = {
      ...DEFAULT_READER_PREFS,
      mode: "longstrip-manga",
      direction: "ltr",
      stripWidth: 1000,
    };
    const r = useReaderStore();
    expect({ ...r.prefs }).toEqual(upgraded);
    // written back at once, without the old field, so a later choice of the webtoon strip stays
    expect(stored()).toEqual(upgraded);
    r.setMode("webtoon");
    setActivePinia(createPinia());
    expect(useReaderStore().prefs.mode).toBe("webtoon");
  });

  it("drops a stored page gap with another default mode", () => {
    localStorage.setItem(READER_PREFS_KEY, JSON.stringify({ mode: "double", pageGap: true }));
    expect({ ...useReaderStore().prefs }).toEqual({ ...DEFAULT_READER_PREFS, mode: "double" });
    expect(stored()).toEqual({ ...DEFAULT_READER_PREFS, mode: "double" });
  });

  it("upgrades the detection's switch of 1.0.1 and before once: off stays off, on is Smart", () => {
    localStorage.setItem(READER_PREFS_KEY, JSON.stringify({ detectWebtoons: false }));
    const r = useReaderStore();
    expect(r.prefs.webtoonDetection).toBe("off");
    // without the old field, so a later choice stays
    expect(stored()).toEqual({ ...DEFAULT_READER_PREFS, webtoonDetection: "off" });
    r.set({ webtoonDetection: "basic" });
    setActivePinia(createPinia());
    expect(useReaderStore().prefs.webtoonDetection).toBe("basic");

    setActivePinia(createPinia());
    localStorage.setItem(READER_PREFS_KEY, JSON.stringify({ detectWebtoons: true }));
    expect(useReaderStore().prefs.webtoonDetection).toBe("smart");
  });

  it("ignores a value it doesn't know", () => {
    const r = useReaderStore();
    r.set({ stripWidth: 700, mode: "vertical" as never, direction: "ltr" });
    expect(r.prefs.stripWidth).toBe(800);
    expect(r.prefs.mode).toBe("paged");
    expect(r.prefs.direction).toBe("ltr");
  });

  it("resets every global setting, and keeps Shift for the session only", () => {
    const r = useReaderStore();
    r.set({ mode: "double", background: "black", webtoonDetection: "off", webtoonMode: "paged" });
    r.toggleShift();
    r.reset();
    expect({ ...r.prefs }).toEqual(DEFAULT_READER_PREFS);
    expect(stored()).toEqual(DEFAULT_READER_PREFS);
    expect(r.shift).toBe(true);
    expect(JSON.stringify(stored())).not.toContain("shift");
  });
});
