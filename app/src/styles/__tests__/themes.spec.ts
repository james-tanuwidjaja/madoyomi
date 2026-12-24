import { describe, expect, it } from "vitest";
import { COLOR_THEMES } from "../../stores/theme";
import { NEUTRALS } from "../../utils/customTheme";

/* The colour themes' values, read from the CSS itself (jsdom has no light-dark()): every theme sets the same variables,
   and its text, accent buttons and focus ring have enough contrast in the dark and the light mode. */

// Vitest empties CSS files, also with `?raw`, and TypeScript has no node types here, so node:fs is loaded untyped.
const fs = (await import("node:fs" as string)) as {
  readFileSync(path: string, encoding: "utf8"): string;
};
// Vitest runs with app/ as the working directory
const themesCss = fs.readFileSync("src/styles/themes.css", "utf8");
const tokensCss = fs.readFileSync("src/styles/tokens.css", "utf8");

type Mode = "dark" | "light";
type Vars = Record<string, string>;
type Rgb = [number, number, number];

const MODES: readonly Mode[] = ["dark", "light"];
const VARIABLES = [
  "--color-bg",
  "--color-surface",
  "--color-surface-raised",
  "--color-surface-sunken",
  "--color-accent",
  "--color-accent-hover",
  "--color-on-accent",
  "--color-accent-text",
  "--color-accent-soft",
];
const SURFACES = VARIABLES.slice(0, 4);

