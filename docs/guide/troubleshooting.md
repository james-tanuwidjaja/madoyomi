# Troubleshooting and FAQ

## Madoyomi doesn't start, or keeps restarting

Madoyomi runs a backend in the background. If it can't start, Madoyomi says why, with **Retry** and **Open logs folder**. If it stops three times or more within 10 minutes, a dialog offers the logs too.

1. Click **Retry**.
2. If it keeps failing, save the logs (**Settings → Backend → Export logs**, or the files in the log folder) and [open a bug report](https://github.com/james-tanuwidjaja/madoyomi/issues/new/choose).

![The backend could not start](/screenshots/backend-failed.png)

## An extension or a source fails

- Look at **Extensions → Updates**: a newer version may fix it.
- Open the source's site in your browser. Sites change, go down or add checks, and an extension can only work while its site does.
- The error message usually names the source and the HTTP status.
- An extension marked **Untrusted** isn't run until you trust it; **Not loaded** means the backend couldn't load it, and its log says why.

## A video doesn't play

If mpv can't open a video, Madoyomi fetches the videos again once. If it still fails, the video picker opens again with the error and the next video selected: try another server or quality. **Settings → Player** shows which mpv is used, with a **Check** button.

## Downloads wait and don't start

If your download folder is on a drive that is unplugged, downloads wait for it instead of going elsewhere. Plug the drive in again, or choose another folder in **Settings → Downloads**.

## Reporting a bug

1. **Settings → Backend → Export logs** saves a zip of the logs. It holds your versions, repos, installed extensions and settings, but not your Windows user name, the app's token or passwords. Titles you opened can appear in log lines; your library list is only included if you tick the box.
2. [Open a bug report](https://github.com/james-tanuwidjaja/madoyomi/issues/new/choose), fill in the form and attach the zip.

Please don't include links to extension repos or copyrighted content. For questions, use [Discussions](https://github.com/james-tanuwidjaja/madoyomi/discussions).

Found a security problem? Don't open an issue: report it privately as [SECURITY.md](https://github.com/james-tanuwidjaja/madoyomi/blob/main/SECURITY.md) explains.

## FAQ

### Is Madoyomi free?

Yes. It's open source, under the MPL-2.0 license.

### Does Madoyomi come with any content or extensions?

No. You add the extension repos you choose. Madoyomi doesn't provide, host or endorse extensions or content, and the project can't help you find them.

### Which extensions work?

Existing Aniyomi (anime) and Mihon (manga) extensions, unchanged. Most popular ones work. Sources behind a Cloudflare check, or ones that need a real in-app browser, may not work yet.

### Do I need Java, mpv or ffmpeg?

No. Madoyomi brings its own Java runtime, mpv, ffmpeg and yt-dlp.

### Is there a version for Linux, macOS, Android or iOS?

Windows only for now. Linux and iOS are on the [roadmap](/roadmap) as ideas still being explored: iOS can't run the backend or the extensions. On Android, use Mihon or Aniyomi. Ideas are welcome in [Discussions](https://github.com/james-tanuwidjaja/madoyomi/discussions).

### Will updating or uninstalling delete my library?

Updating never does. Uninstalling keeps your data unless you tick **Delete my library, settings and downloads too** (setup.exe installs only). See [App updates, uninstalling and your data](/guide/app-updates-and-data).

### Can I bring my library from Mihon or Aniyomi?

The manga part of a Mihon or Aniyomi `.tachibk` backup, yes: **Settings → Backup → Restore from a file…**. Anime from an Aniyomi backup isn't imported yet. See [Backups and restore](/guide/backups#from-mihon-or-aniyomi).

### Why does Windows warn when I install it?

The installers aren't code-signed yet. See [Install Madoyomi](/guide/install#2-get-past-windows-protected-your-pc).

### Where are my files?

In `%APPDATA%\Madoyomi`, unless you moved the downloads. **Settings → Backend** shows the folders.

### How can I help?

Report bugs, suggest ideas in Discussions, or send a pull request: [CONTRIBUTING.md](https://github.com/james-tanuwidjaja/madoyomi/blob/main/CONTRIBUTING.md) explains how to build and test. Madoyomi also needs a logo.
