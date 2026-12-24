import { describe, expect, it } from "vitest";
import { contrast, fromLch, mix, paint, parseHex, toLch, toRgb } from "../color";
import {
  NEUTRALS,
  THEME_MODES,
  colorsFor,
  deriveTheme,
  modeOf,
  parseThemeCode,
  partColor,
  readTheme,
  splitModes,
  themeChanges,
  themeCode,
  themeStyle,
  type CustomTheme,
  type ThemeColors,
  type ThemeMode,
} from "../customTheme";

/* The user's own themes: whatever colours they pick, the text and the controls they give are readable. */

const theme = (part: Partial<CustomTheme> = {}): CustomTheme => ({
  id: "custom-1",
  name: "Late summer",
  advanced: false,
  colors: { accent: "#ff8a5c", background: "#241a14" },
  modes: null,
  ...part,
});

describe("the colour maths", () => {
  it("goes to OKLCH and back", () => {
    for (const hex of ["#000000", "#ffffff", "#ff8a5c", "#0a6cff", "#152016"])
      expect(fromLch(toLch(hex))).toBe(hex);
  });

  it("keeps a colour no screen has within what it has, at the same lightness", () => {
    const hex = fromLch({ l: 0.5, c: 0.5, h: 2 });
    expect(hex).toMatch(/^#[0-9a-f]{6}$/);
    expect(toLch(hex).l).toBeCloseTo(0.5, 1);
  });

  it("blends and compares as WCAG does", () => {
    expect(contrast([255, 255, 255], [0, 0, 0])).toBeCloseTo(21);
    expect(contrast(toRgb("#767676"), [255, 255, 255])).toBeCloseTo(4.54, 2);
    expect(mix("#ffffff", "#000000", 0.5)).toBe("#808080");
  });

  it.each([
    ["#FF8A5C", "#ff8a5c"],
    [" ff8a5c ", "#ff8a5c"],
    ["#f80", "#ff8800"],
    ["#ff8a5", null],
    ["red", null],
    ["", null],
  ])("reads %j as %j", (text, hex) => expect(parseHex(text)).toBe(hex));
});

/** The lowest contrast of each kind in a theme's variables, with what the app lays on its surfaces. */
function lowest(colors: ThemeColors, mode: ThemeMode) {
  const n = NEUTRALS[mode];
  const v = deriveTheme(colors, mode);
  const rgb = (name: string) => toRgb(v[`--color-${name}`]!);
  const surfaces = ["bg", "surface", "surface-raised", "surface-sunken"].map(rgb);
  const text = colors.text
    ? ["text", "text-secondary", "text-tertiary"].map((t) => () => rgb(t))
    : [
        () => toRgb(n.text),
        ...[n.secondary, n.tertiary].map(
          (a) => (under: Parameters<typeof paint>[2]) => paint(n.ink, a, under),
        ),
      ];
  const under = surfaces.flatMap((s) => [0, n.hover, n.fill].map((a) => paint(n.ink, a, s)));
  const soft = rgb("accent-soft");
  return {
    text: Math.min(...under.flatMap((u) => text.map((t) => contrast(t(u), u)))),
    callout: Math.min(...n.callouts.map((c) => contrast(text[0]!([0, 0, 0]), toRgb(c)))),
    button: Math.min(...["accent", "accent-hover"].map((a) => contrast(rgb("on-accent"), rgb(a)))),
    link: Math.min(...[...under, soft].map((u) => contrast(rgb("accent-text"), u))),
    accent: Math.min(...surfaces.map((s) => contrast(rgb("accent"), s))),
    status: Math.min(...under.flatMap((u) => n.status.map((c) => contrast(toRgb(c), u)))),
  };
}

/** The same "random" colours in every run. */
function colorsFrom(seed: number) {
  let s = seed;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return `#${(s >>> 8).toString(16).padStart(6, "0")}`;
  };
}

