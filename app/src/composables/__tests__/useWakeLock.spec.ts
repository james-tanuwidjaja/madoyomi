import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope, ref, type EffectScope } from "vue";
import { flushPromises } from "@vue/test-utils";
import { useWakeLock } from "../useWakeLock";

/* The screen kept on while auto-scroll runs, against a stubbed navigator.wakeLock (jsdom has none). */

class FakeLock {
  released = false;
  release = vi.fn(async () => {
    this.released = true;
  });
}
let locks: FakeLock[];
let request: ReturnType<typeof vi.fn>;
let visibility: DocumentVisibilityState;
let scope: EffectScope;
const active = ref(false);

function show(v: DocumentVisibilityState) {
  visibility = v;
  document.dispatchEvent(new Event("visibilitychange"));
  return flushPromises();
}
async function set(on: boolean) {
  active.value = on;
  await flushPromises();
}

beforeEach(() => {
  locks = [];
  visibility = "visible";
  active.value = false;
  request = vi.fn(async () => {
    const lock = new FakeLock();
    locks.push(lock);
    return lock;
  });
  Object.defineProperty(navigator, "wakeLock", { configurable: true, value: { request } });
  vi.spyOn(document, "visibilityState", "get").mockImplementation(() => visibility);
  scope = effectScope();
  scope.run(() => useWakeLock(active));
});

afterEach(() => {
  scope.stop();
  delete (navigator as { wakeLock?: unknown }).wakeLock;
  vi.restoreAllMocks();
});

describe("useWakeLock", () => {
  it("holds a screen lock while active, and lets it go", async () => {
    expect(request).not.toHaveBeenCalled();
    await set(true);
    expect(request).toHaveBeenCalledWith("screen");
    expect(locks[0]!.released).toBe(false);
    await set(false);
    expect(locks[0]!.released).toBe(true);
  });

  it("asks again when the window is visible again", async () => {
    await set(true);
    await show("hidden");
    expect(locks[0]!.released).toBe(true);
    await show("visible");
    expect(locks).toHaveLength(2);
    expect(locks[1]!.released).toBe(false);
  });

  it("lets go of a lock that arrives after it was turned off, or the reader closed", async () => {
    active.value = true;
    await Promise.resolve();
    active.value = false;
    await flushPromises();
    expect(locks.every((l) => l.released)).toBe(true);

    await set(true);
    scope.stop();
    await flushPromises();
    expect(locks.every((l) => l.released)).toBe(true);
  });

  it("goes on without a lock when it is refused, or without the API", async () => {
    vi.spyOn(console, "debug").mockImplementation(() => {});
    request.mockRejectedValueOnce(new DOMException("no", "NotAllowedError"));
    await set(true);
    expect(locks).toHaveLength(0);
    await set(false);
    await set(true);
    expect(locks).toHaveLength(1);

    await set(false);
    delete (navigator as { wakeLock?: unknown }).wakeLock;
    await set(true);
    expect(locks).toHaveLength(1);
  });
});
