// Tests for tools/check-docs-links.mjs (node --test tools/check-docs-links.test.mjs, or `pnpm test` in docs/).

import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { after, describe, it } from "node:test";
import {
  anchorsOf,
  checkDocs,
  checkRoadmap,
  checkUrl,
  extractSiteLinks,
  extractUrls,
  MAX_PNG_BYTES,
  PLACEHOLDER_REPO,
} from "./check-docs-links.mjs";

describe("checkUrl", () => {
  it("allows this repo, its site, mpv, Tauri and the credited upstream projects", () => {
    for (const url of [
      "https://github.com/james-tanuwidjaja/madoyomi",
      "https://github.com/james-tanuwidjaja/madoyomi/discussions",
      "https://github.com/james-tanuwidjaja/madoyomi/issues/new/choose",
      "https://github.com/james-tanuwidjaja/madoyomi/blob/main/SECURITY.md",
      "https://james-tanuwidjaja.github.io/madoyomi/guide/install",
      "https://mpv.io/manual/stable/#keyboard-control",
      "https://tauri.app/",
      "https://github.com/Suwayomi/Suwayomi-Server",
      "https://github.com/aniyomiorg/aniyomi",
      "https://github.com/mihonapp/mihon",
    ]) {
      assert.equal(checkUrl(url), null, url);
    }
  });

  it("allows the latest release, and nothing under it", () => {
    assert.equal(checkUrl("https://github.com/james-tanuwidjaja/madoyomi/releases/latest"), null);
    assert.match(
      checkUrl(
        "https://github.com/james-tanuwidjaja/madoyomi/releases/latest/download/latest.json",
      ),
      /release file/,
    );
  });

  it("refuses release files and versioned releases", () => {
    assert.match(
      checkUrl(
        "https://github.com/james-tanuwidjaja/madoyomi/releases/download/v0.2.0/Madoyomi_0.2.0_x64-setup.exe",
      ),
      /release file/,
    );
    assert.match(
      checkUrl("https://github.com/james-tanuwidjaja/madoyomi/releases/tag/v0.2.0"),
      /versioned/,
    );
  });

  it("allows the placeholder repo and refuses every other repo-like URL", () => {
    assert.equal(checkUrl(PLACEHOLDER_REPO), null);
    assert.match(checkUrl("https://example.com/other/index.min.json"), /extension repo/);
    assert.match(checkUrl("https://example.com/index.pb"), /extension repo/);
    assert.match(checkUrl("https://example.org/repo.json"), /extension repo/);
    assert.match(checkUrl("https://example.com/ext.apk"), /extension repo/);
    assert.match(
      checkUrl("https://raw.githubusercontent.com/someone/repo/main/README.md"),
      /extension repo/,
    );
    // repo-like files on an allowed host are refused too
    assert.match(
      checkUrl("https://github.com/james-tanuwidjaja/madoyomi/raw/main/index.min.json"),
      /extension repo/,
    );
  });

  it("refuses hosts that aren't on the allowlist, and look-alike prefixes", () => {
    assert.match(checkUrl("https://github.com/someone-else/project"), /allowlist/);
    assert.match(checkUrl("https://github.com/james-tanuwidjaja/madoyomi-fork"), /allowlist/);
    assert.match(checkUrl("https://mpv.io.evil.test/"), /allowlist/);
    assert.match(checkUrl("https://some-site.test/"), /allowlist/);
  });

  it("allows the reserved example domains and loopback", () => {
    assert.equal(checkUrl("https://example.com"), null);
    assert.equal(checkUrl("http://127.0.0.1:4567/health"), null);
    assert.equal(checkUrl("http://localhost:1430"), null);
  });
});

describe("extractUrls", () => {
  it("finds URLs in markdown, HTML and code, without trailing punctuation", () => {
    const text = [
      "See [the release](https://github.com/james-tanuwidjaja/madoyomi/releases/latest).",
      '<a href="https://mpv.io/">mpv</a>, and https://tauri.app.',
      "const url = `http://${host}:${port}`;",
    ].join("\n");
    assert.deepEqual(extractUrls(text), [
      {
        url: "https://github.com/james-tanuwidjaja/madoyomi/releases/latest",
        line: 1,
      },
      { url: "https://mpv.io/", line: 2 },
      { url: "https://tauri.app", line: 2 },
    ]);
  });
});

describe("extractSiteLinks and anchorsOf", () => {
  it("finds site links and images in markdown and raw HTML", () => {
    const text =
      '[a](/guide/install#x) ![b](/screenshots/c.png)\n<a href="/guide/downloads">d</a> [e](#here)';
    assert.deepEqual(extractSiteLinks(text), [
      { target: "/guide/install#x", image: false, line: 1 },
      { target: "/screenshots/c.png", image: true, line: 1 },
      { target: "#here", image: false, line: 2 },
      { target: "/guide/downloads", image: false, line: 2 },
    ]);
  });

  it("makes anchors of ## and ### headings like the site", () => {
    const anchors = anchorsOf(
      '# Title\n## 2. Get past "Windows protected your PC"\n### Keys\n#### Not this',
    );
    assert.deepEqual([...anchors], ["2-get-past-windows-protected-your-pc", "keys"]);
  });
});

