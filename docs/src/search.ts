import { pagePath, pages, roadmapPage } from "./pages";
import roadmap from "../../ROADMAP.md?raw";
import { slugify } from "./slug";

/** One searchable part of a page: its title, or a `##`/`###` section. */
export interface SearchEntry {
  page: string;
  heading: string | null;
  path: string;
  text: string;
}

export interface SearchHit extends SearchEntry {
  snippet: string;
}

const raw = import.meta.glob<string>("../guide/*.md", {
  query: "?raw",
  import: "default",
  eager: true,
});

/** Markdown to plain text: no images, link targets, emphasis or code marks. */
export function plain(md: string): string {
  return md
    .replace(/<[^>]+>/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[*_`>#|]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Splits a page into its title and sections. */
export function sectionsOf(title: string, path: string, md: string): SearchEntry[] {
  const out: SearchEntry[] = [];
  let heading: string | null = null;
  let buf: string[] = [];
  const flush = () => {
    out.push({
      page: title,
      heading,
      path: heading ? `${path}#${slugify(heading)}` : path,
      text: plain(buf.join("\n")),
    });
    buf = [];
  };
  for (const line of md.split(/\r?\n/)) {
    const m = /^(#{2,3})\s+(.*)$/.exec(line);
    if (m) {
      flush();
      heading = m[2]!.trim();
    } else if (!/^#\s/.test(line)) buf.push(line);
  }
  flush();
  return out;
}

export const index: SearchEntry[] = [
  ...pages.flatMap((p) =>
    sectionsOf(p.title, pagePath(p.slug), raw[`../guide/${p.slug}.md`] ?? ""),
  ),
  ...sectionsOf(roadmapPage.title, roadmapPage.path, roadmap),
];

/** Entries that hold every word of the query (headings first), with a snippet around the first match. */
export function search(query: string, entries: SearchEntry[] = index, limit = 8): SearchHit[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const scored: { hit: SearchHit; score: number }[] = [];
  for (const e of entries) {
    const head = `${e.page} ${e.heading ?? ""}`.toLowerCase();
    const body = e.text.toLowerCase();
    if (!words.every((w) => head.includes(w) || body.includes(w))) continue;
    const score = words.filter((w) => head.includes(w)).length * 10 - (e.heading ? 0 : 1);
    const at = Math.max(0, body.indexOf(words[0]!));
    const start = Math.max(0, at - 40);
    const snippet =
      (start > 0 ? "\u2026" : "") + e.text.slice(start, start + 120).trim() + "\u2026";
    scored.push({ hit: { ...e, snippet }, score });
  }
  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((s) => s.hit);
}
