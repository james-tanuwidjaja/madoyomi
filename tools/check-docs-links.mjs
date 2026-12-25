#!/usr/bin/env node
// Checks the user guide site (docs/) for links it must not have, and for broken ones:
//
// - External URLs only to an allowlist: this repo on GitHub and its Pages site, mpv.io, tauri.app, the upstream
//   projects README.md credits, the reserved example domains and loopback (the screenshot tooling).
// - Never a release file (`/releases/download/`, `/releases/latest/download/`) or a versioned release: downloads go to `/releases/latest`.
// - Never a repo-like URL (an extension index, an APK, raw.githubusercontent.com) other than the placeholder
//   https://example.com/index.min.json.
// - The pages are listed in docs/src/pages.ts: each one's file exists, and every page in docs/pages/ is listed.
// - Site links in the pages and components (`<RouterLink to="/guide/<page>#anchor">`, `<Shot src="/screenshots/...">`,
//   raw `href`/`src`) go to pages, anchors (`id="..."` in a .vue page, `##`/`###` in a markdown one) and screenshots
//   that exist. In .vue files a site link is a RouterLink (a plain href to `/...` misses the site's base), an image
//   is a <Shot>, and a page writes its paths and ids as plain attributes (not bound from a string built in place), so
//   this check can follow them. Every <Heading> has an id, and no page has the same id twice.
// - Moved sections (movedAnchors in pages.ts) point to anchors that exist, and are gone from the old page.
// - The Roadmap and Changelog pages render ../ROADMAP.md and ../CHANGELOG.md, so their URLs go through the same checks,
//   and their relative links (to files in the repo, which the site sends to GitHub) must name files that exist.
// - <Unreleased /> tags only while CHANGELOG.md's Unreleased has lines: a release empties it, and takes the tags out.
// - Images only as PNGs in public/screenshots/, each under MAX_PNG_BYTES.
//
//   node tools/check-docs-links.mjs [docs-dir]     exit code 1 and one line per problem when something is wrong

import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, extname, join, relative, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { slugify } from "../docs/src/slug.ts";
import { idsOf, templateOf } from "../docs/src/extract.ts";
import { forSite, hasUnreleased } from "../docs/src/repo-docs.ts";
import * as sitePages from "../docs/src/pages.ts";

export const PLACEHOLDER_REPO = "https://example.com/index.min.json";
export const MAX_PNG_BYTES = 300 * 1024;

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

/**
 * Site-relative targets in a page: markdown links and images, and `href`, `src` and `to` attributes (a RouterLink,
 * a <Shot>, raw HTML). `image` is true for `src` and markdown images.
 */
export function extractSiteLinks(text) {
  const out = [];
  text.split(/\r?\n/).forEach((line, i) => {
    for (const m of line.matchAll(/(!?)\[[^\]]*\]\((\/[^)\s]*|#[^)\s]*)\)/g)) {
      out.push({ target: m[2], image: m[1] === "!", line: i + 1 });
    }
    for (const m of line.matchAll(/(?<![:\w-])(href|src|to)="(\/(?!\/)[^"]*|#[^"]*)"/g)) {
      out.push({ target: m[2], image: m[1] === "src", line: i + 1, attr: m[1] });
    }
  });
  return out;
}

/**
 * What a .vue file does that the link check couldn't follow, or that breaks on the site, as { line, message }:
 * a plain `href="/..."` (no base: use RouterLink), and in a page (`isPage`) a raw <img> (use <Shot>), a bound
 * `:to`, `:href`, `:src` or `:id` built from a string in place, a <Heading> without an id, or an id used twice.
 */
export function vueProblems(text, isPage) {
  const out = [];
  const lineAt = (index) => text.slice(0, index).split("\n").length;
  for (const m of text.matchAll(/(?<![:\w-])href="\/(?!\/)[^"]*"/g)) {
    out.push({
      line: lineAt(m.index),
      message: `site link as a plain href (use <RouterLink to=...>, which adds the site's base): ${m[0]}`,
    });
  }
  if (!isPage) return out;
  for (const m of text.matchAll(/<img\b/g)) {
    out.push({
      line: lineAt(m.index),
      message: "a raw <img> (use <Shot src=...>, which adds the base and the size)",
    });
  }
  for (const m of text.matchAll(/(?:v-bind)?:(to|href|src|id)="([^"]*)"/g)) {
    if (/['`]/.test(m[2])) {
      out.push({
        line: lineAt(m.index),
        message: `bound ${m[1]} built in place (write it as a plain attribute, so the link check can follow it): ${m[0]}`,
      });
    }
  }
  for (const m of text.matchAll(/<Heading\b[^>]*>/g)) {
    if (!/\sid="[^"]+"/.test(m[0]))
      out.push({ line: lineAt(m.index), message: "a <Heading> without an id" });
  }
  const seen = new Set();
  for (const m of templateOf(text).matchAll(/\sid="([^"]+)"/g)) {
    if (seen.has(m[1]))
      out.push({ line: lineAt(text.indexOf(m[0])), message: `id used twice: ${m[1]}` });
    seen.add(m[1]);
  }
  return out;
}

/** The anchors of a markdown page (ROADMAP.md, CHANGELOG.md): its `##` and `###` headings, as the site renders them. */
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
 * Every problem in a repo markdown file the site shows (`name`: ROADMAP.md, CHANGELOG.md; `text`: its content), as
 * "NAME:line: message": URLs as checkUrl, relative links to files that exist next to it (`exists(target)`), and no site
 * paths, which wouldn't work on GitHub.
 */
