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
  checkRepoDoc,
  checkUrl,
  extractSiteLinks,
  extractUrls,
  MAX_PNG_BYTES,
  PLACEHOLDER_REPO,
  vueProblems,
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
  it("finds site links and images in markdown, raw HTML and Vue attributes", () => {
    const text = [
      '[a](/guide/install#x) ![b](/screenshots/c.png)\n<a href="/guide/downloads">d</a> [e](#here)',
      '<RouterLink to="/guide/faq#why">f</RouterLink> <Shot src="/screenshots/g.png" alt="" />',
      '<RouterLink :to="p.path">bound</RouterLink> <NextStep to="#local">h</NextStep>',
    ].join("\n");
    assert.deepEqual(extractSiteLinks(text), [
      { target: "/guide/install#x", image: false, line: 1 },
      { target: "/screenshots/c.png", image: true, line: 1 },
      { target: "#here", image: false, line: 2 },
      { target: "/guide/downloads", image: false, line: 2, attr: "href" },
      { target: "/guide/faq#why", image: false, line: 3, attr: "to" },
      { target: "/screenshots/g.png", image: true, line: 3, attr: "src" },
      { target: "#local", image: false, line: 4, attr: "to" },
    ]);
  });

  it("makes anchors of ## and ### headings like the site", () => {
    const anchors = anchorsOf(
      '# Title\n## 2. Get past "Windows protected your PC"\n### Keys\n#### Not this',
    );
    assert.deepEqual([...anchors], ["2-get-past-windows-protected-your-pc", "keys"]);
  });
});

describe("vueProblems", () => {
  it("refuses plain site hrefs anywhere, and in a page raw images, paths built in place and headings without ids", () => {
    const page = [
      "<template>",
      '  <a href="/guide/install">x</a> <a href="https://mpv.io/">ok</a> <a href="#here">ok</a>',
      '  <img src="/screenshots/a.png" />',
      '  <RouterLink :to="\'/guide/\' + slug">y</RouterLink> <RouterLink :to="p.path">ok</RouterLink>',
      '  <Heading>No id</Heading> <Heading id="a">A</Heading> <p id="a">again</p>',
      "</template>",
    ].join("\n");
    assert.deepEqual(
      vueProblems(page, true).map((p) => `${p.line}: ${p.message.split(" (")[0]}`),
      [
        "2: site link as a plain href",
        "3: a raw <img>",
        "4: bound to built in place",
        "5: a <Heading> without an id",
        "5: id used twice: a",
      ],
    );
    // a component (not a page) only gets the href rule
    assert.equal(vueProblems(page, false).length, 1);
  });
});

describe("checkRepoDoc", () => {
  it("passes anchors, allowed URLs and files that exist", () => {
    const text =
      "[a](#next) [b](CHANGELOG.md#unreleased) [c](https://github.com/james-tanuwidjaja/madoyomi)";
    assert.deepEqual(
      checkRepoDoc("ROADMAP.md", text, (f) => f === "CHANGELOG.md"),
      [],
    );
  });
});

