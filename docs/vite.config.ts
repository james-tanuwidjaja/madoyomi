import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, URL } from "node:url";
import process from "node:process";
import { defineConfig, type Plugin } from "vite";
import vue from "@vitejs/plugin-vue";
import { renderMarkdown } from "./src/markdown.ts";
import { forSite } from "./src/repo-docs.ts";
import { mdSections, vueSections, type Section } from "./src/extract.ts";
import { notFound, overview, pages, type Page } from "./src/pages.ts";

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const repoRoot = here("..");
const outDir = here("../dist-docs");
const shotsDir = here("public/screenshots");

/** `<title>` of a page, as the router sets it (src/router.ts). */
const pageTitle = (title: string) => `${title} - Madoyomi`;

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

/**
 * GitHub Pages has no SPA fallback. Each page gets its own copy of index.html (guide/<slug>.html, which Pages serves at
 * /guide/<slug>; roadmap.html, changelog.html; guide.html and guide/index.html for the overview at /guide) with the
 * page's title and description, so a page opens with status 200 and search engines index it; a 404.html copy serves
 * every other path (the app shows its "Page not found").
 */
function staticPages(): Plugin {
  return {
    name: "docs-static-pages",
    closeBundle() {
      const index = join(outDir, "index.html");
      if (!existsSync(index)) return;
      const html = readFileSync(index, "utf8");
      const copy = (title: string, description: string | null) =>
        html
          .replace(/<title>[^<]*<\/title>/, `<title>${escapeHtml(title)}</title>`)
          .replace(
            /(<meta\s+name="description"\s+content=")[^"]*(")/,
            (all, a: string, b: string) =>
              description ? `${a}${escapeHtml(description)}${b}` : all,
          );
      writeFileSync(join(outDir, "404.html"), copy(pageTitle(notFound.title), null));
      const write = (file: string, page: Page) => {
        mkdirSync(dirname(join(outDir, file)), { recursive: true });
        writeFileSync(join(outDir, file), copy(pageTitle(page.title), page.description));
      };
      for (const page of pages) write(`${page.path.slice(1)}.html`, page);
      write("guide.html", overview);
      write("guide/index.html", overview);
    },
  };
}

/** A PNG's size from its header, or null for a file that isn't one. */
function pngSize(file: string) {
  if (!existsSync(file)) return null;
  const head = readFileSync(file).subarray(0, 24);
  if (head.toString("latin1", 12, 16) !== "IHDR") return null;
  return { width: head.readUInt32BE(16), height: head.readUInt32BE(20) };
}

const INDEX_ID = "virtual:docs-index";
const SIZES_ID = "virtual:shot-sizes";

/**
 * Data built from the files, as virtual modules:
 * - `virtual:docs-index`: every page's sections (src/extract.ts) for the search and the "On this page" outline;
 * - `virtual:shot-sizes`: each screenshot's size, so <Shot> sets `width` and `height` and the page doesn't move.
 * The Roadmap and the Changelog (../ROADMAP.md, ../CHANGELOG.md) become Vue components: rendered markdown, with
 * site-relative links under `base` and their relative links (`RELEASING.md`) going to the files on GitHub.
 */
function docsData(): Plugin {
  let base = "/";
  return {
    name: "docs-data",
    enforce: "pre",
    configResolved(config) {
      base = config.base;
    },
    resolveId(id) {
      return id === INDEX_ID || id === SIZES_ID ? `\0${id}` : null;
    },
    load(id) {
      if (id === `\0${INDEX_ID}`) {
        const sections: Section[] = [];
        for (const page of [overview, ...pages]) {
          const file = join(repoRoot, page.file);
          this.addWatchFile(file);
          const text = readFileSync(file, "utf8");
          sections.push(
            ...(file.endsWith(".vue")
              ? vueSections(page.title, page.path, text)
              : mdSections(page.title, page.path, forSite(page.file, text))),
          );
        }
        return `export default ${JSON.stringify(sections)};`;
      }
      if (id === `\0${SIZES_ID}`) {
        const sizes: Record<string, [number, number]> = {};
        for (const name of readdirSync(shotsDir)) {
          const size = pngSize(join(shotsDir, name));
          if (size) sizes[name] = [size.width, size.height];
        }
        return `export default ${JSON.stringify(sizes)};`;
      }
      return null;
    },
    transform(code, id) {
      if (!id.endsWith(".md")) return null;
      const name = id.split(/[\\/]/).pop()!;
      const sizeOf = (src: string) =>
        src.startsWith("/screenshots/") ? pngSize(join(shotsDir, src.slice(13))) : null;
      return { code: renderMarkdown(forSite(name, code), base, sizeOf), map: null };
    },
  };
}

// The user guide site: its own Vite + Vue app. `DOCS_BASE=/madoyomi/` for GitHub Pages.
export default defineConfig({
  root: here("."),
  base: process.env.DOCS_BASE ?? "/",
  plugins: [docsData(), vue({ include: [/\.vue$/, /\.md$/] }), staticPages()],
  define: {
    __APP_VERSION__: JSON.stringify(readFileSync(here("../VERSION"), "utf8").trim()),
  },
  server: {
    port: 5180,
    // The app's design tokens (app/src/styles/tokens.css) and ROADMAP.md / CHANGELOG.md live outside docs/
    fs: { allow: [here("..")] },
  },
  build: {
    outDir,
    emptyOutDir: true,
  },
});
