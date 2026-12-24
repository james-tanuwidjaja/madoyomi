/*
 * CHANGELOG.md for the app: each version's notes, and the little Markdown the notes use, as data. ReleaseNotes.vue
 * draws it as text and elements, never as HTML, because the update dialog's notes come from the network.
 */

/** A version's notes: the text under its "## X.Y.Z" heading. */
export interface Release {
  version: string;
  notes: string;
}

/**
 * The versions of CHANGELOG.md, in its order (the newest first), with the headings tools/lib/changelog.mjs reads
 * ("## X.Y.Z", also in brackets or with a date after it). Everything else is left out: the notes for contributors at
 * the top and "## Unreleased".
 */
export function changelogReleases(changelog: string): Release[] {
  return changelog
    .replace(/\r\n/g, "\n")
    .split(/^## /m)
    .slice(1)
    .flatMap((section) => {
      const [heading = "", ...lines] = section.split("\n");
      const version = /^\[?(\d+\.\d+\.\d+)\]?(?:[ \t]+(?:-|\().*|[ \t]*)$/.exec(heading)?.[1];
      return version ? [{ version, notes: lines.join("\n").trim() }] : [];
    });
}

/** The releases with `version` first and the others after it, in their order. */
export function releasesFrom(releases: Release[], version: string | null): Release[] {
  return [
    ...releases.filter((r) => r.version === version),
    ...releases.filter((r) => r.version !== version),
  ];
}

/** Whether version `a` (X.Y.Z) is newer than `b`. */
export function isNewer(a: string, b: string): boolean {
  const [x, y] = [a, b].map((v) => v.split(".").map(Number)) as [number[], number[]];
  for (let i = 0; i < 3; i++) {
    const step = (x[i] || 0) - (y[i] || 0);
    if (step) return step > 0;
  }
  return false;
}

/** A piece of a line: text, bold, code, or a link to a web page. */
export interface Inline {
  kind: "text" | "bold" | "code" | "link";
  text: string;
  href?: string;
}

/** A paragraph or a small heading (one item), or a list. */
export interface Block {
  kind: "text" | "heading" | "list";
  items: Inline[][];
}

/** `**bold**`, `` `code` ``, `[text](address)` and a plain https address; a link that isn't https (RELEASING.md) is only its text. */
function inline(text: string): Inline[] {
  const parts: Inline[] = [];
  let end = 0;
  for (const m of text.matchAll(
    /\*\*([^*]+)\*\*|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\)|https:\/\/[^\s<>()]*[^\s<>().,;:!?]/g,
  )) {
    if (m.index > end) parts.push({ kind: "text", text: text.slice(end, m.index) });
    if (m[1]) parts.push({ kind: "bold", text: m[1] });
    else if (m[2]) parts.push({ kind: "code", text: m[2] });
    else if (!m[3]) parts.push({ kind: "link", text: m[0], href: m[0] });
    else if (/^https:\/\//.test(m[4]!)) parts.push({ kind: "link", text: m[3]!, href: m[4] });
    else parts.push({ kind: "text", text: m[3]! });
    end = m.index + m[0].length;
  }
  if (end < text.length) parts.push({ kind: "text", text: text.slice(end) });
  return parts;
}

/** A version's notes as blocks: "- " bullets, "### " headings, and paragraphs that keep their line breaks. */
export function noteBlocks(notes: string): Block[] {
  const blocks: { kind: Block["kind"]; items: string[] }[] = [];
  let last: (typeof blocks)[number] | null = null;
  for (const line of notes.replace(/\r\n/g, "\n").split("\n")) {
    const bullet = /^\s*[-*] +(.*)$/.exec(line)?.[1];
    const heading = /^#{1,6} +(.*)$/.exec(line)?.[1];
    if (bullet !== undefined) {
      if (last?.kind === "list") last.items.push(bullet);
      else blocks.push((last = { kind: "list", items: [bullet] }));
    } else if (heading !== undefined) {
      blocks.push({ kind: "heading", items: [heading] });
      last = null;
    } else if (!line.trim()) {
      // a blank line ends a paragraph, but not a list
      if (last?.kind === "text") last = null;
    } else if (last?.kind === "list" && /^\s/.test(line)) {
      last.items[last.items.length - 1] += ` ${line.trim()}`;
    } else if (last?.kind === "text") {
      last.items[0] += `\n${line.trim()}`;
    } else {
      blocks.push((last = { kind: "text", items: [line.trim()] }));
    }
  }
  return blocks.map((b) => ({ kind: b.kind, items: b.items.map(inline) }));
}

/** A version's page on GitHub, with its downloads. */
export function releaseUrl(version: string): string {
  return `https://github.com/james-tanuwidjaja/madoyomi/releases/tag/v${version}`;
}