describe("checkDocs", () => {
  const dir = mkdtempSync(join(tmpdir(), "docs-links-"));
  after(() => rmSync(dir, { recursive: true, force: true }));

  const guide = (slug, extra = {}) => ({
    path: `/guide/${slug}`,
    title: slug,
    description: "",
    file: `docs/pages/${slug}.vue`,
    ...extra,
  });
  /** A small site like docs/src/pages.ts: home, not-found, overview, install, faq, roadmap, changelog. */
  const SITE = {
    home: { path: "/", file: "docs/pages/index.vue" },
    notFound: { title: "Page not found", file: "docs/pages/not-found.vue" },
    overview: guide("overview", { path: "/guide" }),
    pages: [
      guide("install"),
      guide("faq"),
      { path: "/roadmap", title: "Roadmap", description: "", file: "ROADMAP.md" },
      { path: "/changelog", title: "Changelog", description: "", file: "CHANGELOG.md" },
    ],
    movedAnchors: {},
  };
  const vue = (body) => `<template>\n${body}\n</template>\n`;
  const BASE = {
    "pages/index.vue": vue('<RouterLink to="/guide/install">Get started</RouterLink>'),
    "pages/not-found.vue": vue('<RouterLink to="/">Home</RouterLink>'),
    "pages/overview.vue": vue("<p>Every page</p>"),
    "pages/install.vue": vue(
      '<Heading id="1-download" step="1">Download</Heading>\n<Shot src="/screenshots/a.png" alt="a" />\n<a href="#1-download">here</a>',
    ),
    "pages/faq.vue": vue('<Heading id="is-it-free">Is it free?</Heading>'),
    "public/screenshots/a.png": "png",
  };
  const REPO = {
    "ROADMAP.md": "# Roadmap\nIt moves to the [changelog](CHANGELOG.md).\n## Next\n",
    "CHANGELOG.md":
      "# Changelog\nNotes for contributors.\n\n## Unreleased\n\n## 0.5.1\n\n- A fix.\n",
  };

  /** A site in <dir>/docs (BASE plus `files`), and the repo files beside it in <dir>. */
  function check(files = {}, repo = {}, site = SITE) {
    rmSync(dir, { recursive: true, force: true });
    const write = (root, entries) => {
      for (const [path, content] of Object.entries(entries)) {
        if (content === null) continue;
        mkdirSync(join(root, path, ".."), { recursive: true });
        writeFileSync(join(root, path), content);
      }
    };
    write(join(dir, "docs"), { ...BASE, ...files });
    write(dir, { ...REPO, ...repo });
    return checkDocs(join(dir, "docs"), site);
  }

  it("passes a site whose links all resolve", () => {
    const problems = check({
      "pages/faq.vue": vue(
        [
          '<Heading id="is-it-free">Is it free?</Heading>',
          '<RouterLink to="/guide/install#1-download">install</RouterLink>',
          '<NextStep to="/roadmap#next">x</NextStep> <RouterLink to="/changelog#051">0.5.1</RouterLink>',
          '<RouterLink to="/guide">all</RouterLink> <a href="#is-it-free">top</a>',
        ].join("\n"),
      ),
      "src/components/Nav.vue": vue(
        '<RouterLink to="/guide/faq#is-it-free">FAQ</RouterLink> <a href="#content">skip</a>',
      ),
    });
    assert.deepEqual(problems, []);
  });

  it("reports missing pages, anchors and screenshots, with file and line", () => {
    const problems = check({
      "pages/faq.vue": vue(
        [
          '<RouterLink to="/guide/nope">x</RouterLink>',
          '<RouterLink to="/guide/install#nope">y</RouterLink>',
          '<Shot src="/screenshots/missing.png" alt="z" />',
          '<a href="#nope">w</a> <RouterLink to="/changelog#unreleased">v</RouterLink>',
        ].join("\n"),
      ),
      "src/App.vue": vue('<RouterLink to="/roadmap#later">r</RouterLink>'),
    });
    assert.deepEqual(problems, [
      "docs/pages/faq.vue:2: no such page: /guide/nope",
      "docs/pages/faq.vue:3: no anchor #nope on /guide/install",
      "docs/pages/faq.vue:4: missing screenshot: /screenshots/missing.png",
      "docs/pages/faq.vue:5: no anchor #nope on /guide/faq",
      // an empty Unreleased isn't on the Changelog page
      "docs/pages/faq.vue:5: no anchor #unreleased on /changelog",
      "docs/src/App.vue:2: no anchor #later on /roadmap",
    ]);
  });

  it("reports a page file that isn't listed, and a listed one that is missing", () => {
    assert.deepEqual(check({ "pages/extra.vue": vue("<p>x</p>"), "pages/faq.vue": null }), [
      "docs/src/pages.ts: /guide/faq: missing docs/pages/faq.vue",
      "docs/pages/extra.vue: not listed in docs/src/pages.ts",
    ]);
  });

  it("reports what a .vue page does that the check can't follow", () => {
    const problems = check({
      "pages/faq.vue": vue(
        '<Heading id="is-it-free">Free?</Heading>\n<a href="/guide/install">x</a>',
      ),
    });
    assert.deepEqual(problems, [
      'docs/pages/faq.vue:3: site link as a plain href (use <RouterLink to=...>, which adds the site\'s base): href="/guide/install"',
    ]);
  });

  it("checks moved anchors: their target exists, they're gone from the old page, and links use the new place", () => {
    const site = {
      ...SITE,
      movedAnchors: {
        "/guide/install": { faq: "/guide/faq", old: "/guide/faq#gone", "1-download": "/guide/faq" },
      },
    };
    const problems = check(
      { "pages/index.vue": vue('<RouterLink to="/guide/install#faq">FAQ</RouterLink>') },
      {},
      site,
    );
    assert.deepEqual(problems, [
      "docs/src/pages.ts: moved anchor /guide/install#old: no anchor #gone on /guide/faq",
      "docs/src/pages.ts: moved anchor /guide/install#1-download is still on /guide/install",
      "docs/pages/index.vue:2: /guide/install#faq moved to /guide/faq: link there",
      "docs/pages/install.vue:4: /guide/install#1-download moved to /guide/faq: link there",
    ]);
  });

  it("reports forbidden URLs in any source file, and skips node_modules", () => {
    const problems = check({
      "src/App.vue":
        '<a href="https://github.com/james-tanuwidjaja/madoyomi/releases/download/v1/x.exe">x</a>',
      "node_modules/pkg/readme.md": "https://anything.test/index.min.json",
    });
    assert.equal(problems.length, 1);
    assert.match(problems[0], /^docs\/src\/App\.vue:1: links to a release file/);
  });

  it("allows images only as small PNGs in public/screenshots/", () => {
    const problems = check({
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

  it("reports a missing CHANGELOG.md, as a page and as ROADMAP.md's link", () => {
    assert.deepEqual(check({}, { "CHANGELOG.md": null }), [
      "ROADMAP.md:2: missing file: CHANGELOG.md",
      "docs/src/pages.ts: /changelog: missing CHANGELOG.md",
    ]);
  });

  it("checks the links in ROADMAP.md and CHANGELOG.md, which the site renders", () => {
    const problems = check(
      {},
      {
        "ROADMAP.md": [
          "# Roadmap",
          "[a](MISSING.md) [b](/guide/install)",
          "[c](https://some-site.test/) [d](https://example.com/repo/index.min.json)",
        ].join("\n"),
        "CHANGELOG.md": "# Changelog\nSee [RELEASING.md](RELEASING.md).\n## 0.1.0\n",
      },
    );
    assert.deepEqual(problems, [
      "ROADMAP.md:2: missing file: MISSING.md",
      "ROADMAP.md:2: site path (it wouldn't work on GitHub): /guide/install",
      "ROADMAP.md:3: external link not on the allowlist (tools/check-docs-links.mjs): https://some-site.test/",
      `ROADMAP.md:3: looks like an extension repo or file (only ${PLACEHOLDER_REPO} is allowed): https://example.com/repo/index.min.json`,
      "CHANGELOG.md:2: missing file: RELEASING.md",
    ]);
  });

  it("allows <Unreleased> only while CHANGELOG.md's Unreleased has lines", () => {
    const page = {
      "pages/faq.vue": vue(
        '<Heading id="is-it-free">Is it free? <Unreleased /></Heading>\n<p>Yes.</p>\n<p>New <Unreleased /></p>',
      ),
    };
    assert.deepEqual(check(page), [
      "docs/pages/faq.vue:2: <Unreleased> with nothing under ## Unreleased in CHANGELOG.md",
      "docs/pages/faq.vue:4: <Unreleased> with nothing under ## Unreleased in CHANGELOG.md",
    ]);
    const changelog = "# Changelog\n\n## Unreleased\n\n- New.\n\n## 0.5.1\n\n- A fix.\n";
    assert.deepEqual(check(page, { "CHANGELOG.md": changelog }), []);
  });

  it("finds nothing wrong in the real user guide", () => {
    const real = fileURLToPath(new URL("../docs/", import.meta.url));
    assert.deepEqual(checkDocs(real), []);
  });
});
