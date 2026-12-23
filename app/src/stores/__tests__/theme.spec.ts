import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import indexHtml from "../../../index.html?raw";
import { COLOR_THEMES, COLOR_THEME_KEY, THEME_KEY, useThemeStore } from "../theme";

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

beforeEach(() => {
  localStorage.clear();
  delete root.dataset.theme;
  delete root.dataset.colorTheme;
});

afterEach(() => {
  localStorage.clear();
  delete root.dataset.theme;
  delete root.dataset.colorTheme;
});

describe("index.html's theme script", () => {
  it("reads the store's keys", () => {
    expect(inlineScript()).toContain(JSON.stringify(THEME_KEY));
    expect(inlineScript()).toContain(JSON.stringify(COLOR_THEME_KEY));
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
