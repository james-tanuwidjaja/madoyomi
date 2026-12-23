import {
  LOCAL_SOURCE_ID,
  LOCAL_VIDEOS_SOURCE_ID,
  type Source,
  type SourceBase,
} from "../api/types";
import { formatLang } from "./format";

/**
 * Whether a source can be browsed:
 * - `builtIn`: part of the backend: upstream's Local source (manga, id 0) and Local videos (anime). Neither has an
 *   extension with a signature, so they read as untrusted;
 * - `ok`: its extension is trusted and loaded;
 * - `untrusted`: its extension's certificate isn't trusted, so the backend doesn't load it (the trust prompt, in
 *   Extensions, fixes that);
 * - `notLoaded`: trusted, but the backend couldn't load it (its install error is shown in Extensions).
 */
export type SourceAccess = "builtIn" | "ok" | "untrusted" | "notLoaded";

export function sourceAccess(s: Pick<SourceBase, "id" | "extension">): SourceAccess {
  if (s.id === LOCAL_SOURCE_ID || s.id === LOCAL_VIDEOS_SOURCE_ID) return "builtIn";
  if (!s.extension.isTrusted) return "untrusted";
  if (!s.extension.isLoaded) return "notLoaded";
  return "ok";
}

/** What Browse says under a built-in source's name. */
export function builtInText(s: Pick<SourceBase, "id">): string {
  return s.id === LOCAL_VIDEOS_SOURCE_ID ? "Your own video files" : "Files in your data folder";
}

export const canBrowse = (access: SourceAccess) => access === "builtIn" || access === "ok";

/** The badge of a source that can't be browsed, and why (Browse, global search). */
export const ACCESS_BADGE: Partial<Record<SourceAccess, { text: string; title: string }>> = {
  untrusted: {
    text: "Untrusted",
    title: "Its extension's certificate isn't trusted, so the backend doesn't load it.",
  },
  notLoaded: {
    text: "Not loaded",
    title: "Its extension is installed but the backend couldn't load it.",
  },
};

/** A group of Browse's source list. */
export interface SourceSection {
  key: string;
  title: string;
  sources: Source[];
}

const byName = (a: Source, b: Source) => a.name.localeCompare(b.name);

/**
 * Browse's order of a kind's sources, in sections: the pinned ones first (in the order they were pinned), then by
 * language ("All languages" first, "Other" last, the rest by code), each by name, and the built-in source
 * last. Global search lists its rows in the same order.
 */
export function sourceSections(
  all: readonly Source[],
  pinnedIds: readonly string[],
): SourceSection[] {
  const isPinned = (s: Source) => pinnedIds.includes(s.id);
  const builtIn = (s: Source) => sourceAccess(s) === "builtIn";

  const out: SourceSection[] = [];
  const pins = all
    .filter(isPinned)
    .sort((a, b) => pinnedIds.indexOf(a.id) - pinnedIds.indexOf(b.id));
  if (pins.length) out.push({ key: "pinned", title: "Pinned", sources: pins });

  const byLang = new Map<string, Source[]>();
  for (const s of all) {
    if (isPinned(s) || builtIn(s)) continue;
    byLang.set(s.lang, [...(byLang.get(s.lang) ?? []), s]);
  }
  const rank = (lang: string) => (lang === "all" ? 0 : lang === "other" ? 2 : 1);
  [...byLang.entries()]
    .sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b))
    .forEach(([lang, list]) =>
      out.push({ key: `lang:${lang}`, title: formatLang(lang), sources: list.sort(byName) }),
    );

  const local = all.filter((s) => builtIn(s) && !isPinned(s));
  if (local.length) out.push({ key: "builtIn", title: "Built in", sources: local });
  return out;
}

/** {@link sourceSections} as one list. */
export function orderedSources(all: readonly Source[], pinnedIds: readonly string[]): Source[] {
  return sourceSections(all, pinnedIds).flatMap((g) => g.sources);
}
