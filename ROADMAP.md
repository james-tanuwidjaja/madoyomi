# Roadmap

What's planned for Madoyomi, grouped by priority: **Next** is what comes first, **Later** comes after it, and **Exploring** holds the ideas that still need research before they can be planned. The order inside a group isn't fixed, and nothing here is a promise of a date.

Ideas and requests are welcome as [feature requests](https://github.com/james-tanuwidjaja/madoyomi/issues/new/choose) or in [Discussions → Ideas](https://github.com/james-tanuwidjaja/madoyomi/discussions/categories/ideas). When something ships, it moves to the [changelog](CHANGELOG.md), and the app's update dialog shows it.

## Next

- **Smarter manga and webtoon detection**: open each title in the right reading mode by itself, using the reading mode its source states and the shape of its pages, not only its genres.
- **Revamp the video player**: faster controls that answer every click at once, a choice of two looks (today's controls over the picture, or a classic layout with a fixed bar of clearly visible controls below it), and keyboard shortcuts you can change.
- **Revamp the manga reader**: a cleaner reader with icons instead of text buttons, controls that show when you move the mouse instead of needing a click, the same choice of today's look or a classic layout, and keyboard shortcuts you can change, such as next page and auto-scroll.
- **Revamp the app's look**: a fresh, modern design for the whole app, with rounder corners, softer borders, more space around things, and buttons, cards, menus and dialogs that all share one style.

## Later

- **Keep running in the background**: close the window to the system tray, so checks for new episodes and chapters and downloads go on.
- **Start with Windows**: open Madoyomi in the background when you sign in to Windows.

## Exploring

- **Linux**: feasible, since Tauri, the backend and mpv all run on Linux. It needs Linux builds of the bundled runtime and tools, packaging (AppImage, .deb/.rpm or Flatpak), builds and tests on Linux, and the Linux paths in the desktop shell.
- **iOS**: an open question. iOS can't run the backend or the extensions (no JIT, no separate processes, and the App Store rules forbid it), so it would need another design, for example the backend running on a home server.
