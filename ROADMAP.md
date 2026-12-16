# Roadmap

What's planned for Madoyomi, grouped by priority: **Next** is what comes first, **Later** comes after it, and **Exploring** holds the ideas that still need research before they can be planned. The order inside a group isn't fixed, and nothing here is a promise of a date.

Ideas and requests are welcome as [feature requests](https://github.com/james-tanuwidjaja/madoyomi/issues/new/choose) or in [Discussions → Ideas](https://github.com/james-tanuwidjaja/madoyomi/discussions/categories/ideas). When something ships, it moves to the [changelog](CHANGELOG.md), and the app's update dialog shows it.

## Next

Nothing yet: what was here shipped in 0.4.0 (see the [changelog](CHANGELOG.md)). The next features will come from **Later** and from your ideas.

## Later

- **Migrate a title**: when a source stops working, move a title to another source and keep its progress, categories and history.

## Exploring

- **Linux**: feasible, since Tauri, the backend and mpv all run on Linux. It needs Linux builds of the bundled runtime and tools, packaging (AppImage, .deb/.rpm or Flatpak), builds and tests on Linux, and the Linux paths in the desktop shell.
- **iOS**: an open question. iOS can't run the backend or the extensions (no JIT, no separate processes, and the App Store rules forbid it), so it would need another design, for example the backend running on a home server.
