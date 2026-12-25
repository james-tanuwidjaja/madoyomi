## What changed

<!-- What this pull request does, and why. -->

## How it was tested

<!-- The checks you ran (pnpm lint/typecheck/format:check/test/build, cargo fmt/clippy/test, gradlew build) and anything you tried by hand. -->

## Linked issue

<!-- e.g. Fixes #123, or Part of #123. Larger changes should have an issue or a discussion first. -->

## Checklist

- [ ] No links to extension repos or content, and no extension repo URLs added (code, tests, docs).
- [ ] No binaries added (APKs, jars, `.pb` files, installers, logs, zips, heap dumps). User guide screenshots are the one exception: small PNGs in `docs/public/screenshots/` with no real title, cover, repo or site in them.
- [ ] Edits to upstream code are marked `// Madoyomi:` and listed in `server/UPSTREAM.md`.
- [ ] Docs updated where behaviour or commands changed (README.md, CONTRIBUTING.md, app/README.md).
- [ ] User guide (`docs/`) updated where users would see the change, with its screenshots recaptured, and `pnpm check-links` passes in `docs/`.
- [ ] A line under `## Unreleased` in `CHANGELOG.md` if users would notice this change (not needed for cleanups, tests or docs).
- [ ] A new feature is in `app/src/utils/newFeatures.ts`, with a `<NewBadge>` where it is (not needed for fixes and small changes).
