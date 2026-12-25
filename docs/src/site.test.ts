// Tests for the site's build-time helpers: the page reader behind the search and the outline (extract.ts) and the
// Changelog page's text (repo-docs.ts). Run with the link check's tests: `pnpm test` in docs/.

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { decodeEntities, idsOf, mdSections, plainText, vueSections } from "./extract.ts";
import { changelogForSite, CHANGELOG_INTRO, forSite, UNRELEASED_NOTE } from "./repo-docs.ts";

describe("vueSections", () => {
  const sfc = [
    '<script setup lang="ts">const x = \'<Heading id="no">\';</script>',
    "<template>",
    "  <p>Intro with <Ui>Add</Ui>, <code>%APPDATA%</code> &amp; &rarr; {{ version }}.</p>",
    '  <Heading id="1-download" step="1">Download</Heading>',
    "  <Steps><Step>Click <Ui>More info</Ui> <Unreleased />.</Step><Step>Then (<code>x.exe</code>).</Step></Steps>",
    '  <Heading id="keys" :level="3"',
    "    >Keys &amp; more <Unreleased /></Heading",
    "  >",
    "  <table><tr><td>a</td><td>b</td></tr></table>",
    "</template>",
  ].join("\n");

  it("splits a page at each <Heading>, with its id, level and text, without <Unreleased> tags", () => {
    assert.deepEqual(vueSections("Install", "/guide/install", sfc), [
      {
        page: "Install",
        heading: null,
        level: 1,
        path: "/guide/install",
        text: "Intro with Add, %APPDATA% & \u2192 .",
      },
      {
        page: "Install",
        heading: "Download",
        level: 2,
        path: "/guide/install#1-download",
        text: "Click More info. Then (x.exe).",
      },
      {
        page: "Install",
        heading: "Keys & more",
        level: 3,
        path: "/guide/install#keys",
        text: "a b",
      },
    ]);
  });

  it("reads ids only from the template", () => {
    assert.deepEqual([...idsOf(sfc.slice(sfc.indexOf("<template>")))], ["1-download", "keys"]);
  });
});

describe("plainText and decodeEntities", () => {
  it("keeps inline tags inside words and separates block tags", () => {
    assert.equal(plainText("<p>a<Ui>b</Ui>c</p><p>d</p><!-- e -->"), "abc d");
    assert.equal(decodeEntities("&hellip;&#9734;&#x2192;&unknown;"), "\u2026\u2606\u2192&unknown;");
  });
});

describe("mdSections", () => {
  it("splits markdown at ## and ###, with the site's anchors", () => {
    const md =
      "# Roadmap\nIntro [link](https://example.com).\n## Next\n- **One**\n### Linux and iOS\nText";
    assert.deepEqual(
      mdSections("Roadmap", "/roadmap", md).map((s) => [s.heading, s.level, s.path, s.text]),
      [
        [null, 1, "/roadmap", "Intro link."],
        ["Next", 2, "/roadmap#next", "- One"],
        ["Linux and iOS", 3, "/roadmap#linux-and-ios", "Text"],
      ],
    );
  });
});

describe("changelogForSite", () => {
  const changelog = [
    "# Changelog",
    "",
    "Notes for contributors, see [RELEASING.md](RELEASING.md).",
    "",
    "## Unreleased",
    "",
    "## 0.5.1",
    "",
    "- A fix.",
  ].join("\n");

  it("puts the site's intro in place of the notes for contributors, and leaves out an empty Unreleased", () => {
    assert.equal(
      changelogForSite(changelog),
      ["# Changelog", "", CHANGELOG_INTRO, "", "## 0.5.1", "", "- A fix."].join("\n"),
    );
  });

  it("marks Unreleased lines as not released yet", () => {
    const text = changelogForSite(changelog.replace("## Unreleased\n", "## Unreleased\n\n- New."));
    assert.match(
      text,
      new RegExp(`## Unreleased\\n\\n${UNRELEASED_NOTE}\\n\\n- New\\.\\n## 0\\.5\\.1`),
    );
  });

  it("sends relative links to GitHub, for the Roadmap too", () => {
    assert.match(
      forSite("ROADMAP.md", "See the [changelog](CHANGELOG.md)."),
      /\(https:\/\/github\.com\/james-tanuwidjaja\/madoyomi\/blob\/main\/CHANGELOG\.md\)/,
    );
  });
});
