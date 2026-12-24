import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";

import { CUSTOM_THEMES_KEY, useThemeStore } from "../../stores/theme";
import { themeCode, themeStyle, type CustomTheme } from "../../utils/customTheme";
import ColorThemePicker from "../ColorThemePicker.vue";

/* The user's own themes in Settings: made, changed, renamed, shared, imported and deleted, with the app as preview. */

const root = document.documentElement;
const summer: CustomTheme = {
  id: "custom-1",
  name: "Late summer",
  advanced: false,
  colors: { accent: "#ff8a5c", background: "#241a14" },
  modes: null,
};
const accent = () => root.style.getPropertyValue("--color-accent");

let wrapper: VueWrapper;
let theme: ReturnType<typeof useThemeStore>;

// the sheets, the dialogs and the menus are portalled to <body>
const find = <T extends HTMLElement = HTMLElement>(selector: string) =>
  document.body.querySelector<T>(selector);
async function click(selector: string) {
  const el = find(selector);
  expect(el, selector).not.toBeNull();
  el!.click();
  await flushPromises();
}
async function type(selector: string, value: string, event = "input") {
  const el = find<HTMLInputElement>(selector)!;
  el.value = value;
  el.dispatchEvent(new Event(event, { bubbles: true }));
  await flushPromises();
}
const hex = (part: string) => `[data-part="${part}"] .hex`;
const action = (name: string) => `[data-action="${name}"]`;
const editor = () => find('[data-testid="theme-editor"]');
const names = () => theme.custom.map((t) => t.name);
async function menu(id: string, item: string) {
  await wrapper.find(`[data-own-theme="${id}"] .own-menu button`).trigger("click");
  await flushPromises();
  await click(action(item));
}

beforeEach(async () => {
  localStorage.clear();
  localStorage.setItem(CUSTOM_THEMES_KEY, JSON.stringify([summer]));
  const pinia = createPinia();
  setActivePinia(pinia);
  theme = useThemeStore();
  theme.set("dark");
  wrapper = mount(ColorThemePicker, {
    props: { labelledby: "title" },
    global: { plugins: [pinia] },
    attachTo: document.body,
  });
  await flushPromises();
});

afterEach(() => {
  wrapper.unmount();
  localStorage.clear();
  root.removeAttribute("style");
  delete root.dataset.theme;
  delete root.dataset.colorTheme;
  vi.unstubAllGlobals();
});

describe("the user's own themes", () => {
  it("are options beside the built-in ones", async () => {
    const option = wrapper.find('[data-color-choice="custom-1"]');
    expect(option.attributes("role")).toBe("radio");
    expect(option.text()).toBe("Late summer");
    await option.trigger("click");
    expect(theme.color).toBe("custom-1");
    expect(option.attributes("aria-checked")).toBe("true");
    expect(accent()).toBe(themeStyle(summer)["--color-accent"]);
  });

  it("makes one from the colours in use, showing the draft in the app until it's saved", async () => {
    theme.setColor("plum");
    await click(action("new-theme"));
    expect(find<HTMLInputElement>(hex("accent"))!.value).toBe("#cfabf9");
    await type(hex("accent"), "#8FD14F");
    expect(accent()).toContain("#8fd14f");
    expect(theme.color).toBe("plum");
    expect(names()).toEqual(["Late summer"]);

    await type('[data-testid="theme-name"]', "Matcha");
    await click(action("save-theme"));
    expect(editor()).toBeNull();
    expect(names()).toEqual(["Late summer", "Matcha"]);
    expect(theme.color).toBe("custom-2");
    expect(theme.custom[1]!.colors).toEqual({ accent: "#8fd14f", background: "#1a1623" });
  });

  it("changes one, and Cancel brings back what was in use", async () => {
    await menu("custom-1", "edit-theme");
    await type(hex("background"), "#152016");
    expect(root.style.getPropertyValue("--color-bg")).toContain("#152016");
    await click(action("cancel-theme"));
    expect(theme.custom).toEqual([summer]);
    expect(theme.color).toBe("default");
    expect(root.style.length).toBe(0);

    await menu("custom-1", "edit-theme");
    expect(find<HTMLInputElement>(hex("background"))!.value).toBe("#241a14");
    await type(hex("background"), "#152016");
    await click(action("save-theme"));
    expect(theme.custom).toEqual([
      { ...summer, colors: { accent: "#ff8a5c", background: "#152016" } },
    ]);
    expect(theme.color).toBe("custom-1");
  });

  it("renames one, with its name ready to type over", async () => {
    await menu("custom-1", "rename-theme");
    const field = find<HTMLInputElement>('[data-testid="theme-name"]')!;
    expect(document.activeElement).toBe(field);
    await type('[data-testid="theme-name"]', "Autumn");
    field.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    await flushPromises();
    expect(theme.custom).toEqual([{ ...summer, name: "Autumn" }]);
  });

  it("deletes one on the second click only", async () => {
    theme.setColor("custom-1");
    await menu("custom-1", "delete-theme");
    expect(names()).toEqual(["Late summer"]);
    expect(find(action("delete-theme"))!.textContent).toContain("Click again to delete");
    await click(action("delete-theme"));
    expect(names()).toEqual([]);
    expect(theme.color).toBe("default");
  });
});

