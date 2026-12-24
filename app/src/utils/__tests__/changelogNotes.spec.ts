import { describe, expect, it } from "vitest";
import changelog from "../../../../CHANGELOG.md?raw";
import version from "../../../../VERSION?raw";
import { changelogSection } from "../../../../tools/lib/changelog.mjs";
import { changelogReleases, isNewer, noteBlocks, releasesFrom } from "../changelog";

/*
 * CHANGELOG.md as the app shows it (utils/changelog.ts): its versions, and their notes as blocks. The release's own
 * reading of the file (tools/lib/changelog.mjs) is tested in changelog.spec.ts.
 */
const sample = [
  "# Changelog",
  "",
  "For contributors: see [RELEASING.md](RELEASING.md).",
  "",
  "## Unreleased",
  "",
  "- Not out yet.",
  "",
  "## 1.0.0",
  "",
  "- New.",
  "",
  "## [0.9.1] - 2026-11-21",
  "",
  "A fix.",
  "",
  "## 0.9.0 (2026-11-01)",
  "",
].join("\r\n");

describe("changelogReleases", () => {
  it("reads every version, without Unreleased and the notes for contributors", () => {
    expect(changelogReleases(sample)).toEqual([
      { version: "1.0.0", notes: "- New." },
      { version: "0.9.1", notes: "A fix." },
      { version: "0.9.0", notes: "" },
    ]);
  });

  it("reads the repo's own CHANGELOG.md as the release tools do", () => {
    const releases = changelogReleases(changelog);
    expect(releases[releases.length - 1]?.version).toBe("0.1.0");
    for (const r of releases) {
      expect(r.notes, r.version).not.toBe("");
      expect(r.notes).toBe(changelogSection(changelog, r.version));
    }
  });

  it("has a section for the version in VERSION", () => {
    expect(changelogReleases(changelog).map((r) => r.version)).toContain(version.trim());
  });
});

describe("releasesFrom", () => {
  it("puts the version in use first and keeps the others' order", () => {
    const releases = changelogReleases(sample);
    const order = (v: string | null) => releasesFrom(releases, v).map((r) => r.version);
    expect(order("0.9.1")).toEqual(["0.9.1", "1.0.0", "0.9.0"]);
    expect(order("2.0.0")).toEqual(["1.0.0", "0.9.1", "0.9.0"]);
    expect(order(null)).toEqual(["1.0.0", "0.9.1", "0.9.0"]);
  });
});

describe("isNewer", () => {
  it("compares by number, not by text", () => {
    expect(isNewer("0.10.0", "0.9.0")).toBe(true);
    expect(isNewer("1.0.0", "0.9.9")).toBe(true);
    expect(isNewer("1.0.0", "1.0.0")).toBe(false);
    expect(isNewer("0.6.0", "1.0.0")).toBe(false);
  });
});

describe("noteBlocks", () => {
  const text = (t: string) => [{ kind: "text", text: t }];

  it("reads paragraphs with their line breaks, headings and lists", () => {
    expect(
      noteBlocks("First.\nSecond.\n\n### Fixes\n\n- One\n  goes on.\n\n- Two.\nAfter."),
    ).toEqual([
      { kind: "text", items: [text("First.\nSecond.")] },
      { kind: "heading", items: [text("Fixes")] },
      { kind: "list", items: [text("One goes on."), text("Two.")] },
      { kind: "text", items: [text("After.")] },
    ]);
  });

  it("reads bold, code and https links; any other link is its text", () => {
    expect(
      noteBlocks("**A** `b` [c](https://example.com/) [d](RELEASING.md) [e](javascript:x)")[0]!
        .items[0],
    ).toEqual([
      { kind: "bold", text: "A" },
      { kind: "text", text: " " },
      { kind: "code", text: "b" },
      { kind: "text", text: " " },
      { kind: "link", text: "c", href: "https://example.com/" },
      { kind: "text", text: " " },
      { kind: "text", text: "d" },
      { kind: "text", text: " " },
      { kind: "text", text: "e" },
    ]);
  });

  it("makes a link of a plain https address, without the full stop after it", () => {
    expect(noteBlocks("See https://example.com/a-b.")[0]!.items[0]).toEqual([
      { kind: "text", text: "See " },
      { kind: "link", text: "https://example.com/a-b", href: "https://example.com/a-b" },
      { kind: "text", text: "." },
    ]);
  });

  it("gives nothing for empty notes", () => {
    expect(noteBlocks("")).toEqual([]);
  });
});
