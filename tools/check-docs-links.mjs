#!/usr/bin/env node
// Checks the user guide site (docs/) for links it must not have, and for broken ones:
//
// - External URLs only to an allowlist: this repo on GitHub and its Pages site, mpv.io, tauri.app, the upstream
//   projects README.md credits, the reserved example domains and loopback (the screenshot tooling).
// - Never a release file (`/releases/download/`, `/releases/latest/download/`) or a versioned release: downloads go to `/releases/latest`.
// - Never a repo-like URL (an extension index, an APK, raw.githubusercontent.com) other than the placeholder
//   https://example.com/index.min.json.
// - Site links (`/guide/<page>#anchor`, `/roadmap#anchor`) to pages and headings that exist; images to files in
//   public/screenshots/.
// - The roadmap page renders ../ROADMAP.md, so its URLs go through the same checks, and its relative links (to files
//   in the repo, which the site sends to GitHub) must name files that exist.
// - Images only as PNGs in public/screenshots/, each under MAX_PNG_BYTES.
//
//   node tools/check-docs-links.mjs [docs-dir]     exit code 1 and one line per problem when something is wrong

import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, extname, join, relative, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { slugify } from "../docs/src/slug.ts";

export const PLACEHOLDER_REPO = "https://example.com/index.min.json";
export const MAX_PNG_BYTES = 300 * 1024;
/** The site's path of the roadmap page, rendered from the repo's ROADMAP.md (docs/src/pages.ts). */
export const ROADMAP_PATH = "/roadmap";

const ALLOWED_PREFIXES = [
  "https://github.com/james-tanuwidjaja/madoyomi",
  "https://james-tanuwidjaja.github.io/madoyomi",
  "https://mpv.io",
  "https://tauri.app",
  "https://github.com/Suwayomi/Suwayomi-Server",
  "https://github.com/aniyomiorg/aniyomi",
  "https://github.com/mihonapp/mihon",
  // XML namespaces (SVG), not links
  "http://www.w3.org/",
];

/** Reserved for examples (RFC 2606) and loopback: never anyone's content. */
const ALLOWED_HOSTS = new Set([
  "example.com",
  "example.org",
  "example.net",
  "localhost",
  "127.0.0.1",
]);

const REPO_LIKE = [/\/index(\.min)?\.json$/i, /\/index\.pb$/i, /\/repo\.json$/i, /\.apk$/i];

const SCANNED = new Set([
  ".md",
  ".vue",
  ".ts",
  ".mts",
  ".js",
  ".mjs",
  ".html",
  ".json",
  ".css",
  ".svg",
]);
const IMAGES = new Set([".png", ".jpg", ".jpeg", ".gif", ".webp", ".avif", ".bmp", ".ico"]);
const SKIPPED_DIRS = new Set(["node_modules", "dist", ".vite"]);
const SKIPPED_FILES = new Set([
  "package.json",
  "pnpm-lock.yaml",
  "tsconfig.json",
  ".prettierrc.json",
  ".prettierignore",
]);

/** A prefix matches the URL itself, or the URL followed by a path, query or fragment. */
function hasPrefix(url, prefix) {
  if (!url.startsWith(prefix)) return false;
  const next = url.charAt(prefix.length);
  return next === "" || prefix.endsWith("/") || next === "/" || next === "?" || next === "#";
}

