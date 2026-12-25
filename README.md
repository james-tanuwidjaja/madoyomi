> [!TIP]
> **Wanted: a logo.** Madoyomi doesn't have a logo yet; the app still uses Tauri's default icon. If you'd like to design one, say hello in [Discussions → Ideas](https://github.com/james-tanuwidjaja/madoyomi/discussions/categories/ideas). It's needed as the app and installer icon (it has to read well at 16 px), on the release page and at the top of this README.

<div align="center">

# Madoyomi

A Windows desktop app for anime and manga that runs existing Aniyomi and Mihon extensions unchanged.

[![Latest release](https://img.shields.io/github/v/release/james-tanuwidjaja/madoyomi?label=release)](https://github.com/james-tanuwidjaja/madoyomi/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/james-tanuwidjaja/madoyomi/total)](https://github.com/james-tanuwidjaja/madoyomi/releases)
[![License: MPL-2.0](https://img.shields.io/github/license/james-tanuwidjaja/madoyomi)](LICENSE)
[![Discussions](https://img.shields.io/github/discussions/james-tanuwidjaja/madoyomi)](https://github.com/james-tanuwidjaja/madoyomi/discussions)

</div>

The name comes from 窓 *mado* ("window") + 読み *yomi* ("reading").

## Download

Get the latest version from the [Releases page](https://github.com/james-tanuwidjaja/madoyomi/releases/latest). It runs on Windows 11 (64-bit) and brings its own Java runtime, mpv, ffmpeg and yt-dlp, so there is nothing else to install.

- **`Madoyomi_X.Y.Z_x64-setup.exe`** (recommended): installs for your user only, without admin rights, and updates itself.
- **`Madoyomi_X.Y.Z_x64_en-US.msi`**: installs for all users of the PC into Program Files (needs admin). The app tells you when a new version is out.

Use one installer per PC: the MSI refuses to install while the per-user copy is installed.

The installers aren't code-signed yet, so Windows SmartScreen may say "Windows protected your PC". Choose **More info → Run anyway**.

A step-by-step [user guide](https://james-tanuwidjaja.github.io/madoyomi/) with screenshots covers installing, adding a repo, reading, watching, downloads, backups, updating, uninstalling and where your data lives (also in [Installing](https://github.com/james-tanuwidjaja/madoyomi/wiki/Installing) in the wiki).

## Features

- **Repos and extensions:** add the Aniyomi (anime) and Mihon (manga) repos you choose, then install, update and trust their extensions. Madoyomi ships with none.
- **Library with categories:** a library per kind, with category tabs, search, filters (unread or unwatched, downloaded, started), sorts (including the newest releases first) and unread/unwatched badges.
- **Search all sources:** one search across all your anime sources, or all your manga sources, with results coming in source by source.
- **Migrate:** move a title, or every title of a source, to another source, keeping its progress, categories and history.
- **Updates and history:** check your library for new episodes and chapters, now, on a schedule or when the app opens; see what you watched or read last and resume it.
- **The reader:** single page, double page or a long strip (for webtoons, or for manga with a space between pages), with zoom, saved progress, auto-scroll and a page timer for hands-free reading, the next chapter following on, a mode per manga, and default modes for manga and webtoons, told apart by what the source says and the shape of the pages; its controls come in two looks, over the page or in a bar below it, with keyboard shortcuts you can change.
- **Playback in mpv:** inside the Madoyomi window with its own controls (seek bar with chapters, skip, tracks, speed, subtitle delay, episodes, fullscreen) in two looks, over the picture or in a bar below it, and keyboard shortcuts you can change, or in a separate mpv window with mpv's own (Settings → Player, "Play episodes"); a video picker with your last choice per source, subtitles and audio tracks, resume, the volume kept, and the next episode starting by itself.
- **Downloads:** chapters as CBZ files and episodes as video files with their subtitles, to read and watch offline; optionally the next few downloaded ahead while you read or watch, and deleted once finished.
- **Your own videos:** choose the folders of the video files on your PC and they are in your library by themselves, in their own tab, with resume, history, watched marks and subtitles. The files are only read, never changed.
- **Runs in the background:** close the window and Madoyomi can stay in the system tray, so checks and downloads go on. It can also start with Windows.
- **Backups:** your library, progress, history, repos, extensions and settings in one file, now or on a schedule. Restores the library of a Mihon, Komikku or Aniyomi backup too (an Aniyomi backup's anime included), and finds the extensions it needs in your repos or the backup's.
- **Themes:** dark, light or following Windows, with a choice of colour themes and a pure black one for OLED screens. Or make your own, with a live preview, and share it as a code.
- **App updater:** opt-in update checks, with the release notes and signed updates.

## Roadmap

What's coming next is in the [roadmap](ROADMAP.md), also on the [user guide site](https://james-tanuwidjaja.github.io/madoyomi/roadmap); what changed is in the [changelog](CHANGELOG.md). Ideas and help are welcome in [Discussions → Ideas](https://github.com/james-tanuwidjaja/madoyomi/discussions/categories/ideas).

## Help and community

- **[User guide](https://james-tanuwidjaja.github.io/madoyomi/):** step by step with screenshots, from installing to backups, with troubleshooting and an FAQ. The app's Help opens it at the page about what you're looking at.
- **[Wiki](https://github.com/james-tanuwidjaja/madoyomi/wiki):** installing, getting started, FAQ and troubleshooting.
- **[Discussions](https://github.com/james-tanuwidjaja/madoyomi/discussions):** questions (Q&A), ideas, polls and show and tell.
- **[Issues](https://github.com/james-tanuwidjaja/madoyomi/issues/new/choose):** bug reports and feature requests. Security problems go through [SECURITY.md](SECURITY.md) instead.

## Contributing

Pull requests are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) has how to build and test, the pull request flow, and the ground rules.

## Contributors

<a href="https://github.com/james-tanuwidjaja/madoyomi/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=james-tanuwidjaja/madoyomi" alt="Madoyomi's contributors" title="Madoyomi's contributors"/>
</a>

## Acknowledgements

- [Suwayomi-Server](https://github.com/Suwayomi/Suwayomi-Server) (MPL-2.0): the backend base and the manga extension host.
- [Aniyomi](https://github.com/aniyomiorg/aniyomi) and [Mihon](https://github.com/mihonapp/mihon) (Apache-2.0): the extension APIs Madoyomi implements.
- [mpv](https://mpv.io/) for playback and [Tauri](https://tauri.app/) for the desktop shell.

## Disclaimer

Madoyomi does not host, ship or provide any content or extensions. Users add extension repositories themselves and are responsible for the sources they use. Madoyomi is not affiliated with Aniyomi, Mihon, Suwayomi, or any extension or content provider.

## License

[MPL-2.0](LICENSE). Files derived from upstream projects keep their original license headers. `server/` is a fork of Suwayomi-Server (MPL-2.0); see [server/UPSTREAM.md](server/UPSTREAM.md). The extension APIs from Mihon and Aniyomi are Apache-2.0. Attribution is in [NOTICE](NOTICE), and all third-party code and notable libraries are listed in [THIRD_PARTY.md](THIRD_PARTY.md).
