import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";
import { useAutoHide } from "../useAutoHide";

function setup() {
  let api!: ReturnType<typeof useAutoHide>;
  const wrapper = mount({
    setup() {
      api = useAutoHide(3000);
      return () => null;
    },
  });
  return { ...api, wrapper };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("useAutoHide", () => {
  it("rests after its time, and wakes on a move, a key or a click", () => {
    const { idle, wake, onMove } = setup();
    wake();
    vi.advanceTimersByTime(2900);
    onMove({ clientX: 100, clientY: 100 });
    vi.advanceTimersByTime(2900);
    expect(idle.value).toBe(false);
    vi.advanceTimersByTime(200);
    expect(idle.value).toBe(true);
    onMove({ clientX: 110, clientY: 100 });
    expect(idle.value).toBe(false);
  });

  it("doesn't take a jitter for a move, but does take a slow one", () => {
    const { idle, onMove } = setup();
    onMove({ clientX: 100, clientY: 100 });
    vi.advanceTimersByTime(3000);
    expect(idle.value).toBe(true);
    onMove({ clientX: 100, clientY: 100 });
    onMove({ clientX: 101, clientY: 101 });
    onMove({ clientX: 100, clientY: 99 });
    expect(idle.value).toBe(true);
    for (let x = 101; x < 106; x++) onMove({ clientX: x, clientY: 100 });
    expect(idle.value).toBe(false);
  });

  it("never rests while the pointer is on the controls", () => {
    const { idle, onEnter, onLeave, wake } = setup();
    onEnter();
    wake();
    vi.advanceTimersByTime(20_000);
    expect(idle.value).toBe(false);
    onLeave();
    vi.advanceTimersByTime(3000);
    expect(idle.value).toBe(true);
  });

  it("hides at once when told to, until the mouse really moves on", () => {
    const { idle, wake, hide, onMove, onEnter, onLeave } = setup();
    onMove({ clientX: 100, clientY: 100 });
    onEnter();
    hide();
    expect(idle.value).toBe(true);
    // the hidden controls leave the pointer, and the hand isn't quite still
    onLeave();
    onMove({ clientX: 120, clientY: 110 });
    onMove({ clientX: 90, clientY: 100 });
    expect(idle.value).toBe(true);
    onMove({ clientX: 165, clientY: 100 });
    expect(idle.value).toBe(false);
    vi.advanceTimersByTime(3000);
    expect(idle.value).toBe(true);
    hide();
    wake();
    expect(idle.value).toBe(false);
  });

  it("doesn't take the first sight of the pointer for a move while hidden", () => {
    const { idle, hide, onMove } = setup();
    hide();
    onMove({ clientX: 500, clientY: 300 });
    expect(idle.value).toBe(true);
    onMove({ clientX: 600, clientY: 300 });
    expect(idle.value).toBe(false);
  });

  it("leaves no timer behind", () => {
    const { wake, wrapper } = setup();
    wake();
    wrapper.unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
