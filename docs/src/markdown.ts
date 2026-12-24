import MarkdownIt from "markdown-it";
import anchor from "markdown-it-anchor";
import { slugify } from "./slug.ts";

/** An image's size in pixels, for its `width` and `height`, or null when it isn't known. */
export type SizeOf = (src: string) => { width: number; height: number } | null;

/**
 * Renders a repo markdown file the site shows (ROADMAP.md, CHANGELOG.md; see repo-docs.ts) as a Vue SFC. Site-relative
 * links (`/guide/...`) get the site's base; a plain https address becomes a link; external links open in a new tab; images get their size (`sizeOf`). The
 * HTML sits under `v-pre`, so `{{ }}` in the text stays text. Its title (`# ...`) is left out: the page's
 * banner shows it. The guide's own pages are Vue SFCs (docs/pages/).
 */
export function renderMarkdown(source: string, base: string, sizeOf: SizeOf = () => null): string {
  const root = base.replace(/\/$/, "");
  const md = new MarkdownIt({ html: true, linkify: true, typographer: false }).use(anchor, {
    slugify,
    level: [2, 3],
    permalink: anchor.permalink.headerLink(),
  });
  // Only addresses with their protocol, not names that look like one (RELEASING.md)
  md.linkify.set({ fuzzyLink: false, fuzzyEmail: false });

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
          t.attrSet("class", "shot-img");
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
  const html = md
    .render(source.replace(/^# .*$/m, ""))
    .replace(/\bhref="\/(?!\/)/g, `href="${root}/`);
  return `<template><div class="md" v-pre>${html}</div></template>\n`;
}
