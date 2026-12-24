import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import indexHtml from "../../../index.html?raw";
import {
  COLOR_THEMES,
  COLOR_THEME_KEY,
  CUSTOM_STYLE_KEY,
  CUSTOM_THEMES_KEY,
  THEME_KEY,
  useThemeStore,
} from "../theme";
import { themeStyle, type CustomTheme } from "../../utils/customTheme";

/* The theme before and after the app loads: index.html's inline script sets the stored
   theme before the first paint, which a screenshot can't catch, and the store keeps the choice. */

/** The classic (non-module) inline script of index.html, read with the DOM parser. */
function inlineScript(): string {
  const doc = new DOMParser().parseFromString(indexHtml, "text/html");
  const scripts = [...doc.querySelectorAll("script")]
    .filter((s) => !s.hasAttribute("src") && (s.type === "" || s.type === "text/javascript"))
    .map((s) => s.textContent ?? "");
  expect(scripts).toHaveLength(1);
  return scripts[0]!;
}

const root = document.documentElement;

const sea: CustomTheme = {
  id: "custom-1",
  name: "Sea",
  advanced: false,
  colors: { accent: "#6adacd", background: "#0f1b1e" },
  modes: null,
};
const accent = () => root.style.getPropertyValue("--color-accent");

beforeEach(() => {
  localStorage.clear();
  delete root.dataset.theme;
  delete root.dataset.colorTheme;
  root.removeAttribute("style");
});

afterEach(() => {
  localStorage.clear();
  delete root.dataset.theme;
  delete root.dataset.colorTheme;
  root.removeAttribute("style");
});

describe("index.html's theme script", () => {
  it("reads the store's keys", () => {
    expect(inlineScript()).toContain(JSON.stringify(THEME_KEY));
    expect(inlineScript()).toContain(JSON.stringify(COLOR_THEME_KEY));
    expect(inlineScript()).toContain(JSON.stringify(CUSTOM_STYLE_KEY));
  });

  it.each(COLOR_THEMES.filter((t) => t.id !== "default"))(
    "applies a stored $name colour theme before the app loads, apart from dark and light",
    ({ id }) => {
      localStorage.setItem(COLOR_THEME_KEY, id);
      new Function(inlineScript())();
      expect(root.dataset.colorTheme).toBe(id);
      expect(root.dataset.theme).toBeUndefined();
    },
  );

  it("applies one of the user's own themes as the store kept it", () => {
    setActivePinia(createPinia());
    useThemeStore().save(sea);
    const kept = root.getAttribute("style");
    expect(kept).toContain("light-dark(");
    root.removeAttribute("style");
    new Function(inlineScript())();
    expect(root.getAttribute("style")).toBe(kept);
    expect(root.dataset.colorTheme).toBeUndefined();
  });

  it("keeps the default colours when that theme's variables are missing or broken", () => {
    localStorage.setItem(COLOR_THEME_KEY, "custom-1");
    for (const kept of [null, "{oops"]) {
      if (kept) localStorage.setItem(CUSTOM_STYLE_KEY, kept);
      expect(() => new Function(inlineScript())()).not.toThrow();
      expect(accent()).toBe("");
    }
  });

  it.each([null, "default", "purple"])("keeps the default colours for %s", (color) => {
    localStorage.setItem(THEME_KEY, "dark");
    if (color !== null) localStorage.setItem(COLOR_THEME_KEY, color);
    new Function(inlineScript())();
    expect(root.dataset.colorTheme).toBeUndefined();
    expect(root.dataset.theme).toBe("dark");
  });

  it.each(["dark", "light"])("applies a stored %s theme before the app loads", (theme) => {
    localStorage.setItem(THEME_KEY, theme);
    new Function(inlineScript())();
    expect(root.dataset.theme).toBe(theme);
  });

  it.each([null, "system", "purple"])("leaves the theme to Windows for %s", (theme) => {
    if (theme !== null) localStorage.setItem(THEME_KEY, theme);
    new Function(inlineScript())();
    expect(root.dataset.theme).toBeUndefined();
  });

  it("doesn't throw when storage is unavailable", () => {
    const script = inlineScript().split("localStorage").join("brokenStorage");
    const brokenStorage = {
      getItem() {
        throw new Error("denied");
      },
    };
    expect(() => new Function("brokenStorage", script)(brokenStorage)).not.toThrow();
    expect(root.dataset.theme).toBeUndefined();
  });
});