describe("the editor", () => {
  beforeEach(() => menu("custom-1", "edit-theme"));

  it("shows the app in the mode of the picked preview, then goes back", async () => {
    await click('[data-preview-mode="light"]');
    expect(root.dataset.theme).toBe("light");
    expect(theme.choice).toBe("dark");
    await click(action("cancel-theme"));
    expect(root.dataset.theme).toBe("dark");
  });

  it("has two colours in Simple, and every part in Advanced", async () => {
    const parts = () =>
      [...editor()!.querySelectorAll<HTMLElement>("[data-part]")].map((e) => e.dataset.part);
    expect(parts()).toEqual(["accent", "background"]);
    await click('[data-level="advanced"]');
    expect(parts()).toEqual(["accent", "background", "sidebar", "menus", "text"]);

    await type(hex("sidebar"), "#3b1230");
    await click(action("save-theme"));
    expect(theme.custom[0]).toMatchObject({
      advanced: true,
      colors: { ...summer.colors, sidebar: "#3b1230" },
    });
  });

  it("lets a part follow the page again", async () => {
    await click('[data-level="advanced"]');
    await type(hex("sidebar"), "#3b1230");
    await click('[data-reset="sidebar"]');
    expect(find<HTMLInputElement>(hex("sidebar"))!.value).toBe("#241a14");
    await click(action("save-theme"));
    expect(theme.custom[0]!.colors).toEqual(summer.colors);
  });

  it("picks each mode's colours on their own", async () => {
    await click('[data-level="advanced"]');
    await click('[data-testid="theme-split"]');
    await click('[data-preview-mode="light"]');
    await type(hex("background"), "#fff4e5");
    await click(action("save-theme"));
    const { modes } = theme.custom[0]!;
    expect(modes!.dark.background).toBe("#241a14");
    expect(modes!.light.background).toBe("#fff4e5");
  });

  it("gets Advanced's colours back after a look at Simple", async () => {
    await click('[data-level="advanced"]');
    await click('[data-testid="theme-split"]');
    await type(hex("menus"), "#3b1230");
    await click('[data-level="simple"]');
    await click('[data-level="advanced"]');
    expect(find('[data-testid="theme-split"]')!.dataset.state).toBe("checked");
    expect(find<HTMLInputElement>(hex("menus"))!.value).toBe("#3b1230");
  });

  it("says when a colour is changed to stay readable, and when it's for the other mode", async () => {
    const note = () => find('[data-testid="theme-note"]')!.textContent;
    expect(note()).toContain("easy to read");
    await type(hex("background"), "#808080");
    expect(note()).toContain("The background is shown as #");
    expect(find('[data-testid="theme-other-mode"]')).toBeNull();
    await type(hex("background"), "#fff4e5");
    expect(find('[data-testid="theme-other-mode"]')!.textContent).toContain("for light mode");
  });

  it("keeps the last colour while a hex code is wrong, and says how to write one", async () => {
    await type(hex("accent"), "#ff8");
    await type(hex("accent"), "#ff8z");
    await type(hex("accent"), "#ff8z", "change");
    expect(find('[data-part="accent"] [role="alert"]')!.textContent).toContain("six digits");
    expect(accent()).toContain("#ffff88");
  });
});

describe("a theme's code", () => {
  it("is copied from Share", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
    await menu("custom-1", "share-theme");
    await click(action("copy-theme"));
    expect(writeText).toHaveBeenCalledWith(themeCode(summer));
    expect(find(action("copy-theme"))!.textContent).toContain("Copied");
  });

  it("opens in the editor from Import, and is kept once saved", async () => {
    await click(action("import-theme"));
    const box = '[data-testid="theme-code-dialog"] textarea';
    await type(box, "hello");
    await click(action("preview-theme"));
    expect(find('[role="alert"]')!.textContent).toContain("isn't a Madoyomi theme code");
    await type(box, "madoyomi-theme:1:6adacd-0f1b1e:Sea%20glass");
    await click(action("preview-theme"));
    expect(find<HTMLInputElement>('[data-testid="theme-name"]')!.value).toBe("Sea glass");
    expect(accent()).toContain("#6adacd");
    expect(names()).toEqual(["Late summer"]);
    await click(action("save-theme"));
    expect(names()).toEqual(["Late summer", "Sea glass"]);
  });
});
