/**
 * The repo's own markdown files the site shows as pages (ROADMAP.md, CHANGELOG.md): what changes on the way. Used by
 * the build (vite.config.ts) and the link check (tools/check-docs-links.mjs), so both see the same page.
 */

/** Where the site sends a relative link of the repo's own markdown (`CHANGELOG.md`): the file on GitHub. */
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

/** The Changelog page's text above the first version, in place of CHANGELOG.md's notes for contributors. */
export const CHANGELOG_INTRO =
  "What changed in each version of Madoyomi. The app's update dialog shows the same notes. " +
  "Get the newest version from the [latest release](https://github.com/james-tanuwidjaja/madoyomi/releases/latest).";

/** Shown under **Unreleased** when it has lines: they're merged, but not in a version you can download yet. */
export const UNRELEASED_NOTE = "_Not released yet: these changes come with the next version._";

/** Whether CHANGELOG.md's **Unreleased** has lines: what is merged but not in a version yet. */
export function hasUnreleased(source: string): boolean {
  return changelogForSite(source).includes(UNRELEASED_NOTE);
}

/**
 * CHANGELOG.md as the Changelog page shows it: its title, the site's intro instead of the notes for contributors, then
 * every version. **Unreleased** is left out while it's empty, and marked as not released when it isn't.
 */
export function changelogForSite(source: string): string {
  const lines = source.split(/\r?\n/);
  const first = lines.findIndex((l) => /^##\s/.test(l));
  const title = lines.find((l) => /^#\s/.test(l)) ?? "# Changelog";
  const body = first < 0 ? [] : lines.slice(first);
  const out: string[] = [];
  for (let i = 0; i < body.length; i++) {
    if (/^##\s+Unreleased\s*$/i.test(body[i]!)) {
      let end = i + 1;
      while (end < body.length && !/^##\s/.test(body[end]!)) end++;
      const section = body.slice(i + 1, end);
      if (section.some((l) => l.trim())) out.push(body[i]!, "", UNRELEASED_NOTE, ...section);
      i = end - 1;
    } else out.push(body[i]!);
  }
  return [title, "", CHANGELOG_INTRO, "", ...out].join("\n");
}

/** A repo file's markdown as its page shows it. */
export function forSite(file: string, source: string): string {
  return repoLinks(file === "CHANGELOG.md" ? changelogForSite(source) : source);
}
