import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope, type EffectScope } from "vue";
import { flushPromises } from "@vue/test-utils";

/* Auto-scroll in the app's window: a minimized one pauses it, though WebView2 still calls the page visible. */

const shell = vi.hoisted(() => ({
  resized: null as (() => void) | null,
  events: {} as Record<string, () => void>,
  minimized: false,
  unlisten: vi.fn(),
}));
vi.mock("@tauri-apps/api/core", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  isTauri: () => true,
}));
vi.mock("@tauri-apps/api/window", () => ({
  getCurrentWindow: () => ({
    onResized: async (cb: typeof shell.resized) => {
      shell.resized = cb;
      return shell.unlisten;
    },
    listen: async (event: string, cb: () => void) => {
      shell.events[event] = cb;
      return shell.unlisten;
    },
    isMinimized: async () => shell.minimized,
  }),
}));

import { useAutoScroll } from "../useAutoScroll";

let scope: EffectScope;
let auto: ReturnType<typeof useAutoScroll>;
const onHidden = vi.fn();
const scroll = vi.fn(() => "moved" as const);

beforeEach(async () => {
  vi.clearAllMocks();
  shell.minimized = false;
  vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance"] });
  scope = effectScope();
  auto = scope.run(() =>
    useAutoScroll({
      strip: () => true,
      speed: () => 100,
      pageSeconds: () => 10,
      scroll,
      pageState: () => "shown",
      turn: () => {},
      goesOn: () => true,
      nextChapter: () => {},
      onHidden,
    }),
  )!;
  await flushPromises();
});

afterEach(() => {
  scope.stop();
  vi.useRealTimers();
});

describe("useAutoScroll in the app's window", () => {
  it("pauses when the window is minimized, not when it is only resized", async () => {
    auto.start();
    shell.resized!();
    await flushPromises();
    expect(auto.running.value).toBe(true);

    shell.minimized = true;
    shell.resized!();
    await flushPromises();
    expect(auto.running.value).toBe(false);
    expect(onHidden).toHaveBeenCalledTimes(1);
  });

  it("pauses when the window goes to the tray", async () => {
    auto.start();
    shell.events["window-hidden"]!();
    expect(auto.running.value).toBe(false);
    expect(onHidden).toHaveBeenCalledTimes(1);
  });

  it("stops its frames and the window's events when the reader closes, and doesn't start after", async () => {
    auto.start();
    vi.advanceTimersByTime(100);
    expect(scroll).toHaveBeenCalled();
    scope.stop();
    await flushPromises();
    expect(shell.unlisten).toHaveBeenCalledTimes(2);
    scroll.mockClear();
    auto.start();
    vi.advanceTimersByTime(100);
    expect(scroll).not.toHaveBeenCalled();
  });
});