describe("a theme's colours", () => {
  const HARD = ["#000000", "#ffffff", "#808080", "#ff0000", "#00ff00", "#0000ff", "#ffff00"];
  const next = colorsFrom(7);
  const picks: ThemeColors[] = [
    ...HARD.flatMap((accent) => HARD.map((background) => ({ accent, background }))),
    ...HARD.flatMap((a, i) =>
      HARD.map((b, j) => ({
        accent: a,
        background: b,
        sidebar: HARD[(i + j) % 7]!,
        menus: HARD[(i + 3) % 7]!,
        text: HARD[(j + 5) % 7]!,
      })),
    ),
    ...Array.from({ length: 200 }, () => ({ accent: next(), background: next() })),
    ...Array.from({ length: 300 }, () => ({
      accent: next(),
      background: next(),
      sidebar: next(),
      menus: next(),
      text: next(),
    })),
  ];

  it.each(THEME_MODES)("stay readable whatever is picked (%s)", (mode) => {
    for (const colors of picks) {
      const low = lowest(colors, mode);
      const { accent, ...text } = low;
      const readable = accent >= 3 && Math.min(...Object.values(text)) >= 4.5;
      expect(readable, JSON.stringify({ colors, low })).toBe(true);
    }
  });

  it("are the picked ones where those are readable", () => {
    const vars = deriveTheme({ accent: "#ff8a5c", background: "#241a14" }, "dark");
    expect(vars["--color-accent"]).toBe("#ff8a5c");
    expect(vars["--color-bg"]).toBe("#241a14");
    expect(vars["--color-surface"]).toBe("#241a14");
    expect(vars).not.toHaveProperty("--color-text");
    expect(themeChanges(theme(), "dark")).toEqual([]);
  });

  it("make a light version of a dark background, and the other way round", () => {
    const light = deriveTheme({ accent: "#ff8a5c", background: "#241a14" }, "light");
    expect(modeOf(light["--color-bg"]!)).toBe("light");
    const dark = deriveTheme({ accent: "#ff8a5c", background: "#fff6ea" }, "dark");
    expect(modeOf(dark["--color-bg"]!)).toBe("dark");
  });

  it("say which picks a mode shows another shade of, but not those for the other mode", () => {
    const grey = theme({ colors: { accent: "#ff8a5c", background: "#808080" } });
    const [change, ...others] = themeChanges(grey, "dark");
    expect(others).toEqual([]);
    expect(change).toMatchObject({ part: "background", from: "#808080" });
    expect(toLch(change!.to).l).toBeLessThan(toLch("#808080").l);

    // the accent is one colour for both, so a darker shade of it on a light page counts
    expect(themeChanges(theme(), "light").map((c) => c.part)).toEqual(["accent"]);

    const split = theme({ advanced: true, modes: { dark: grey.colors, light: grey.colors } });
    expect(themeChanges(split, "light").map((c) => c.part)).toContain("background");
  });

  it("are written for both modes, with tokens.css's text in the one without its own", () => {
    const style = themeStyle(
      theme({
        advanced: true,
        modes: {
          dark: { accent: "#ff8a5c", background: "#241a14", text: "#ffe9d6" },
          light: { accent: "#b64814", background: "#fff6ea" },
        },
      }),
    );
    expect(style["--color-text"]).toBe("light-dark(#18181b, #ffe9d6)");
    expect(style["--color-text-secondary"]).toMatch(/^light-dark\(rgb\(0 0 0 \/ 71%\), #/);
    expect(style["--color-bg"]).toBe("light-dark(#fff6ea, #241a14)");
  });
});

describe("Simple and Advanced", () => {
  const extras = { accent: "#ff8a5c", background: "#241a14", sidebar: "#3b1230" };

  it("uses the other parts' colours only in Advanced", () => {
    expect(colorsFor(theme({ colors: extras }), "dark")).not.toHaveProperty("sidebar");
    expect(colorsFor(theme({ colors: extras, advanced: true }), "dark")).toEqual(extras);
  });

  it("starts a part without a colour from the one it has now", () => {
    const t = theme({ advanced: true });
    expect(partColor(t, "dark", "sidebar")).toBe("#241a14");
    expect(partColor(t, "light", "text")).toBe(NEUTRALS.light.text);
    expect(partColor(theme({ advanced: true, colors: extras }), "dark", "sidebar")).toBe("#3b1230");
  });

  it("looks the same after giving each mode its own colours", () => {
    const t = theme({ advanced: true, colors: { ...extras, menus: "#ff8800", text: "#ffe9d6" } });
    expect(themeStyle({ ...t, modes: splitModes(t) })).toEqual(themeStyle(t));
  });
});

describe("a theme's code", () => {
  const advanced = theme({
    advanced: true,
    name: "Gr\u00fcn: 100% / \u5922",
    colors: { accent: "#8fd14f", background: "#152016", text: "#ffe9d6" },
  });

  it("is short, plain text", () => {
    expect(themeCode(theme())).toBe("madoyomi-theme:1:ff8a5c-241a14:Late%20summer");
    expect(themeCode(advanced)).toMatch(/^[!-~]+$/);
  });

  it.each([
    ["simple", theme()],
    ["advanced", advanced],
    ["a colour set for each mode", theme({ ...advanced, modes: splitModes(advanced) })],
  ])("brings back the same theme: %s", (_, t) => {
    const back = parseThemeCode(`\n ${themeCode(t)} `)!;
    expect(back.id).toBe("");
    expect(back.name).toBe(t.name);
    expect(themeStyle(back)).toEqual(themeStyle(t));
    expect(themeCode(back)).toBe(themeCode(t));
  });

  it.each([
    "",
    "Late summer",
    "madoyomi-theme:2:ff8a5c-241a14:New",
    "madoyomi-theme:1:ff8a5c:One",
    "madoyomi-theme:1:ff8a5c-auto:No%20page",
    "madoyomi-theme:1:ff8a5c-241a1g:Not%20hex",
    "madoyomi-theme:1:ff8a5c-241a14-auto:Three",
    "madoyomi-theme:1:ff8a5c-241a14.ff8a5c-241a14:Simple%20twice",
    "madoyomi-theme:1:ff8a5c-241a14-auto-auto-auto.ff8a5c-241a14:Half",
    "madoyomi-theme:1:ff8a5c-241a14:%E0%A4%A",
  ])("isn't one: %j", (text) => expect(parseThemeCode(text)).toBeNull());

  it("gives a theme without a name one, and cuts a long one", () => {
    expect(parseThemeCode("madoyomi-theme:1:ff8a5c-241a14:")?.name).toBe("My theme");
    expect(parseThemeCode(`madoyomi-theme:1:ff8a5c-241a14:${"a".repeat(99)}`)?.name).toHaveLength(
      40,
    );
  });
});

describe("a stored theme", () => {
  it("is read back as it was", () => {
    const t = theme({ advanced: true, modes: splitModes(theme()) });
    expect(readTheme(JSON.parse(JSON.stringify(t)))).toEqual(t);
  });

  it.each([
    null,
    "custom-1",
    {},
    { ...theme(), id: "plum" },
    { ...theme(), colors: { accent: "#ff8a5c" } },
    { ...theme(), colors: { accent: "#ff8a5c", background: "url(x)" } },
  ])("isn't one: %j", (v) => expect(readTheme(v)).toBeNull());

  it("loses only the parts that are wrong", () => {
    const t = readTheme({
      ...theme({ advanced: true }),
      name: 7,
      colors: { accent: "#ff8a5c", background: "#241a14", menus: "red", text: "#ffe9d6" },
      modes: { dark: {} },
    })!;
    expect(t.name).toBe("My theme");
    expect(t.colors).toEqual({ accent: "#ff8a5c", background: "#241a14", text: "#ffe9d6" });
    expect(t.modes).toBeNull();
  });
});
