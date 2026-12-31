# Changelog

Each release's notes. The release workflow takes the section of the version it builds (`## X.Y.Z`) for the GitHub release and for `latest.json`, so the app's update dialog shows it: keep each section short and in plain words. A release fails without its section (`node tools/release-notes.mjs X.Y.Z` checks it). See [RELEASING.md](RELEASING.md).

While pull requests come in, each change a user would notice gets a line under **Unreleased**, written for users ("Downloads no longer get stuck after a restart", not "Fix race in DownloadQueue"). Code cleanups, tests and docs don't need one. At release time that heading becomes the new version and a fresh, empty **Unreleased** goes above it.

## Unreleased

## 1.1.1

This update is about safety. Updating is recommended for everyone. You still decide what to install, but Madoyomi now tells you more clearly what could happen, highlights the safe choice and marks the other one as not recommended.

Updating from 0.6.0 or earlier? The whole app has had a new design since 1.0.0. See how it looks before you update: https://james-tanuwidjaja.github.io/madoyomi/guide/new-design

- Before you add a repo, the page says what it means: all of its extensions can run on your PC with full access to it.
- Before an extension is installed, Madoyomi looks through its code for things a normal extension doesn't need, like starting other programs. If it finds some, it explains why that can be a risk and asks you. You can also have it always refuse them: Settings → Sources → Refuse extensions with unusual code. The check is only a help and can miss things.
- An installed extension stays with the repo it came from. When another of your repos has a newer version, it shows as an update, and Madoyomi shows you both repos and asks before it switches.
- Repos with an http address get a warning, because the connection isn't protected. The ones you have keep working, and a new button moves them to https if the repo has it.
- When a source gives a video, subtitles or audio that isn't on the web, Madoyomi asks before it opens it. Your downloads and your own videos play as before.
- Restoring a backup keeps the mpv, ffmpeg and yt-dlp, the downloads folder and the video folders you chose on this PC. If the backup has other ones, it shows them, and you can tick to use them.
- Before you go back to 0.6.0, Madoyomi says that it gets no security fixes.
- The hidden browser some sources need is checked after its download, before it is used.
- Repos, extensions and backups that are far larger than normal are refused with a clear message.
- Extensions, the scripts they run and the options they give the player have stricter limits.
- The player is now mpv 0.42.0, which includes security fixes.

## 1.1.0

Updating from 0.6.0 or earlier? The whole app has had a new design since 1.0.0. See how it looks before you update: https://james-tanuwidjaja.github.io/madoyomi/guide/new-design

- Titles open in the right reading mode more often: Madoyomi now also uses the way a source says a title is read, and the shape of its first pages, not only its genres. The first time you open a title can take up to 3 seconds longer. To go back to how it was, choose Basic under Settings → Reader → Webtoon detection, or turn it Off.
- Madoyomi can keep running in the background when you close its window, so downloads and checks for new episodes and chapters go on. It asks the first time you close the window; to change it later, use Settings → General → Keep running in the background. Its icon in the system tray, by the clock, opens the window again or quits.
- Opening Madoyomi while it already runs brings its window to the front, instead of starting it a second time.
- Madoyomi can start with Windows, in the system tray without its window: turn it on under Settings → General → Start with Windows.
- After an update, a notification in the corner lists the new features, in place of the What's new window. Click one to go straight to it. A dot marks the ones you haven't opened yet, and new settings have a New badge.
- The videos in your folders (Settings → Local videos) are now in your library by themselves, in their own Local videos tab. New ones are added when you open the Library, and titles whose files you deleted leave. A title you remove stays out. To keep a folder out, turn off Show in library under it.
- Taking a folder off Settings → Local videos now also takes its titles out of your library. Your progress is kept in case you add it again.
- Backups leave your local videos out, so they stay small. To keep their watch progress in backups too, turn on Settings → Backup → Include local videos.
- You can go back to 0.6.0, the last version with the old design, at any time and on every install: Settings → General → New design. It asks first and says what to know. 0.6.0 won't get new features or fixes. Next to it you can tell us what you don't like about the new design, in a discussion on GitHub.
- Restoring a backup with Replace no longer fails when you have opened a manga without adding it to your library.

## 1.0.1

Updating from 0.6.0 or earlier? The whole app has had a new design since 1.0.0. See how it looks before you update: https://james-tanuwidjaja.github.io/madoyomi/guide/new-design

- Some extensions no longer fail with "IncompatibleClassChangeError". Extensions you already have are repaired by themselves the next time they load, so you don't need to reinstall them.
- Sources that need a real browser can now work. Their error offers to download one that Madoyomi runs out of sight (268 MB, about 560 MB on disk). Turn it off again in Settings → Sources.
- Sources behind a Cloudflare check can now work. Their error has an "Open the site" button: pass the check in the window that opens (it may pass by itself), and the source loads again. Madoyomi remembers it, but the site can ask again later.

## 1.0.0

This version has a new design: the whole app looks different from 0.6.0, and some things have moved. See how it looks before you update: https://james-tanuwidjaja.github.io/madoyomi/guide/new-design

All new versions will build on this design. If you prefer the old one after updating, you can go back to 0.6.0 from the app, but 0.6.0 won't get new features or fixes.

