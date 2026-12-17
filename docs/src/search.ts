import sections from "virtual:docs-index";
import type { Section } from "./extract";

/**
 * The guide's search, in the browser: the index is built with the site (vite.config.ts, from docs/pages/*.vue,
 * ROADMAP.md and CHANGELOG.md), so there's no search service.
 */
export type SearchEntry = Section;

export interface SearchHit extends SearchEntry {
  snippet: string;
}

export const index: readonly SearchEntry[] = sections;

/** The sections of one page, for its "On this page" outline. */
export function outlineOf(path: string): SearchEntry[] {
  return index.filter((e) => e.heading !== null && e.path.startsWith(`${path}#`));
}

/** Pages that sort after the guide's own when both match (the changelog repeats many words). */
const LATER = new Set(["/changelog"]);

/** Entries that hold every word of the query (headings first), with a snippet around the first match. */
export function search(
  query: string,
  entries: readonly SearchEntry[] = index,
  limit = 8,
): SearchHit[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const scored: { hit: SearchHit; score: number }[] = [];
  for (const e of entries) {
    const head = `${e.page} ${e.heading ?? ""}`.toLowerCase();
    const body = e.text.toLowerCase();
    if (!words.every((w) => head.includes(w) || body.includes(w))) continue;
    const later = LATER.has(e.path.split("#")[0]!) ? 5 : 0;
    const score = words.filter((w) => head.includes(w)).length * 10 - (e.heading ? 0 : 1) - later;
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
