import { describe, expect, it } from "vitest";
import {
  comboLabel,
  comboOf,
  readKeys,
  reservedReason,
  withKeys,
  type KeyPress,
} from "../shortcuts";

const press = (key: string, mods: Partial<KeyPress> = {}) =>
  comboOf({ key, altKey: false, ctrlKey: false, metaKey: false, shiftKey: false, ...mods });

describe("a key press's name", () => {
  it("is the same with Caps Lock, and keeps the modifiers in one order", () => {
    expect(press("k")).toBe("K");
    expect(press("K")).toBe("K");
    expect(press("N", { shiftKey: true })).toBe("Shift+N");
    expect(press("n", { shiftKey: true })).toBe("Shift+N");
    expect(press(" ")).toBe("Space");
    expect(press("ArrowUp", { ctrlKey: true, altKey: true, shiftKey: true })).toBe(
      "Ctrl+Alt+Shift+ArrowUp",
    );
  });

  it("is the character typed for digits and symbols, on every keyboard", () => {
    expect(press("[")).toBe("[");
    expect(press("?", { shiftKey: true })).toBe("?");
    expect(press("+", { ctrlKey: true })).toBe("Ctrl++");
    // AltGr+8 on a German keyboard: the browser says Ctrl and Alt are down
    const altGr = {
      ctrlKey: true,
      altKey: true,
      getModifierState: (m: string) => m === "AltGraph",
    };
    expect(press("[", altGr)).toBe("[");
  });

  it("is nothing for a modifier alone, a dead key or the Windows key", () => {
    for (const k of ["Shift", "Control", "Alt", "AltGraph", "Meta", "Dead", "Unidentified"])
      expect(press(k)).toBeNull();
    expect(press("d", { metaKey: true })).toBeNull();
  });
});

describe("shortcut keys", () => {
  it("can't be the ones the app and Windows need", () => {
    for (const k of ["Escape", "Shift+Escape", "Tab", "Enter", "Ctrl+Enter", "MediaPlayPause"])
      expect(reservedReason(k)).toBeTruthy();
    expect(reservedReason("Alt+ArrowLeft")).toBeTruthy();
    expect(reservedReason("Alt+F4")).toBeTruthy();
    for (const k of ["ArrowLeft", "Alt+ArrowRight", "F4", "+", "Ctrl++", "Space", "K"])
      expect(reservedReason(k)).toBeNull();
  });

  it("read as people write them", () => {
    expect(comboLabel("ArrowLeft")).toBe("Left");
    expect(comboLabel("Shift+PageDown")).toBe("Shift+Page Down");
    expect(comboLabel("Ctrl++")).toBe("Ctrl++");
    expect(withKeys("Pause", ["Space", "K"])).toBe("Pause (Space or K)");
    expect(withKeys("Pause", [])).toBe("Pause");
  });

  it("come out of storage only when they can be shortcuts", () => {
    expect(readKeys(["Q", "Q", 5, "", "Escape", "W", "E"])).toEqual(["Q", "W"]);
    expect(readKeys([])).toEqual([]);
    expect(readKeys("Q")).toBeNull();
  });
});