export function checkRepoDoc(name, text, exists) {
  const problems = [];
  text.split(/\r?\n/).forEach((line, i) => {
    for (const m of line.matchAll(/\]\(([^)\s]+)\)/g)) {
      const target = m[1];
      if (/^https?:/.test(target) || target.startsWith("#")) continue;
      if (target.startsWith("/")) {
        problems.push(`${name}:${i + 1}: site path (it wouldn't work on GitHub): ${target}`);
      } else if (!exists(target.split("#")[0])) {
        problems.push(`${name}:${i + 1}: missing file: ${target}`);
      }
    }
  });
  for (const { url, line } of extractUrls(text)) {
    const why = checkUrl(url);
    if (why) problems.push(`${name}:${line}: ${why}`);
  }
  return problems;
}

/**
 * Every problem in the site under `docsDir`, as "file:line: message". `site` is what docs/src/pages.ts exports (pages,
 * overview, home, notFound, movedAnchors); `repoDir` holds the repo files the site renders (ROADMAP.md...).
 */
export function checkDocs(docsDir, site = sitePages, repoDir = join(docsDir, "..")) {
  const problems = [];
  const rel = (p) => relative(docsDir, p).split(sep).join("/");
  const report = (file, line, msg) =>
    problems.push(`docs/${rel(file)}${line ? `:${line}` : ""}: ${msg}`);
  const shotsDir = join(docsDir, "public", "screenshots");
  const pagesDir = join(docsDir, "pages");
  const pagesFile = join(docsDir, "src", "pages.ts");

  // The site's pages: path -> anchors, and docs/pages/<name>.vue -> path
  const anchors = new Map();
  const pathOfFile = new Map();
  let unreleased = true;
  const listed = [
    { path: site.home.path, file: site.home.file },
    { path: null, file: site.notFound.file },
    site.overview,
    ...site.pages,
  ];
  for (const page of listed) {
    if (page.file.startsWith("docs/")) {
      const file = join(docsDir, page.file.slice("docs/".length));
      if (!safeExists(file)) {
        report(pagesFile, 0, `${page.path ?? "not found"}: missing ${page.file}`);
        continue;
      }
      pathOfFile.set(rel(file), page.path);
      if (page.path !== null) anchors.set(page.path, idsOf(templateOf(readFileSync(file, "utf8"))));
    } else {
      const file = join(repoDir, page.file);
      if (!safeExists(file)) {
        report(pagesFile, 0, `${page.path}: missing ${page.file}`);
        continue;
      }
      const text = readFileSync(file, "utf8");
      problems.push(
        ...checkRepoDoc(page.file, text, (target) => safeExists(join(repoDir, target))),
      );
      anchors.set(page.path, anchorsOf(forSite(page.file, text)));
      if (page.file === "CHANGELOG.md") unreleased = hasUnreleased(text);
    }
  }
  if (safeExists(pagesDir) || statSafe(pagesDir)) {
    for (const f of readdirSync(pagesDir)) {
      if (!pathOfFile.has(`pages/${f}`))
        report(join(pagesDir, f), 0, "not listed in docs/src/pages.ts");
    }
  }

  /** Why a site path (with its #anchor) doesn't resolve, or null. */
  const resolve = (target) => {
    const [path, hash] = target.split("#");
    if (path.startsWith("/screenshots/")) {
      return safeExists(join(shotsDir, path.slice("/screenshots/".length)))
        ? null
        : `missing file: ${target}`;
    }
    const known = anchors.get(path);
    if (!known) return `no such page: ${target}`;
    const moved = hash && site.movedAnchors[path]?.[hash];
    if (moved) return `${target} moved to ${moved}: link there`;
    if (hash && !known.has(hash)) return `no anchor #${hash} on ${path}`;
    return null;
  };

  for (const [from, moves] of Object.entries(site.movedAnchors)) {
    for (const [hash, to] of Object.entries(moves)) {
      if (!anchors.has(from))
        report(pagesFile, 0, `moved anchor from a page that doesn't exist: ${from}`);
      else if (anchors.get(from).has(hash))
        report(pagesFile, 0, `moved anchor ${from}#${hash} is still on ${from}`);
      const why = resolve(to);
      if (why) report(pagesFile, 0, `moved anchor ${from}#${hash}: ${why}`);
    }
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
    const isPage = name.startsWith("pages/");
    if (ext !== ".vue" || !(isPage || name.startsWith("src/"))) continue;
    for (const { line, message } of vueProblems(text, isPage)) report(file, line, message);
    if (isPage && !unreleased) {
      text.split(/\r?\n/).forEach((line, i) => {
        if (/<Unreleased\b/.test(line))
          report(file, i + 1, "<Unreleased> with nothing under ## Unreleased in CHANGELOG.md");
      });
    }
    const self = isPage ? pathOfFile.get(name) : undefined;
    for (const { target, image, line } of extractSiteLinks(text)) {
      if (image && !/^\/screenshots\/[^/]+\.png$/.test(target)) {
        report(file, line, `image outside /screenshots/: ${target}`);
        continue;
      }
      let full = target;
      if (target.startsWith("#")) {
        // An anchor on the same page; the layout's own (#content) aren't a page's
        if (!self) continue;
        full = `${self}${target}`;
      }
      const why = resolve(full);
      if (why) report(file, line, image ? `missing screenshot: ${target}` : why);
    }
  }
  return problems;
}

function statSafe(path) {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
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
