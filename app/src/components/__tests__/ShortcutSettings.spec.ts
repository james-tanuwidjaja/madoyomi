import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mount, type VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia, type Pinia } from "pinia";
import { nextTick } from "vue";
import { useShortcutsStore } from "../../stores/shortcuts";
import ShortcutSettings from "../ShortcutSettings.vue";

/* The shortcut settings: a key is set by pressing it, a used one after a question, and the defaults come back. */

let pinia: Pinia;
let wrapper: VueWrapper;

beforeEach(() => {
  localStorage.clear();
  pinia = createPinia();
  setActivePinia(pinia);
  wrapper = mount(ShortcutSettings, {
    props: { scope: "player" },
    slots: { default: "Only here." },
    global: { plugins: [pinia] },
    attachTo: document.body,
  });
});
afterEach(() => wrapper.unmount());

const row = (id: string) => wrapper.find(`[data-shortcut="${id}"]`);
const keys = (id: string) =>
  row(id)
    .findAll(".key:not(.add)")
    .map((k) => k.text());
const hint = () => wrapper.find('[data-testid="shortcut-hint"]');
async function press(key: string, init: KeyboardEventInit = {}) {
  const e = new KeyboardEvent("keydown", { key, cancelable: true, bubbles: true, ...init });
  document.body.dispatchEvent(e);
  await nextTick();
  return e;
}

describe("ShortcutSettings", () => {
  it("lists the player's shortcuts with their keys, and says where they work", () => {
    expect(keys("pause")).toEqual(["Space", "K"]);
    expect(keys("nextEpisode")).toEqual(["Shift+N"]);
    expect(keys("previousChapter")).toEqual(["Page Up"]);
    expect(wrapper.text()).toContain("Only here.");
    // two keys at most
    expect(row("pause").find('[data-action="add-key"]').exists()).toBe(false);
  });

  it("changes a key to the one pressed, which reaches nothing else", async () => {
    await row("mute").find(".key").trigger("click");
    expect(keys("mute")).toEqual(["Press a key"]);
    expect((await press("Shift", { shiftKey: true })).defaultPrevented).toBe(true);
    expect((await press("q", { ctrlKey: true })).defaultPrevented).toBe(true);
    expect(keys("mute")).toEqual(["Ctrl+Q"]);
    expect(hint().exists()).toBe(false);
    // the keyboard is the page's again
    expect((await press("w")).defaultPrevented).toBe(false);
  });

  it("adds a second key and removes one", async () => {
    await row("mute").find('[data-action="add-key"]').trigger("click");
    await press("q");
    expect(keys("mute")).toEqual(["M", "Q"]);
    await row("mute").find(".key").trigger("click");
    await wrapper.find('[data-action="remove-key"]').trigger("click");
    expect(keys("mute")).toEqual(["Q"]);
  });

  it("asks before it takes a key from another shortcut", async () => {
    await row("mute").find(".key").trigger("click");
    await press("k");
    expect(hint().text()).toContain("K is already used for \u201cPlay or pause\u201d");
    expect(keys("pause")).toEqual(["Space", "K"]);
    await wrapper.find('[data-action="use-key-here"]').trigger("click");
    expect(keys("mute")).toEqual(["K"]);
    expect(keys("pause")).toEqual(["Space"]);
  });

  it("refuses the keys the app needs, and Esc or a click elsewhere changes nothing", async () => {
    await row("mute").find(".key").trigger("click");
    await press("Tab");
    expect(hint().text()).toContain("Tab always moves");
    await press("ArrowLeft", { altKey: true });
    expect(hint().text()).toContain("Alt+Left always goes back");
    await press("Escape");
    expect(hint().exists()).toBe(false);

    await row("mute").find(".key").trigger("click");
    document.body.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    await nextTick();
    expect(hint().exists()).toBe(false);
    expect(keys("mute")).toEqual(["M"]);
  });

  it("puts one back, or all of them after a question", async () => {
    const store = useShortcutsStore();
    const all = () => wrapper.find('[data-action="reset-shortcuts"]');
    expect(all().attributes("disabled")).toBeDefined();
    store.setKeys("player", "mute", ["Q"]);
    store.setKeys("player", "skip", ["W"]);
    await nextTick();
    await row("mute").find('[data-action="reset-shortcut"]').trigger("click");
    expect(keys("mute")).toEqual(["M"]);
    expect(keys("skip")).toEqual(["W"]);

    await all().trigger("click");
    expect(keys("skip")).toEqual(["W"]);
    await wrapper.find('[data-action="confirm-reset-shortcuts"]').trigger("click");
    expect(keys("skip")).toEqual(["S"]);
  });

  it("keeps the reader's shortcuts apart: the same key can work in both places", async () => {
    await wrapper.setProps({ scope: "reader" });
    expect(keys("autoScroll")).toEqual(["Space"]);
    expect(keys("next")).toEqual(["Page Down", "S"]);
    await row("fullscreen").find(".key").trigger("click");
    await press("k");
    expect(keys("fullscreen")).toEqual(["K"]);
    expect(useShortcutsStore().keys("player", "pause")).toEqual(["Space", "K"]);
  });
});
