import { beforeEach, describe, expect, it } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { useShortcutsStore } from "../../stores/shortcuts";
import { panOf, READER_SHORTCUTS, sideStep, worksInStrip } from "../readerShortcuts";

/* The reader's shortcuts: their default keys, the sides of the page, and what works in a strip. */

beforeEach(() => {
  localStorage.clear();
  setActivePinia(createPinia());
});

const find = (key: string, init: KeyboardEventInit = {}) =>
  useShortcutsStore().find("reader", new KeyboardEvent("keydown", { key, ...init }))?.id ?? null;

describe("the reader's shortcuts", () => {
  it.each([
    ["PageDown", {}, "next"],
    ["s", {}, "next"],
    ["S", {}, "next"], // Caps Lock
    ["PageUp", {}, "previous"],
    ["S", { shiftKey: true }, "previous"],
    ["ArrowLeft", {}, "left"],
    ["ArrowRight", {}, "right"],
    ["ArrowDown", {}, "down"],
    ["ArrowUp", {}, "up"],
    [" ", {}, "autoScroll"],
    [",", {}, "slower"],
    [".", {}, "faster"],
    ["Home", {}, "first"],
    ["End", {}, "last"],
    ["]", {}, "nextChapter"],
    ["[", {}, "previousChapter"],
    ["m", {}, "controls"],
    ["F", {}, "fullscreen"],
    ["=", { ctrlKey: true }, "zoomIn"],
    ["+", { ctrlKey: true, shiftKey: true }, "zoomIn"],
    ["-", { ctrlKey: true }, "zoomOut"],
    ["0", { ctrlKey: true }, "zoomReset"],
  ] as const)("%s %o is %s", (key, init, id) => {
    expect(find(key, init)).toBe(id);
  });

  it("leave other keys and modifiers alone", () => {
    expect(find("ArrowRight", { ctrlKey: true })).toBeNull();
    expect(find("ArrowRight", { altKey: true })).toBeNull();
    expect(find("f", { metaKey: true })).toBeNull();
    expect(find("0")).toBeNull();
    expect(find("=", { ctrlKey: true, altKey: true })).toBeNull();
    expect(find("a")).toBeNull();
    expect(find("Tab")).toBeNull();
    expect(find("Escape")).toBeNull();
  });

  it("have ids and default keys of their own", () => {
    const ids = READER_SHORTCUTS.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
    const keys = READER_SHORTCUTS.flatMap((a) => a.keys as readonly string[]);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("follow the reading direction at the sides", () => {
    expect(sideStep("right", "ltr")).toBe(1);
    expect(sideStep("left", "ltr")).toBe(-1);
    expect(sideStep("left", "rtl")).toBe(1);
    expect(sideStep("right", "rtl")).toBe(-1);
  });

  it("look around a zoomed page with the arrows, and leave the sides and the zoom out of the strips", () => {
    expect(panOf("down")).toEqual({ x: 0, y: 1 });
    expect(panOf("up")).toEqual({ x: 0, y: -1 });
    expect(panOf("left")).toEqual({ x: -1, y: 0 });
    expect(panOf("right")).toEqual({ x: 1, y: 0 });
    expect(panOf("next")).toBeNull();
    const out = READER_SHORTCUTS.filter((a) => !worksInStrip(a.id)).map((a) => a.id);
    expect(out).toEqual(["left", "right", "zoomIn", "zoomOut", "zoomReset"]);
  });
});
