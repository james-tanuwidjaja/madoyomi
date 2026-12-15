import { copyFileSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, URL } from "node:url";
import process from "node:process";
import { defineConfig, type Plugin } from "vite";
import vue from "@vitejs/plugin-vue";
import { renderGuide } from "./src/markdown.ts";

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const outDir = here("../dist-docs");

/** GitHub Pages has no SPA fallback: a 404.html copy of index.html serves every unknown path. */
function spaFallback(): Plugin {
  return {
    name: "docs-spa-fallback",
    closeBundle() {
      const index = join(outDir, "index.html");
      if (existsSync(index)) copyFileSync(index, join(outDir, "404.html"));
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

/** The guide's pages (guide/*.md) as Vue components: rendered HTML, with site-relative links under `base`. */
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
      return { code: renderGuide(code, base, pngSize), map: null };
    },
  };
}

// The user guide site: its own Vite + Vue app. `DOCS_BASE=/madoyomi/` for GitHub Pages.
export default defineConfig({
  root: here("."),
  base: process.env.DOCS_BASE ?? "/",
  plugins: [guidePages(), vue({ include: [/\.vue$/, /\.md$/] }), spaFallback()],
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
