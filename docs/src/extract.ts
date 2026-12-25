import { slugify } from "./slug.ts";

/**
 * Reads the site's pages as text, at build time: the search index and the "On this page" outline (vite.config.ts),
 * and the anchors the link check accepts (tools/check-docs-links.mjs). A guide page is a Vue SFC whose sections start
 * at `<Heading id="...">` (`:level="3"` for a sub-section); the Roadmap and Changelog are markdown (`##`, `###`).
 */

/** One searchable part of a page: the text above its first heading, or a section. */
export interface Section {
  page: string;
  /** The section's heading, or null for the text above the first one. */
  heading: string | null;
  /** 2 or 3 for a section, 1 for the text above the first heading. */
  level: number;
  /** The page's path, with the section's #anchor. */
  path: string;
  text: string;
}

const NAMED: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  rarr: "\u2192",
  larr: "\u2190",
  uarr: "\u2191",
  darr: "\u2193",
  hellip: "\u2026",
  times: "\u00d7",
  middot: "\u00b7",
  ndash: "\u2013",
  mdash: "\u2014",
  copy: "\u00a9",
};

/** HTML entities (named ones the pages use, and numeric ones) to their characters. */
export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, name: string) => {
    if (name[0] === "#") {
      const code =
        name[1] === "x" || name[1] === "X" ? parseInt(name.slice(2), 16) : +name.slice(1);
      return Number.isFinite(code) ? String.fromCodePoint(code) : all;
    }
    return NAMED[name.toLowerCase()] ?? all;
  });
}

/** An SFC's template: between its first `<template>` and its last `</template>`. */
export function templateOf(sfc: string): string {
  const start = sfc.indexOf("<template>");
  const end = sfc.lastIndexOf("</template>");
  return start < 0 || end < start ? "" : sfc.slice(start + "<template>".length, end);
}

/** Every `id="..."` in a page's template: the anchors a link to it can use. */
export function idsOf(template: string): Set<string> {
  return new Set([...template.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]!));
}

/** Tags that separate words; any other tag (`<Ui>`, `<code>`, `<a>`...) is part of the sentence around it. */
const BLOCK =
  /^\/?(p|li|ul|ol|div|section|table|thead|tbody|tr|td|th|br|h[1-6]|figure|aside|Steps|Step|Shot|Callout|Heading|NextStep|template)\b/;

/** Template HTML to plain text: no tags, comments or interpolations, entities decoded. An <Unreleased> tag leaves no gap. */
export function plainText(html: string): string {
  return decodeEntities(
    html
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/\{\{[\s\S]*?\}\}/g, " ")
      .replace(/\s*<Unreleased\b[^>]*>/g, "")
      .replace(/<([^>]+)>/g, (_, tag: string) => (BLOCK.test(tag) ? " " : "")),
  )
    .replace(/\s+/g, " ")
    .trim();
}

/** Markdown to plain text: no images, link targets, emphasis or code marks. */
export function plainMarkdown(md: string): string {
  return md
    .replace(/<[^>]+>/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[*_`>#|]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const HEADING = /<Heading\b([^>]*)>([\s\S]*?)<\/Heading\s*>/g;
const attr = (attrs: string, name: string) =>
  new RegExp(`(?:^|\\s):?${name}="([^"]*)"`).exec(attrs)?.[1];

/** A guide page (Vue SFC) as its sections, split at each `<Heading>`. */
export function vueSections(title: string, path: string, sfc: string): Section[] {
  const template = templateOf(sfc);
  const out: Section[] = [];
  let last = 0;
  let current: Omit<Section, "text"> = { page: title, heading: null, level: 1, path };
  for (const m of template.matchAll(HEADING)) {
    out.push({ ...current, text: plainText(template.slice(last, m.index)) });
    const id = attr(m[1]!, "id");
    current = {
      page: title,
      heading: plainText(m[2]!),
      level: Number(attr(m[1]!, "level") ?? 2),
      path: id ? `${path}#${id}` : path,
    };
    last = m.index + m[0].length;
  }
  out.push({ ...current, text: plainText(template.slice(last)) });
  return out;
}

/** A markdown page (ROADMAP.md, CHANGELOG.md) as its sections, split at each `##` and `###`. */
export function mdSections(title: string, path: string, md: string): Section[] {
  const out: Section[] = [];
  let current: Omit<Section, "text"> = { page: title, heading: null, level: 1, path };
  let buf: string[] = [];
  const flush = () => {
    out.push({ ...current, text: plainMarkdown(buf.join("\n")) });
    buf = [];
  };
  for (const line of md.split(/\r?\n/)) {
    const m = /^(#{2,3})\s+(.*)$/.exec(line);
    if (m) {
      flush();
      const heading = m[2]!.trim();
      current = { page: title, heading, level: m[1]!.length, path: `${path}#${slugify(heading)}` };
    } else if (!/^#\s/.test(line)) buf.push(line);
  }
  flush();
  return out;
}