describe("the theme store", () => {
  beforeEach(() => setActivePinia(createPinia()));

  it("starts from what the script applied, and keeps the choice", () => {
    localStorage.setItem(THEME_KEY, "light");
    const theme = useThemeStore();
    expect(theme.choice).toBe("light");
    expect(root.dataset.theme).toBe("light");

    theme.set("dark");
    expect(root.dataset.theme).toBe("dark");
    expect(localStorage.getItem(THEME_KEY)).toBe("dark");
  });

  it("removes the key and the attribute for System", () => {
    localStorage.setItem(THEME_KEY, "dark");
    const theme = useThemeStore();
    theme.set("system");
    expect(root.dataset.theme).toBeUndefined();
    expect(localStorage.getItem(THEME_KEY)).toBeNull();
  });

  it("ignores an unknown choice", () => {
    const theme = useThemeStore();
    theme.set("purple" as never);
    expect(theme.choice).toBe("system");
    expect(root.dataset.theme).toBeUndefined();
  });

  it("keeps the colour theme under its own key, and leaves dark and light alone", () => {
    localStorage.setItem(THEME_KEY, "light");
    localStorage.setItem(COLOR_THEME_KEY, "plum");
    const theme = useThemeStore();
    expect(theme.color).toBe("plum");
    expect(root.dataset.colorTheme).toBe("plum");

    theme.setColor("midnight");
    expect(root.dataset.colorTheme).toBe("midnight");
    expect(localStorage.getItem(COLOR_THEME_KEY)).toBe("midnight");
    expect(root.dataset.theme).toBe("light");
    expect(localStorage.getItem(THEME_KEY)).toBe("light");

    theme.setColor("default");
    expect(root.dataset.colorTheme).toBeUndefined();
    expect(localStorage.getItem(COLOR_THEME_KEY)).toBeNull();
  });

  it("keeps the look of a choice made before there were colour themes", () => {
    localStorage.setItem(THEME_KEY, "dark");
    const theme = useThemeStore();
    expect(theme.choice).toBe("dark");
    expect(theme.color).toBe("default");
    expect(root.dataset.colorTheme).toBeUndefined();
  });

  it("ignores an unknown colour theme", () => {
    localStorage.setItem(COLOR_THEME_KEY, "purple");
    const theme = useThemeStore();
    expect(theme.color).toBe("default");
    theme.setColor("purple" as never);
    expect(theme.color).toBe("default");
    expect(root.dataset.colorTheme).toBeUndefined();
  });
});

describe("the user's own themes", () => {
  beforeEach(() => setActivePinia(createPinia()));

  it("saves a new one under an id of its own, uses it, and keeps it for the next start", () => {
    const theme = useThemeStore();
    theme.setColor("plum");
    const saved = theme.save({ ...sea, id: "", name: "  Sea  " });
    expect(saved).toEqual(sea);
    expect(theme.color).toBe("custom-1");
    expect(root.dataset.colorTheme).toBeUndefined();
    expect(accent()).toBe(themeStyle(sea)["--color-accent"]);
    expect(theme.save({ ...sea, id: "" }).id).toBe("custom-2");

    setActivePinia(createPinia());
    const again = useThemeStore();
    expect(again.custom.map((t) => t.id)).toEqual(["custom-1", "custom-2"]);
    expect(again.own?.id).toBe("custom-2");
    expect(accent()).toBe(themeStyle(sea)["--color-accent"]);
  });

  it("changes one in place, and the app and the kept variables with it", () => {
    const theme = useThemeStore();
    theme.save(sea);
    const changed = { ...sea, name: "Ember", colors: { ...sea.colors, accent: "#ff8a5c" } };
    theme.save(changed);
    expect(theme.custom).toEqual([changed]);
    expect(accent()).toBe(themeStyle(changed)["--color-accent"]);
    expect(JSON.parse(localStorage.getItem(CUSTOM_STYLE_KEY)!)).toEqual(themeStyle(changed));
  });

  it("goes back to the default when the one in use is deleted, and leaves another choice alone", () => {
    const theme = useThemeStore();
    theme.save(sea);
    theme.save({ ...sea, id: "" });
    theme.remove("custom-1");
    expect(theme.color).toBe("custom-2");
    theme.remove("custom-2");
    expect(theme.color).toBe("default");
    expect(root.style.length).toBe(0);
    for (const key of [COLOR_THEME_KEY, CUSTOM_THEMES_KEY, CUSTOM_STYLE_KEY])
      expect(localStorage.getItem(key)).toBeNull();
  });

  it("takes its variables away again for a built-in theme", () => {
    const theme = useThemeStore();
    theme.save({ ...sea, advanced: true, colors: { ...sea.colors, text: "#ffe9d6" } });
    expect(root.style.getPropertyValue("--color-text")).not.toBe("");
    theme.setColor("plum");
    expect(root.style.length).toBe(0);
    expect(root.dataset.colorTheme).toBe("plum");
  });

  it("previews a draft in a mode without keeping either", () => {
    const theme = useThemeStore();
    theme.set("dark");
    theme.setColor("plum");
    theme.preview = { theme: sea, mode: "light" };
    expect(root.dataset.theme).toBe("light");
    expect(root.dataset.colorTheme).toBeUndefined();
    expect(accent()).toBe(themeStyle(sea)["--color-accent"]);
    expect(localStorage.getItem(THEME_KEY)).toBe("dark");
    expect(localStorage.getItem(COLOR_THEME_KEY)).toBe("plum");
    expect(localStorage.getItem(CUSTOM_STYLE_KEY)).toBeNull();

    theme.preview = null;
    expect(root.dataset.theme).toBe("dark");
    expect(root.dataset.colorTheme).toBe("plum");
    expect(root.style.length).toBe(0);
  });

  it("starts a draft from the colours in use, with a name that is free", () => {
    const theme = useThemeStore();
    theme.setColor("plum");
    expect(theme.draft()).toEqual({
      id: "",
      name: "My theme",
      advanced: false,
      colors: { accent: "#cfabf9", background: "#1a1623" },
      modes: null,
    });
    theme.save({ ...sea, name: "My theme" });
    expect(theme.draft()).toEqual({ ...sea, id: "", name: "My theme 2" });
  });

  it.each([
    "{oops",
    '{"a":1}',
    JSON.stringify([
      null,
      { ...sea, id: "plum" },
      { ...sea, colors: { accent: "red;}", background: "#000000" } },
    ]),
  ])("ignores stored themes that aren't any: %s", (stored) => {
    localStorage.setItem(CUSTOM_THEMES_KEY, stored);
    localStorage.setItem(COLOR_THEME_KEY, "custom-1");
    const theme = useThemeStore();
    expect(theme.custom).toEqual([]);
    expect(theme.color).toBe("default");
  });
});
