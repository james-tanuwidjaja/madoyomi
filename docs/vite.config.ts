import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, URL } from "node:url";
import process from "node:process";
import { defineConfig, type Plugin } from "vite";
import vue from "@vitejs/plugin-vue";
import { renderGuide, repoLinks } from "./src/markdown.ts";
import { pages, roadmapPage } from "./src/pages.ts";

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const outDir = here("../dist-docs");

/** `<title>` of a page, as the router sets it. */
const pageTitle = (title: string) => `${title} - Madoyomi user guide`;

/**
 * GitHub Pages has no SPA fallback. Each guide page gets its own copy of index.html (guide/<slug>.html, which Pages
 * serves at /guide/<slug>; the roadmap's is roadmap.html) with the page's title, so a page opens with status 200 and
 * search engines index it; a 404.html copy serves every other path (the app shows its "Page not found").
 */
function staticPages(): Plugin {
  return {
    name: "docs-static-pages",
    closeBundle() {
      const index = join(outDir, "index.html");
      if (!existsSync(index)) return;
      copyFileSync(index, join(outDir, "404.html"));
      const html = readFileSync(index, "utf8");
      const titled = (title: string) =>
        html.replace(/<title>[^<]*<\/title>/, `<title>${pageTitle(title)}</title>`);
      mkdirSync(join(outDir, "guide"), { recursive: true });
      for (const page of pages) {
        writeFileSync(join(outDir, "guide", `${page.slug}.html`), titled(page.title));
      }
      writeFileSync(join(outDir, `${roadmapPage.path.slice(1)}.html`), titled(roadmapPage.title));
    },
  };
}

/** A PNG's size from its header (public/ holds the screenshots), or null for a file that isn't one. */
function pngSize(src: string) {
  const file = join(here("public"), decodeURI(src).replace(/^\//, ""));
  if (!src.startsWith("/") || !existsSync(file)) return null;
  const head = readFileSync(file).subarray(0, 24);
  if (head.toString("latin1", 12, 16) !== "IHDR") return null;
  return { width: head.readUInt32BE(16), height: head.readUInt32BE(20) };
}

/**
 * The guide's pages (guide/*.md) and the roadmap (../ROADMAP.md) as Vue components: rendered HTML, with site-relative
 * links under `base`. The roadmap's relative links (CHANGELOG.md) go to the files on GitHub.
 */
function guidePages(): Plugin {
  let base = "/";
  return {
    name: "docs-guide-pages",
    enforce: "pre",
    configResolved(config) {
      base = config.base;
    },
    transform(code, id) {
      if (!id.endsWith(".md")) return null;
      const source = id.endsWith("/ROADMAP.md") ? repoLinks(code) : code;
      return { code: renderGuide(source, base, pngSize), map: null };
    },
  };
}

// The user guide site: its own Vite + Vue app. `DOCS_BASE=/madoyomi/` for GitHub Pages.
export default defineConfig({
  root: here("."),
  base: process.env.DOCS_BASE ?? "/",
  plugins: [guidePages(), vue({ include: [/\.vue$/, /\.md$/] }), staticPages()],
  define: {
    __APP_VERSION__: JSON.stringify(readFileSync(here("../VERSION"), "utf8").trim()),
  },
  server: {
    port: 5180,
    // The app's design tokens (app/src/styles/tokens.css) live outside docs/
    fs: { allow: [here("..")] },
  },
  build: {
    outDir,
    emptyOutDir: true,
  },
});
