import MarkdownIt from "markdown-it";
import anchor from "markdown-it-anchor";
import { slugify } from "./slug.ts";

/** Where the site sends a relative link of the repo's own markdown (ROADMAP.md): the file on GitHub. */
export const REPO_BLOB = "https://github.com/james-tanuwidjaja/madoyomi/blob/main/";

/**
 * Rewrites the relative links of a markdown file at the repo's root (`[changelog](CHANGELOG.md)`) to the file on
 * GitHub, so they still work on the site. Absolute URLs, site paths (`/...`) and anchors (`#...`) stay as they are.
 */
export function repoLinks(source: string): string {
  return source.replace(
    /\]\((?!https?:|\/|#)([^)\s]+)\)/g,
    (_, href: string) => `](${REPO_BLOB}${href})`,
  );
}

/** An image's size in pixels, for its `width` and `height`, or null when it isn't known. */
export type SizeOf = (src: string) => { width: number; height: number } | null;

/**
 * Renders a guide page (markdown) as a Vue SFC. Site-relative links (`/guide/...`) get the site's base; external links
 * open in a new tab; images get their size (`sizeOf`), so the page doesn't move while they load and a link to a
 * heading lands on it. The HTML sits under `v-pre`, so `{{ }}` in the text stays text.
 */
export function renderGuide(source: string, base: string, sizeOf: SizeOf = () => null): string {
  const root = base.replace(/\/$/, "");
  const md = new MarkdownIt({ html: true, typographer: false }).use(anchor, {
    slugify,
    level: [2, 3],
    permalink: anchor.permalink.headerLink(),
  });

  md.core.ruler.push("docs-urls", (state) => {
    for (const block of state.tokens) {
      for (const t of block.children ?? []) {
        if (t.type === "link_open") {
          const href = t.attrGet("href") ?? "";
          if (/^https?:/.test(href)) {
            t.attrSet("target", "_blank");
            t.attrSet("rel", "noopener");
          }
        } else if (t.type === "image") {
          t.attrSet("loading", "lazy");
          t.attrSet("class", "shot");
          const size = sizeOf(t.attrGet("src") ?? "");
          if (size) {
            t.attrSet("width", String(size.width));
            t.attrSet("height", String(size.height));
          }
        }
      }
    }
  });

  // Site-relative links (markdown and raw HTML alike) under the base. Images (`/screenshots/...`) are left to Vite,
  // which serves them from public/ with the base, and fails the build when one is missing.
  const html = md.render(source).replace(/\bhref="\/(?!\/)/g, `href="${root}/`);
  return `<template><article class="prose" v-pre>${html}</article></template>\n`;
}
