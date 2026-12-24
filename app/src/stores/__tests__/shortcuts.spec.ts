import { beforeEach, describe, expect, it } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { SHORTCUTS_KEY, useShortcutsStore } from "../shortcuts";

/* The shortcuts in use: the defaults, the user's changes on this device, and one action per key. */

beforeEach(() => {
  localStorage.clear();
  setActivePinia(createPinia());
});

const find = (key: string, init: KeyboardEventInit = {}) =>
  useShortcutsStore().find("player", new KeyboardEvent("keydown", { key, ...init }))?.id ?? null;
const saved = () => JSON.parse(localStorage.getItem(SHORTCUTS_KEY) ?? "null");

describe("shortcuts", () => {
  it("start with the defaults, and find a key's action", () => {
    expect(find(" ")).toBe("pause");
    expect(find("k")).toBe("pause");
    expect(find("ArrowLeft")).toBe("back5");
    expect(find("N", { shiftKey: true })).toBe("nextEpisode");
    expect(find("n")).toBeNull();
    // Shift that means nothing here doesn't get in the way; Ctrl and Alt do
    expect(find("L", { shiftKey: true })).toBe("forward10");
    expect(find("ArrowLeft", { altKey: true })).toBeNull();
    expect(find("f", { ctrlKey: true })).toBeNull();
    expect(saved()).toBeNull();
  });

  it("repeat a held key only where that makes sense", () => {
    expect(find("ArrowRight", { repeat: true })).toBe("forward5");
    expect(find("ArrowUp", { repeat: true })).toBe("volumeUp");
    expect(find(" ", { repeat: true })).toBeNull();
    expect(find("s", { repeat: true })).toBeNull();
  });

  it("keep a change on this device, only what differs from the defaults", () => {
    useShortcutsStore().setKeys("player", "mute", ["Q"]);
    expect(find("q")).toBe("mute");
    expect(find("m")).toBeNull();
    expect(saved()).toEqual({ player: { mute: ["Q"] } });

    setActivePinia(createPinia());
    expect(find("q")).toBe("mute");
    useShortcutsStore().setKeys("player", "mute", ["M"]);
    expect(useShortcutsStore().isDefault("player", "mute")).toBe(true);
    expect(saved()).toBeNull();
  });

  it("give a key to one action: the other loses it, and gets it back when it is free", () => {
    const store = useShortcutsStore();
    store.setKeys("player", "mute", ["M", "K"]);
    expect(find("k")).toBe("mute");
    expect(store.keys("player", "pause")).toEqual(["Space"]);
    expect(store.isDefault("player", "pause")).toBe(false);

    store.reset("player", "mute");
    expect(store.keys("player", "pause")).toEqual(["Space", "K"]);

    store.setKeys("player", "mute", ["Q"]);
    store.setKeys("player", "pause", ["Q"]);
    expect(store.keys("player", "mute")).toEqual([]);
    expect(find("q")).toBe("pause");
  });

  it("reset one action, taking its keys back, or all of them", () => {
    const store = useShortcutsStore();
    store.setKeys("player", "mute", ["K"]);
    store.reset("player", "pause");
    expect(store.keys("player", "pause")).toEqual(["Space", "K"]);
    expect(store.keys("player", "mute")).toEqual([]);

    store.resetAll("player");
    expect(store.keys("player", "mute")).toEqual(["M"]);
    expect(saved()).toBeNull();
  });

  it("leave out what storage holds that they don't know", () => {
    localStorage.setItem(
      SHORTCUTS_KEY,
      JSON.stringify({ player: { mute: ["Escape", "Q"], gone: ["W"], pause: 5 }, other: {} }),
    );
    expect(find("q")).toBe("mute");
    expect(find("w")).toBeNull();
    expect(find(" ")).toBe("pause");

    localStorage.setItem(SHORTCUTS_KEY, "garbage");
    setActivePinia(createPinia());
    expect(find("m")).toBe("mute");
  });
});