/** Why an external URL isn't allowed on the site, or null when it is. */
export function checkUrl(url) {
  let u;
  try {
    u = new URL(url);
  } catch {
    return `not a valid URL: ${url}`;
  }
  if (/\/releases\/(latest\/)?download\//.test(u.pathname)) {
    return `links to a release file (use https://github.com/james-tanuwidjaja/madoyomi/releases/latest): ${url}`;
  }
  const release = /\/releases\/([^/?#]+)/.exec(u.pathname);
  if (release && release[1] !== "latest") {
    return `links to a versioned release (use .../releases/latest): ${url}`;
  }
  const bare = `${u.origin}${u.pathname}`;
  if (
    bare !== PLACEHOLDER_REPO &&
    (u.hostname === "raw.githubusercontent.com" || REPO_LIKE.some((r) => r.test(u.pathname)))
  ) {
    return `looks like an extension repo or file (only ${PLACEHOLDER_REPO} is allowed): ${url}`;
  }
  if (ALLOWED_HOSTS.has(u.hostname)) return null;
  if (ALLOWED_PREFIXES.some((p) => hasPrefix(url, p))) return null;
  return `external link not on the allowlist (tools/check-docs-links.mjs): ${url}`;
}

/**
 * Every http(s) URL in a text, with its line (1-based). Trailing punctuation and markdown/HTML delimiters are cut;
 * a URL built in code (`http://${host}`) isn't a link and is skipped.
 */
export function extractUrls(text) {
  const out = [];
  const lines = text.split(/\r?\n/);
  lines.forEach((line, i) => {
    for (const m of line.matchAll(/https?:\/\/[^\s"'`<>()\[\]{}|\\]+/g)) {
      const url = m[0].replace(/[.,;:!?*_]+$/, "");
      if (!url.includes("$")) out.push({ url, line: i + 1 });
    }
  });
  return out;
}

/** Site-relative targets in a guide page: markdown links and images, and raw HTML href/src. */
export function extractSiteLinks(text) {
  const out = [];
  text.split(/\r?\n/).forEach((line, i) => {
    for (const m of line.matchAll(/(!?)\[[^\]]*\]\((\/[^)\s]*|#[^)\s]*)\)/g)) {
      out.push({ target: m[2], image: m[1] === "!", line: i + 1 });
    }
    for (const m of line.matchAll(/\b(href|src)="(\/(?!\/)[^"]*|#[^"]*)"/g)) {
      out.push({ target: m[2], image: m[1] === "src", line: i + 1 });
    }
  });
  return out;
}

/** The anchors of a guide page: its `##` and `###` headings, as the site renders them. */
export function anchorsOf(markdown) {
  const out = new Set();
  for (const m of markdown.matchAll(/^#{2,3}\s+(.+)$/gm)) out.add(slugify(m[1].trim()));
  return out;
}

function walk(dir, files = []) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    const st = statSync(path);
    if (st.isDirectory()) {
      if (!SKIPPED_DIRS.has(name)) walk(path, files);
    } else files.push(path);
  }
  return files;
}

/**
 * Every problem in ROADMAP.md (its text), as "ROADMAP.md:line: message": URLs as checkUrl, relative links to files
 * that exist next to it (`exists(target)`), and no site paths, which wouldn't work on GitHub.
 */
export function checkRoadmap(text, exists) {
  const problems = [];
  text.split(/\r?\n/).forEach((line, i) => {
    for (const m of line.matchAll(/\]\(([^)\s]+)\)/g)) {
      const target = m[1];
      if (/^https?:/.test(target) || target.startsWith("#")) continue;
      if (target.startsWith("/")) {
        problems.push(`ROADMAP.md:${i + 1}: site path (it wouldn't work on GitHub): ${target}`);
      } else if (!exists(target.split("#")[0])) {
        problems.push(`ROADMAP.md:${i + 1}: missing file: ${target}`);
      }
    }
  });
  for (const { url, line } of extractUrls(text)) {
    const why = checkUrl(url);
    if (why) problems.push(`ROADMAP.md:${line}: ${why}`);
  }
  return problems;
}

/**
 * Every problem in the site under `docsDir`, as "file:line: message". `roadmapFile` is the ROADMAP.md the roadmap page
 * renders (the repo's, next to docs/).
 */
export function checkDocs(docsDir, roadmapFile = join(docsDir, "..", "ROADMAP.md")) {
  const problems = [];
  const rel = (p) => relative(docsDir, p).split(sep).join("/");
  const report = (file, line, msg) =>
    problems.push(`docs/${rel(file)}${line ? `:${line}` : ""}: ${msg}`);
  const guideDir = join(docsDir, "guide");
  const shotsDir = join(docsDir, "public", "screenshots");
  const pages = new Map();
  for (const f of readdirSync(guideDir)) {
    if (f.endsWith(".md")) pages.set(f.slice(0, -3), readFileSync(join(guideDir, f), "utf8"));
  }
  const roadmap = safeExists(roadmapFile) ? readFileSync(roadmapFile, "utf8") : null;
  if (roadmap !== null) {
    problems.push(
      ...checkRoadmap(roadmap, (target) => safeExists(join(dirname(roadmapFile), target))),
    );
  }

  for (const file of walk(docsDir)) {
    const ext = extname(file).toLowerCase();
    const name = rel(file);
    if (IMAGES.has(ext)) {
      if (
        ext !== ".png" ||
        !name.startsWith("public/screenshots/") ||
        name.split("/").length !== 3
      ) {
        report(file, 0, "images go in public/screenshots/, as PNGs only");
      } else if (statSync(file).size > MAX_PNG_BYTES) {
        report(
          file,
          0,
          `${Math.round(statSync(file).size / 1024)} KB, over the ${MAX_PNG_BYTES / 1024} KB limit`,
        );
      }
      continue;
    }
    if (!SCANNED.has(ext) || SKIPPED_FILES.has(name)) continue;
    const text = readFileSync(file, "utf8");
    for (const { url, line } of extractUrls(text)) {
      const why = checkUrl(url);
      if (why) report(file, line, why);
    }
    if (!name.startsWith("guide/") || ext !== ".md") continue;
    const self = name.slice("guide/".length, -3);
    for (const { target, image, line } of extractSiteLinks(text)) {
      const [path, hash] = target.split("#");
      if (image) {
        if (!/^\/screenshots\/[^/]+\.png$/.test(path))
          report(file, line, `image outside /screenshots/: ${target}`);
        else if (!safeExists(join(shotsDir, path.slice("/screenshots/".length)))) {
          report(file, line, `missing screenshot: ${target}`);
        }
        continue;
      }
      if (path === ROADMAP_PATH) {
        if (roadmap === null) report(file, line, `no such page: ${target} (no ROADMAP.md)`);
        else if (hash && !anchorsOf(roadmap).has(hash))
          report(file, line, `no heading #${hash} in ROADMAP.md`);
        continue;
      }
      let page;
      if (path === "") page = self;
      else if (path === "/") page = "index";
      else if (path.startsWith("/guide/")) page = path.slice("/guide/".length);
      else if (path.startsWith("/screenshots/")) page = null;
      else {
        report(file, line, `unknown site path: ${target}`);
        continue;
      }
      if (page === null) {
        if (!safeExists(join(shotsDir, path.slice("/screenshots/".length))))
          report(file, line, `missing file: ${target}`);
        continue;
      }
      if (!pages.has(page)) {
        report(file, line, `no such page: ${target}`);
        continue;
      }
      if (hash && !anchorsOf(pages.get(page)).has(hash))
        report(file, line, `no heading #${hash} in ${page}.md`);
    }
  }
  return problems;
}

function safeExists(path) {
  try {
    return statSync(path).isFile();
  } catch {
    return false;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const docsDir = process.argv[2] ?? fileURLToPath(new URL("../docs/", import.meta.url));
  const problems = checkDocs(docsDir);
  for (const p of problems) console.error(p);
  if (problems.length) {
    console.error(
      `\n${problems.length} problem${problems.length === 1 ? "" : "s"} in the user guide's links`,
    );
    process.exit(1);
  }
  console.log("docs links: OK");
}
