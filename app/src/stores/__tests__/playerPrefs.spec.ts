import { beforeEach, describe, expect, it } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { AUTO_PLAY_NEXT_KEY, PLAYER_LOOK_KEY, usePlayerPrefsStore } from "../playerPrefs";

/* Auto-play of the next episode and the look of the player, preferences on this device. */

beforeEach(() => {
  localStorage.clear();
  setActivePinia(createPinia());
});

describe("playerPrefs", () => {
  it("auto-plays by default, and keeps a change in localStorage", () => {
    const store = usePlayerPrefsStore();
    expect(store.autoPlayNext).toBe(true);
    store.autoPlayNext = false;
    expect(localStorage.getItem(AUTO_PLAY_NEXT_KEY)).toBe("false");
    setActivePinia(createPinia());
    expect(usePlayerPrefsStore().autoPlayNext).toBe(false);
  });

  it("reads anything but false as on", () => {
    localStorage.setItem(AUTO_PLAY_NEXT_KEY, "garbage");
    expect(usePlayerPrefsStore().autoPlayNext).toBe(true);
  });

  it("shows the controls over the picture until another look is chosen, and keeps that", () => {
    const store = usePlayerPrefsStore();
    expect(store.look).toBe("over");
    store.look = "classic";
    expect(localStorage.getItem(PLAYER_LOOK_KEY)).toBe("classic");
    setActivePinia(createPinia());
    expect(usePlayerPrefsStore().look).toBe("classic");

    localStorage.setItem(PLAYER_LOOK_KEY, "garbage");
    setActivePinia(createPinia());
    expect(usePlayerPrefsStore().look).toBe("over");
  });
});