- A new look for the whole app. The sidebar is a slim bar of icons, and the Anime / Manga switch, the search box and the page's main button are in a bar at the top.
- Some things moved. In the Library, the filters are behind a button beside the sort, and Select, Categories and Update (category) are in the … menu next to it. Settings shows one section at a time.
- A title's page has its episodes or chapters on the right. In library replaces the add button once a title is added; point at it to remove the title. An anime's page has a Start watching or Continue button, as a manga's does.
- Make your own colour themes (Settings → General → New theme), from two colours or part by part, and share them as a code.
- The player in the Madoyomi window answers every click and key at once, jumps are exact, and a list of the episodes opens another one without leaving it.
- The manga reader has a new look with icons, controls that show when you move the mouse, and a list of the chapters. The comma and full stop keys make auto-scroll or the page timer slower and faster.
- Two looks each for the player and the reader: the controls over the picture or page, or Classic, with a bar below it (Settings → Player and Settings → Reader).
- Change the player's and the reader's keyboard shortcuts in the new Settings → Shortcuts.
- Help, at the bottom left, opens the user guide at the page about what you're looking at.
- Click Madoyomi's version, below Settings in the sidebar, to see what changed in each version. After an update, this opens by itself once.

## 0.6.0

- Colour themes (Settings → General): Midnight, Plum, Lagoon, Camellia, Indigo and Graphite, besides the default. Each has a dark and a light version, so following Windows' dark or light mode keeps working. Midnight's dark version is pure black, for OLED screens.
- Two Long Strip modes in the reader: Long Strip (Webtoon), where pages run together, and Long Strip (Manga), with a space between pages. They replace Webtoon and its Page gap setting. If Webtoon with Page gap on was your default mode, it is now Long Strip (Manga). A manga you had set to Webtoon yourself, or one detected as a webtoon, opens without the gap until you pick another mode for it or for webtoons.
- In Long Strip (Manga), a two-page spread is as tall as the pages around it and wider than the strip, so its text stays readable.
- A reading mode each for manga and for webtoons (Settings → Reader), and a switch to turn off detecting webtoons automatically.
- Read hands-free: auto-scroll in the Long Strip modes, at a speed you can change while it runs, and a page timer that turns the page in Single and Double. Space or the button in the reader's top bar starts and pauses it, and it goes on into the next chapter unless you turn that off. The screen stays on meanwhile.
- The reader's keys changed: Space now starts and pauses auto-scroll or the page timer, and S does what Space did (the next page, or a screen down in a Long Strip; Shift+S goes back).
- Restoring a Mihon, Komikku or Aniyomi backup can bring its extensions too: "Find extensions" in the restore dialog looks for the sources your titles need, in the repos you added and in those of the backup's you tick. Nothing from the backup is contacted, added or installed unless you pick it.
- Restoring a backup no longer adds a repo whose signing key isn't the one in the backup any more; it tells you instead.
- Your own video files in your library: choose their folders under Settings → Local videos, then find them in Browse → Local videos (on the anime side). They play with resume, history and watched marks like anything else, with the subtitle files next to them. Madoyomi only reads your files and never changes or deletes them.
- Check for new episodes and chapters when Madoyomi opens (Settings → Updates, off by default). It works with the schedule on or off, and is skipped if a check finished in the last hour.
- The schedule now checks at fixed times by your PC's clock instead of counting from the last check: every 6 hours is midnight, 6 AM, noon and 6 PM, every 12 hours is midnight and noon, and every 24 hours is midnight. A time that passed while Madoyomi was closed is still caught up once, shortly after it opens.
- Manga extensions updated since December for the newest extension version open their titles and chapters again.

## 0.5.1

- Reinstalling an extension right after uninstalling it works without restarting Madoyomi.

## 0.5.0

- Migrate a title to another source, keeping its progress, categories and history: Migrate on the title's page, or Browse → Migrate to move several titles of one source at once. Copy keeps the old title in your library too.
- Manga extensions rebuilt for the newest extension version load again.

## 0.4.0

- Search your library by title, and show only the titles that are unread or unwatched, downloaded, or started. The filters are kept separately for anime and manga.
- Episodes show the preview picture and summary their source gives them.
- Restoring an Aniyomi backup brings in its anime too (with seasons, episodes, progress, categories and history), not only its manga.
- Download ahead (Settings → Downloads): opening a chapter or playing an episode of a title in your library downloads the next 2, 3, 5 or 10. Off by default.
- Delete chapters after reading and Delete episodes after watching (Settings → Downloads): a download is deleted once you've finished it in the reader or player. Bookmarked ones are kept. Both off by default.

## 0.3.0

- Manga extensions updated for the newest extension version work again, with their scanlators and genres.
- Search all your sources at once from the box at the top of Browse: results come in source by source, and anime and manga stay separate. "Pinned only" and "Hide sources with no results" narrow it down.
- The library can be sorted by Date fetched: titles with the newest chapter or episode from their source come first.
- The video picker now says whether the episode will play in the Madoyomi window or in mpv's own window (it always said mpv's own window).

## 0.2.0

- Episodes can now play inside the Madoyomi window, with Madoyomi's own controls: the seek bar with chapters, skip ahead, previous and next episode, volume, speed, subtitle and audio tracks, subtitle timing, and fullscreen.
- Choose where episodes play in Settings → Player. New installs play in the Madoyomi window; after this update you keep the separate mpv window until you change it.
- "Pop out" moves a playing episode to a separate mpv window, and "Watch in Madoyomi" (or Ctrl+Enter in mpv's window) brings it back, from the same spot.
- The volume no longer resets with each episode.
- If the Madoyomi window can't show the video on your PC, the episode plays in a separate mpv window and a message says why.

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