/** The innermost blocks of a stylesheet: selector to declarations. */
function blocks(css: string): { selector: string; vars: Vars }[] {
  const plain = css.replace(/\/\*[\s\S]*?\*\//g, "");
  return [...plain.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({
    selector: selector!.trim().replace(/\s+/g, " "),
    vars: Object.fromEntries(
      [...body!.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map(([, k, v]) => [k!, v!.trim()]),
    ),
  }));
}

const tokens = blocks(tokensCss);
const themes = blocks(themesCss);

function tokenBlock(selector: string): Vars {
  const found = tokens.find((b) => b.selector === selector);
  expect(found, selector).toBeDefined();
  return found!.vars;
}

const base: Record<Mode, Vars> = {
  dark: tokenBlock(":root"),
  light: { ...tokenBlock(":root"), ...tokenBlock(':root[data-theme="light"]') },
};

function themeBlock(id: string): Vars {
  const found = themes.filter((b) => b.selector.includes(`[data-color-theme="${id}"]`));
  expect(found, id).toHaveLength(1);
  return found[0]!.vars;
}

/** One side of `light-dark(light, dark)`. */
function side(value: string, mode: Mode): string {
  const m = /^light-dark\((#[0-9a-f]{6}), (#[0-9a-f]{6})\)$/.exec(value);
  expect(m, value).not.toBeNull();
  return mode === "light" ? m![1]! : m![2]!;
}

/** Every variable the app sees with a theme, in a mode. */
function resolved(id: string, mode: Mode): Vars {
  const own = Object.entries(themeBlock(id)).map(([k, v]) => [k, side(v, mode)]);
  return { ...base[mode], ...Object.fromEntries(own) };
}

/** A colour as it looks on `under` (translucent ones are blended). */
function paint(value: string, under: Rgb = [0, 0, 0]): Rgb {
  const hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(value);
  if (hex) return hex.slice(1).map((h) => parseInt(h, 16)) as Rgb;
  const rgb = /^rgb\((\d+) (\d+) (\d+) \/ (\d+)%\)$/.exec(value);
  expect(rgb, value).not.toBeNull();
  const alpha = Number(rgb![4]) / 100;
  return under.map((u, i) => Number(rgb![i + 1]) * alpha + u * (1 - alpha)) as Rgb;
}

/** WCAG's relative luminance and contrast ratio. */
function luminance(rgb: Rgb): number {
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function contrast(value: string, under: Rgb): number {
  const [hi, lo] = [luminance(paint(value, under)), luminance(under)].sort((a, b) => b - a);
  return (hi! + 0.05) / (lo! + 0.05);
}

it("blends and compares colours as WCAG does", () => {
  expect(contrast("#ffffff", [0, 0, 0])).toBeCloseTo(21);
  expect(contrast("#767676", [255, 255, 255])).toBeCloseTo(4.54, 2);
  expect(paint("rgb(0 0 0 / 50%)", [200, 100, 0])).toEqual([100, 50, 0]);
});

describe("the colour themes", () => {
  it("has one block for each theme of the store, and no others", () => {
    const ids = themes.map((b) => /data-color-theme="([^"]+)"/.exec(b.selector)?.[1]);
    expect(ids).toEqual(COLOR_THEMES.map((t) => t.id));
  });

  it.each(COLOR_THEMES)("$name sets every variable, for dark and light", ({ id }) => {
    const vars = themeBlock(id);
    expect(Object.keys(vars)).toEqual(VARIABLES);
    for (const v of Object.values(vars)) for (const mode of MODES) side(v, mode);
  });

  it.each(COLOR_THEMES.filter((t) => t.id !== "default"))(
    "$name applies to the app and to its preview",
    ({ id }) => {
      const block = themes.find((b) => b.selector.includes(`"${id}"`));
      expect(block?.selector).toBe(
        `:root[data-color-theme="${id}"], .theme-preview[data-color-theme="${id}"]`,
      );
    },
  );

  it.each(MODES)("previews the default theme as it is in tokens.css (%s)", (mode) => {
    for (const v of VARIABLES) expect(side(themeBlock("default")[v]!, mode), v).toBe(base[mode][v]);
  });

  it.each(COLOR_THEMES)("starts a theme of the user's own from $name's dark colours", (t) => {
    expect(t.accent).toBe(side(themeBlock(t.id)["--color-accent"]!, "dark"));
    expect(t.background).toBe(side(themeBlock(t.id)["--color-bg"]!, "dark"));
  });

  it.each(MODES)("works out the user's own themes against tokens.css's text (%s)", (mode) => {
    const n = NEUTRALS[mode];
    const ink = (alpha: number) => `rgb(${n.ink.join(" ")} / ${Math.round(alpha * 100)}%)`;
    const expected: Vars = {
      "--color-text": n.text,
      "--color-text-secondary": ink(n.secondary),
      "--color-text-tertiary": ink(n.tertiary),
      "--color-border": ink(n.border),
      "--color-border-strong": ink(n.borderStrong),
      "--color-surface-hover": ink(n.hover),
      "--color-fill": ink(n.fill),
      "--color-selected": ink(n.selected),
      ...(n.segment && { "--color-segment": ink(n.segment) }),
      "--color-danger": n.status[0],
      "--color-warning": n.status[1],
      "--color-success": n.status[2],
      "--color-danger-surface": n.callouts[0],
      "--color-warning-surface": n.callouts[1],
    };
    expect(base[mode]).toMatchObject(expected);
  });

  it("is pure black in Midnight's dark version, and the default in its light one", () => {
    // the pages lie on the surface, the rail on the background
    expect(resolved("midnight", "dark")["--color-bg"]).toBe("#000000");
    expect(resolved("midnight", "dark")["--color-surface"]).toBe("#000000");
    expect(resolved("midnight", "dark")["--color-accent"]).toBe(base.dark["--color-accent"]);
    expect(resolved("midnight", "light")).toEqual(resolved("default", "light"));
  });
});

describe.each(COLOR_THEMES)("$name's contrast", ({ id }) => {
  describe.each(MODES)("%s", (mode) => {
    const vars = resolved(id, mode);

    it.each(SURFACES)("reads on %s", (surface) => {
      const plain = paint(vars[surface]!);
      const hovered = paint(vars["--color-surface-hover"]!, plain);
      for (const under of [plain, hovered]) {
        expect(contrast(vars["--color-text"]!, under)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(vars["--color-text-secondary"]!, under)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(vars["--color-focus"]!, under)).toBeGreaterThanOrEqual(3);
      }
    });

    it("reads on accent buttons, and accent text reads on the page and on its tint", () => {
      for (const accent of ["--color-accent", "--color-accent-hover"])
        expect(contrast(vars["--color-on-accent"]!, paint(vars[accent]!))).toBeGreaterThanOrEqual(
          4.5,
        );
      for (const under of [...SURFACES, "--color-accent-soft"])
        expect(contrast(vars["--color-accent-text"]!, paint(vars[under]!))).toBeGreaterThanOrEqual(
          4.5,
        );
    });

    it("keeps danger, warning and success visible", () => {
      for (const status of ["--color-danger", "--color-warning", "--color-success"]) {
        expect(vars[status]).toBe(base[mode][status]);
        for (const surface of SURFACES)
          expect(contrast(vars[status]!, paint(vars[surface]!)), status).toBeGreaterThanOrEqual(3);
      }
    });
  });
});
