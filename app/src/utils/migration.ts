import type { EntrySummary, LibraryEntry, Source } from "../api/types";

/*
 * The Migrate tab's helpers: library entries by source, and how bulk migration picks a match from a source's search
 * results (Mihon's "smart search" in spirit: the closest title, close enough or nothing).
 */

/** A title compared loosely: lower case, accents and punctuation gone, spaces collapsed. */
export function normalizeTitle(title: string): string {
  return title
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function bigrams(s: string): Map<string, number> {
  const out = new Map<string, number>();
  const t = s.replace(/ /g, "");
  for (let i = 0; i < t.length - 1; i++) {
    const g = t.slice(i, i + 2);
    out.set(g, (out.get(g) ?? 0) + 1);
  }
  return out;
}

/**
 * How alike two titles are, from 0 to 1: 1 when they are the same once normalized, else the Dice coefficient of
 * their letter pairs (spaces ignored).
 */
export function titleSimilarity(a: string, b: string): number {
  const na = normalizeTitle(a);
  const nb = normalizeTitle(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  const ga = bigrams(na);
  const gb = bigrams(nb);
  let total = 0;
  for (const n of ga.values()) total += n;
  for (const n of gb.values()) total += n;
  if (total === 0) return 0;
  let shared = 0;
  for (const [g, n] of ga) shared += Math.min(n, gb.get(g) ?? 0);
  return (2 * shared) / total;
}

/** A result at least this alike counts as the same title. */
export const MATCH_THRESHOLD = 0.8;

/** The result most like `title`, if one is alike enough ({@link MATCH_THRESHOLD}); the first one on a tie. */
export function bestMatch<T extends EntrySummary>(title: string, items: readonly T[]): T | null {
  let best: T | null = null;
  let bestScore = 0;
  for (const item of items) {
    const score = titleSimilarity(title, item.title);
    if (score > bestScore) {
      best = item;
      bestScore = score;
    }
  }
  return bestScore >= MATCH_THRESHOLD ? best : null;
}

/** One row of the Migrate tab: a source with library entries, installed or not. */
export interface MigrationSourceRow {
  sourceId: string;
  /** Null when the source isn't installed (any more). */
  source: Source | null;
  entries: LibraryEntry[];
}

/** The library's entries grouped by source: installed sources by name, then those not installed, by id. */
export function entriesBySource(
  entries: readonly LibraryEntry[],
  sources: readonly Source[],
): MigrationSourceRow[] {
  const byId = new Map(sources.map((s) => [s.id, s]));
  const groups = new Map<string, LibraryEntry[]>();
  for (const e of entries) {
    const list = groups.get(e.sourceId);
    if (list) list.push(e);
    else groups.set(e.sourceId, [e]);
  }
  return [...groups.entries()]
    .map(([sourceId, list]) => ({
      sourceId,
      source: byId.get(sourceId) ?? null,
      entries: [...list].sort((a, b) => a.title.localeCompare(b.title)),
    }))
    .sort((a, b) => {
      if (!!a.source !== !!b.source) return a.source ? -1 : 1;
      if (a.source && b.source) return a.source.name.localeCompare(b.source.name);
      return a.sourceId.localeCompare(b.sourceId);
    });
}

/** A source's name for the Migrate pages, also for one that isn't installed. */
export function sourceLabel(sourceId: string, source: Source | null | undefined): string {
  return source?.name ?? `Source not installed (${sourceId})`;
}

/** What bulk migration found for a title: the entry, its source, and whether its title is close ({@link bestMatch}). */
export interface FoundMatch<S> {
  entry: EntrySummary;
  source: S;
  close: boolean;
}

/**
 * Searches `title` on `sources` in order and returns the first close match ({@link bestMatch}). Without one, the
 * first result of the first source that had any, marked not close, or null when no source found anything. A source
 * whose search fails is passed over. `stop` is asked before each search (the page went away).
 */
export async function findMatch<S>(
  title: string,
  sources: readonly S[],
  search: (source: S) => Promise<readonly EntrySummary[]>,
  stop: () => boolean = () => false,
): Promise<FoundMatch<S> | null> {
  let fallback: FoundMatch<S> | null = null;
  for (const source of sources) {
    if (stop()) break;
    let items: readonly EntrySummary[];
    try {
      items = await search(source);
    } catch {
      continue;
    }
    const best = bestMatch(title, items);
    if (best) return { entry: best, source, close: true };
    if (!fallback && items[0]) fallback = { entry: items[0], source, close: false };
  }
  return fallback;
}
