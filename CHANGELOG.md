# Changelog

Each release's notes. The release workflow takes the section of the version it builds (`## X.Y.Z`) for the GitHub release and for `latest.json`, so the app's update dialog shows it: keep each section short and in plain words. A release fails without its section (`node tools/release-notes.mjs X.Y.Z` checks it). See [RELEASING.md](RELEASING.md).

While pull requests come in, each change a user would notice gets a line under **Unreleased**, written for users ("Downloads no longer get stuck after a restart", not "Fix race in DownloadQueue"). Code cleanups, tests and docs don't need one. At release time that heading becomes the new version and a fresh, empty **Unreleased** goes above it.

## Unreleased

- Episodes can now play inside the Madoyomi window, with Madoyomi's own controls: play and pause, the seek bar with chapters, ±10 s and "+85 s", previous and next episode, volume, speed, subtitle and audio tracks, the subtitle delay, and fullscreen. Choose it in Settings → Player ("Play episodes"); new installs play in the Madoyomi window, and an update keeps the separate mpv window you had.
- "Pop out" moves the episode playing in the Madoyomi window to a separate mpv window from where it is, and "Watch in Madoyomi" on the details page (or Ctrl+Enter in mpv's window) brings it back.
- The volume no longer resets with each episode: the last one you set is kept, in both windows.
- If the Madoyomi window can't show the video on a PC, the episode plays in a separate mpv window, with a message that says so.

## 0.1.4

- Leaving fullscreen in the player now works when its window was maximized (before, the window stayed covering the whole screen).
- A Back button: at the top left beside "Madoyomi" on every page, and on details, source, Repos and source settings pages. The mouse's back button and Alt+Left go back too.
- Pages now use the whole width of a maximized window: the library, lists and details pages stretch, while Settings and descriptions stay easy to read.

## 0.1.3

- Export logs now uses an updated zip library with security fixes.
- Unpacking a downloaded manga chapter's archive can no longer put files outside the chapter's folder.

## 0.1.2

- The MSI installer (for all users) now always installs into Program Files, also on a PC where the per-user installer was used before.
- If Madoyomi is still installed for your user with the per-user installer, the MSI says so and stops: uninstall that one first (your library and settings are kept).

## 0.1.1

- The video picker no longer shows "no_hoster_list" above the videos of a source that has no servers of its own: it lists the videos with their count.

## 0.1.0

The first release of Madoyomi, a Windows app for anime and manga that runs Aniyomi and Mihon extensions.

- Add your own extension repos, then browse, search and install anime and manga extensions.
- A library for each kind, with categories, update checks and history.
- Read manga in the built-in reader; play anime in mpv, with progress saved.
- Download chapters and episodes to read and watch offline.
- Backups, Export logs, and updates of the app from Settings.