describe("checkRoadmap", () => {
  it("passes anchors, allowed URLs and files that exist", () => {
    const text =
      "[a](#next) [b](CHANGELOG.md#unreleased) [c](https://github.com/james-tanuwidjaja/madoyomi)";
    assert.deepEqual(
      checkRoadmap(text, (f) => f === "CHANGELOG.md"),
      [],
    );
  });
});

describe("checkDocs", () => {
  const dir = mkdtempSync(join(tmpdir(), "docs-links-"));
  after(() => rmSync(dir, { recursive: true, force: true }));

  /** A site in <dir>/docs, and the repo files beside it (`repo`: ROADMAP.md, CHANGELOG.md...) in <dir>. */
  function site(files, repo = {}) {
    rmSync(dir, { recursive: true, force: true });
    const write = (root, entries) => {
      for (const [path, content] of Object.entries(entries)) {
        mkdirSync(join(root, path, ".."), { recursive: true });
        writeFileSync(join(root, path), content);
      }
    };
    write(join(dir, "docs"), files);
    write(dir, repo);
    return checkDocs(join(dir, "docs"));
  }

  it("passes a site whose links all resolve", () => {
    const problems = site({
      "guide/index.md": "# Home\n[Install](/guide/install#first-steps) ![shot](/screenshots/a.png)",
      "guide/install.md": "# Install\n## First steps\n[Home](/) [here](#first-steps)",
      "public/screenshots/a.png": "png",
    });
    assert.deepEqual(problems, []);
  });

  it("reports missing pages, anchors and screenshots, with file and line", () => {
    const problems = site({
      "guide/index.md":
        "# Home\n[x](/guide/nope)\n[y](/guide/install#nope)\n![z](/screenshots/missing.png)",
      "guide/install.md": "# Install",
    });
    assert.deepEqual(problems, [
      "docs/guide/index.md:2: no such page: /guide/nope",
      "docs/guide/index.md:3: no heading #nope in install.md",
      "docs/guide/index.md:4: missing screenshot: /screenshots/missing.png",
    ]);
  });

  it("reports forbidden URLs in any source file, and skips node_modules", () => {
    const problems = site({
      "guide/index.md": "# Home",
      "src/App.vue":
        '<a href="https://github.com/james-tanuwidjaja/madoyomi/releases/download/v1/x.exe">x</a>',
      "node_modules/pkg/readme.md": "https://anything.test/index.min.json",
    });
    assert.equal(problems.length, 1);
    assert.match(problems[0], /^docs\/src\/App\.vue:1: links to a release file/);
  });

  it("allows images only as small PNGs in public/screenshots/", () => {
    const problems = site({
      "guide/index.md": "# Home",
      "public/screenshots/ok.png": "png",
      "public/screenshots/big.png": Buffer.alloc(MAX_PNG_BYTES + 1),
      "public/screenshots/photo.jpg": "jpg",
      "public/other.png": "png",
    });
    assert.deepEqual(problems.sort(), [
      "docs/public/other.png: images go in public/screenshots/, as PNGs only",
      `docs/public/screenshots/big.png: ${Math.round((MAX_PNG_BYTES + 1) / 1024)} KB, over the ${MAX_PNG_BYTES / 1024} KB limit`,
      "docs/public/screenshots/photo.jpg: images go in public/screenshots/, as PNGs only",
    ]);
  });

  it("resolves /roadmap and its headings from the ROADMAP.md beside docs/", () => {
    const problems = site(
      { "guide/index.md": "# Home\n[Roadmap](/roadmap) [next](/roadmap#next)" },
      {
        "ROADMAP.md":
          "# Roadmap\nIt moves to the [changelog](CHANGELOG.md).\n## Next\n- [ideas](https://github.com/james-tanuwidjaja/madoyomi/discussions)",
        "CHANGELOG.md": "# Changelog",
      },
    );
    assert.deepEqual(problems, []);
  });

  it("reports /roadmap without a ROADMAP.md, and a heading it doesn't have", () => {
    assert.deepEqual(site({ "guide/index.md": "# Home\n[Roadmap](/roadmap)" }), [
      "docs/guide/index.md:2: no such page: /roadmap (no ROADMAP.md)",
    ]);
    assert.deepEqual(
      site({ "guide/index.md": "# Home\n[x](/roadmap#nope)" }, { "ROADMAP.md": "# Roadmap" }),
      ["docs/guide/index.md:2: no heading #nope in ROADMAP.md"],
    );
  });

  it("checks the links in ROADMAP.md, which the site renders", () => {
    const problems = site(
      { "guide/index.md": "# Home" },
      {
        "ROADMAP.md": [
          "# Roadmap",
          "[a](MISSING.md) [b](/guide/install)",
          "[c](https://some-site.test/) [d](https://example.com/repo/index.min.json)",
        ].join("\n"),
      },
    );
    assert.deepEqual(problems, [
      "ROADMAP.md:2: missing file: MISSING.md",
      "ROADMAP.md:2: site path (it wouldn't work on GitHub): /guide/install",
      "ROADMAP.md:3: external link not on the allowlist (tools/check-docs-links.mjs): https://some-site.test/",
      `ROADMAP.md:3: looks like an extension repo or file (only ${PLACEHOLDER_REPO} is allowed): https://example.com/repo/index.min.json`,
    ]);
  });

  it("finds nothing wrong in the real user guide", () => {
    const real = fileURLToPath(new URL("../docs/", import.meta.url));
    assert.deepEqual(checkDocs(real), []);
  });
});
