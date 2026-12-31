# Player contract: how the backend drives mpv

Madoyomi plays episodes in **mpv**, **in the Madoyomi window** (mpv draws into a window of the app, under its page,
and the app draws the controls) or **in mpv's own window**, as Settings → Player's "Play episodes" says. The
**backend owns the process** either way. The UI asks the backend to play (`playEpisode`) and the backend does the
rest. This file is the contract between the backend (`server/core/src/main/kotlin/madoyomi/core/player/`) and mpv:
the window, the command line and include file, then the IPC pipe, what is observed and when progress is saved, the
app's controls, moving a session to the other window, what happens when mpv can't open the video (with "never
played"), and which tracks it plays.

## Finding mpv and its config

| What | Where from (first match) |
| --- | --- |
| `mpv.exe` | the player settings' path (Settings → Player, `<data dir>/player-settings.json`) → `MADOYOMI_MPV` → `mpv.exe` on `PATH` |
| config dir (`--config-dir`) | `MADOYOMI_PLAYER_DIR` if it is a directory → `<data dir>/player` (created empty) |

The Tauri shell sets `MADOYOMI_MPV` to the repo's `tools/bin/mpv/mpv.exe` in dev and to the bundled
`resources/mpv/mpv.exe` in release, when the file is there; otherwise it sets nothing and the backend uses
`PATH`. It sets `MADOYOMI_PLAYER_DIR` to this directory (`player/`) in dev and to `resources/player` in release. A
missing mpv is the error `PLAYER_NOT_FOUND` (its `details.origin` says which of the three named it: `SETTINGS`,
`ENV`, …); a launch that fails is `PLAYER_FAILED`. The settings' check (`mpvCheck`) runs `<mpv> --version` and wants a
line starting with "mpv ".

The config dir holds `mpv.conf`, `input.conf` and `scripts/madoyomi-window.lua`, which mpv loads by itself (in both
windows) (a
source's `mpvArgs` can't turn scripts off, see below). The script works around mpv 0.41 on Windows putting a maximized
window back at the wrong size when it leaves fullscreen (the title bar above the screen, the taskbar covered): it
un-maximizes the window as it goes fullscreen and maximizes it again when it comes back. The bundled mpv (0.42) no
longer needs it, but the player settings can name another one. It sends nothing over IPC.

## The window

The player settings (`<data dir>/player-settings.json`, `window`: `APP` or `SEPARATE`) say where episodes play; the
backend reads them at every launch, so every way of playing follows them (Play, History's Resume, Updates, Downloads,
the next episode, a retry). A change applies from the next episode; one that is playing keeps its window. A file
without `window` gets one once, written at once: `SEPARATE` when the data dir's database was there before the backend
started (an update from 0.1.x), else `APP` (a new install).

**The video window.** The Tauri shell makes one child window of its main window at startup
(`app/src-tauri/src/video_host.rs`): below the webview, disabled (it never takes the keyboard or the mouse), with no
background brush (a window that paints a background, even black, hides mpv's picture under the transparent page;
found in the embedding spike), kept at the window's client size, less the strips above and below the picture that the
player view's classic look keeps for its controls (`set_video_insets`). It passes its handle to the backend as
`MADOYOMI_VIDEO_WID` (decimal) when it starts the JVM, so a backend it restarts gets the same one. The player view
shows it and makes the webview's background transparent while it is open (`set_video_host`).

| Settings | `MADOYOMI_VIDEO_WID` | The session plays |
| --- | --- | --- |
| `APP` | a handle | in the app's window: `--wid=<handle>` and the embedded options below |
| `APP` | none (the backend run on its own, not Windows) | in a separate window; `windowFallback` says why |
| `SEPARATE` | any | in a separate window, with the command line it always had |

The session says which (`PlaybackSessionType.window`: `APP` or `SEPARATE`, and `windowFallback`). The app opens its
player view for every session in its window, wherever the episode was started.

## The command line

Only the backend's own values are on the command line. In a separate window:

```
mpv.exe --config-dir=<player dir> --include=<data dir>\cache\player\<session>.conf
        --input-ipc-server=\\.\pipe\madoyomi-mpv-<session> --ytdl=no --idle=no --force-window=immediate
        --msg-level=all=warn [--volume=<n>] [--speed=<x>] [--sub-delay=<s>] [--start=<seconds>] -- <video URL>
```

In the Madoyomi window, the same with these after `--msg-level` (after the include file, so a source's `mpvArgs`
can't turn mpv's own controller or keys back on):

```
        --wid=<video window> --osc=no --input-default-bindings=no --input-vo-keyboard=no --input-cursor=no
        --cursor-autohide=no
```

- `--volume` is the player settings' `volume` (0 to 130), the last one set in either window, so it doesn't reset each
  episode; it is left out at 100 (mpv's own). `--speed` and `--sub-delay` only for a session moved to the other window
  (below), which keeps them.

- `<session>` is a random UUID, so a pipe name is never reused (a stale mpv can't clash).
- `--ytdl=no` always: otherwise mpv's ytdl hook retries a failed URL through yt-dlp with a browser User-Agent, which
  hides header bugs and leaks requests (found in the early mpv spike).
- A `"` in the URL is sent as `%22` (Java doesn't escape it on Windows); a URL with a line break isn't played.
- An address of a source that isn't `http` or `https` (the video's, a subtitle's or an audio track's) is only opened
  after the user's yes: `playEpisode` is `NOT_A_WEB_ADDRESS` and lists the addresses, and the app asks and calls it
  again with them (`allowAddresses`), or without such tracks (`skipOtherTracks`). The files Madoyomi found itself
  (downloads, the user's own videos) are played by their paths.
- mpv's output goes to `<data dir>/logs/mpv.log` (the last session's). mpv gets the backend's environment without
  `MADOYOMI_TOKEN`.

## The session's include file

Everything that comes from the source is written to `<data dir>/cache/player/<session>.conf`, which mpv reads with
`--include`, one option per line in mpv's fixed-length quoting, `name=%<length in UTF-8 bytes>%value`, so every value
arrives verbatim (quotes, commas, semicolons, non-ASCII). The file is deleted when mpv exits. Its options:

| Source data | mpv option |
| --- | --- |
| the title, `<anime> - <episode>` | `force-media-title` |
| header `User-Agent` | `user-agent` |
| header `Referer` | `referrer` |
| every other header | one `http-header-fields-append=Name: value` each (never the comma-joined `http-header-fields`, which splits a value at `,`; found in the early mpv spike) |
| `Video.mpvArgs` (lib 16) | `<name>=<value>`, for the allowed options below |

The external subtitle and audio tracks are not in this file: they are added over IPC once the file is open, so they
get the source's label as their title (see below).

Left out (and logged as a warning): a header with an invalid name or a line break in its value, a track without a
URL, and an `mpvArgs` option that isn't one of `MpvCommand.ALLOWED_OPTIONS`: the ones that tune how the stream is read
(`cache*`, `demuxer-*`, `network-timeout`, `hls-bitrate`, ...), pick or show tracks (`alang`, `slang`, `sub-*`, ...) or
change the picture (`hwdec`, `deinterlace`, `video-aspect-override`, `video-rotate`). `demuxer-lavf-o` may only set the
entries in `ALLOWED_DEMUXER_OPTIONS`. No option on the list writes or loads a file, runs something or changes how
Madoyomi drives mpv; one that is added must not either.

Why a file rather than arguments: Java's `ProcessBuilder` on Windows doesn't escape a `"` inside an argument, so a
header such as `sec-ch-ua: "Chromium";v="130"` would be cut, and a crafted value could add options. Other processes
can also read a command line, and headers may carry cookies.

## The process

- One session at a time, in either window: `playEpisode` stops the running mpv first (`stopPlayback` stops it on its
  own; with a `sessionId`, only that session, which is how the player view stops its own when it is left).
- mpv is a child of the JVM, so it is in the Tauri shell's Job Object: when the app dies, mpv dies. A normal backend
  exit stops it from a shutdown hook.
- Each session writes `<data dir>/cache/player/<session>.session` (pid, executable, start time). When the backend
  starts, it ends a process that still matches one of these records (a backend that crashed left it playing), and
  clears the directory. The pid, the executable and the start time must all match, so a reused pid is never hit.
- All of this holds in both windows: mpv drawing into the app's video window is still the JVM's child. Its window
  is a child of the app's window (in another process), so it goes when the app's window does; the Job Object ends
  mpv itself.

## IPC

The pipe is `\\.\pipe\madoyomi-mpv-<session>` (a Unix socket `/tmp/madoyomi-mpv-<session>.sock` elsewhere), mpv's
JSON IPC: one JSON object per line, UTF-8, in both directions. The client is `MpvIpcClient`; the session logic is
`PlaybackSessions` and `PlaybackTracker`.

**Connecting.** mpv creates the pipe a moment after it starts (about 1 s for a local start, longer while an HLS stream
opens). The backend retries every 100 ms for up to 60 s, and stops trying when mpv exits. The pipe is opened with
overlapped I/O (`AsynchronousFileChannel`): with a synchronous handle a pending read would block every write. mpv
accepts several clients, so a script can read properties while the backend is connected.

**Messages.**
- A command is `{"command": [...], "request_id": n}` (ids from 1, per connection), plus `"async": true` for
  `sub-add`/`audio-add`. Its reply is `{"request_id": n, "error": "success", "data": …}`; any other `error` fails it.
- Everything else is an event: `{"event": "property-change", "id": <ours>, "name": …, "data": …}`, `file-loaded`,
  `seek`, `playback-restart`, `end-file` (`reason`: `eof`, `quit`, `error` with `file_error`, `stop`), …
- When mpv exits, the pipe closes: the client closes, and commands still waiting fail.

**Observed** (`observe_property`, ids 1–15; mpv sends the current value at once, then each change):

| id | Property | Used for |
| --- | --- | --- |
| 1 | `time-pos` | the position (saved, progress events, the watched threshold) |
| 2 | `duration` | the threshold and the saved duration (`null`/0 while unknown: no threshold) |
| 3 | `pause` | a save at once on pause; progress events on pause and resume |
| 4 | `eof-reached` | the end of the file (with `end-file` `eof`; `keep-open=no` makes mpv exit right after) |
| 5 | `track-list` | a non-empty list means the file is open already (the pipe connected after `file-loaded`); the tracks for the app's menus |
| 6 | `volume` | the app's volume; a change after mpv's first value is saved as the settings' `volume` (a second after the last one) |
| 7–11 | `mute`, `speed`, `sub-delay`, `sid`, `aid` | the app's controls (`sid`/`aid`: a track id, or `false` for none) |
| 12, 13 | `chapter`, `chapter-list` | the app's chapter marks and menu |
| 14 | `paused-for-cache` | the app's buffering spinner |
| 15 | `vo-configured` | in the app's window, whether mpv shows a picture (below) |

These go out as the session's media state (`PlaybackSessionType`: `volume`, `muted`, `speed`, `subtitleDelay`,
`subtitleTrackId`, `audioTrackId`, `chapter`, `chapters`, `tracks`, `buffering`), in a STATE event (one for a burst
of changes, 100 ms). Also read: the `client-message` event (a `script-message` from mpv's input, below).

**Commands sent.**
- `observe_property` (above), right after connecting.
- `sub-add <url> auto <title>` and `audio-add <url> auto <title>` (async), once the file is open, for the video's
  external tracks: the title is the source's label (`Track.lang`, e.g. "English"), so mpv's menus show it rather than
  the URL's file name. None is selected as it is added. mpv numbers the tracks per type in the order they finish
  loading.
- Once they have all answered (at most 30 s), `get_property track-list`, then `set_property sid <id|"no">` and
  `set_property aid <id>`: the tracks the player settings choose (below). Without external tracks this only
  happens when a language or "subtitles off" is set.
- The app's controls (`playbackControl`), one command per field given, in this order: `set_property pause <bool>`,
  `seek <s> absolute`, `seek <s> relative`, `set_property volume <0–130>`, `set_property mute <bool>`,
  `set_property speed <0.25–4>`, `set_property sid <id>` (or `"no"`), `set_property aid <id>`,
  `set_property sub-delay <±600>`, `set_property chapter <n>`, `add chapter <1|-1>`. Every value is checked first
  (`BAD_REQUEST`, nothing sent). Only these typed changes reach mpv, never a command of the caller's choosing: mpv's
  `run`, `subprocess` and `load-script` would start programs.
  The answer is the session from before mpv reported the change, so the app doesn't use it: its controls show what was
  asked at once, send one change at a time (what is asked meanwhile waits, the last value of each kind), and follow the
  `playbackEvents` (`app/src/composables/usePlayerControls.ts`). All its jumps, chapters too, are `seekTo`: mpv does an
  absolute seek to the frame (`hr-seek`'s default), a relative one only to the nearest keyframe.
- `show-text` when mpv's "watch in Madoyomi" key can't be done (no video window).
- `quit` to stop a session (`stopPlayback`, a new `playEpisode`, the backend's shutdown). mpv then exits with code 0.
  Only if it is still running 3 s later (or the pipe never connected) is the process killed (TerminateProcess, code 1).

**Progress.** It goes into the episode's `EPISODE.last_second_seen` and `total_seconds`, in **milliseconds** despite
the names, as the Aniyomi app stores them (its player writes `position * 1000`), so backups and history agree. It is
written:
- every 5 s of playback (not while paused), starting with the first position;
- at once on pause, after a seek (the first position once playback restarts), when the watched threshold is reached,
  and at `end-file`;
- when the session ends (mpv exited, or the backend stopped it), with the last position mpv reported.

A write with the same values as the last one is skipped, and a duration of 0 never replaces a known one. On the
backend's own shutdown nothing is written (the database may be closing too): the last save is at most 5 s old.

**Watched.** The first time `time-pos / duration` reaches the threshold (the player settings' "Mark as watched at",
50–95 %, default 85 %; read at every position, so a change applies to the session that plays) in a session, `EPISODE.watched` is set if it isn't already, and a WATCHED event goes out. It is tried once per session: an
episode the user unmarks while it plays isn't marked again by that session.

**Events** (GraphQL `playbackEvents(episodeId)`, nothing replayed):

| Event | When |
| --- | --- |
| `STARTED` | the pipe is connected |
| `PROGRESS` | the position moved (at most once a second), or mpv paused, resumed or seeked |
| `STATE` | the media state changed (volume, mute, speed, subtitle delay, tracks, chapters, buffering) |
| `WATCHED` | the episode was marked watched (once per session) |
| `ENDED` | the end of the file (`reason: eof`), or the user quit past the threshold (`reason: quit`); `nextEpisodeId` is the next episode in the source's order (`source_order` + 1 and up), if any |
| `RETRYING` | mpv couldn't open the video and the backend fetches the episode's videos again (below): `message`, `httpStatus`, `failedVideo`. The session's `CLOSED` follows once the retry is decided |
| `ERROR` | mpv ended early: `end-file` with `error` (`message`: "mpv could not play the video: <file_error>", plus " (HTTP <status>)" when mpv's log has one), or a non-zero exit code. `retried` once the videos were fetched again; `nextVideo` is the video to offer instead |
| `CLOSED` | the session is over (always its last event), with its final state; `reason: moved` when the episode plays on in a new session (below) |

A stop by Madoyomi gives no ENDED or ERROR, only CLOSED. Each event carries the session with `positionSeconds`,
`durationSeconds` and `paused`.

**Resuming.** The UI's video picker offers "Resume from mm:ss" when the stored position is at least 1 % and
below the watched threshold of the stored duration, and plays with `startSeconds = lastSecondSeen / 1000` (the
`--start` of the command line). A watched episode starts at 0. Marking an episode unwatched (`updateEpisodes`) sets
`last_second_seen` back to 0.

## Moving to the other window

`movePlayback(sessionId, window)` plays the running session on in the other window: its last position is saved,
the session ends (`CLOSED` with `reason: moved`, no ENDED or ERROR), and a new one plays the same resolved video
from that position (`--start`), with its speed and subtitle delay (`--speed`, `--sub-delay`) and its subtitle and
audio tracks (found again in the new mpv's `track-list` by the file's own track index or the external track's file,
then `sid`/`aid`; subtitles off stay off). To the app's window without a video window it is `PLAYER_FAILED`, and
the session plays on. The app's player has "Pop out"; the details page has "Watch in Madoyomi" while a separate
window plays; in mpv's own window, `Ctrl+ENTER` sends `script-message madoyomi-watch-in-app` (input.conf), which the
backend reads as a `client-message` and moves the session into the app's window (with no video window, mpv shows a
message instead). A URL that expired meanwhile goes through the retry below.

## When the app's window can't show the video

The settings stay as they are; the episode plays in a separate window instead, from where it was, and the new
session's `windowFallback` says why (the app shows it):

- the shell gave no video window (`MADOYOMI_VIDEO_WID` unset or not a positive number);
- mpv ended early in the app's window with its video output failing in its log ("Error opening/initializing the
  selected video_out", "Failed initializing any suitable GPU context", "Video output gpu-next not available");
- mpv plays in the app's window but shows no picture: 2 s of playback past its first position with a video track
  selected (not a cover picture) and `vo-configured` still not true (mpv plays the audio alone when its video output
  fails).

The first session ends with `CLOSED` (`reason: moved`). A retry of a session that fell back stays in a separate window.

## When the video doesn't play

A session that ends with `ERROR`'s conditions (mpv's `end-file` with `reason: error`, or a non-zero exit that wasn't
Madoyomi's) is looked at once more before it is reported:

- **The HTTP status** is read from mpv's log (`<data dir>/logs/mpv.log`, the session's own output): the last
  `HTTP error NNN` line, which FFmpeg's http protocol writes at warn level (`[ffmpeg] https: HTTP error 403
  Forbidden`). mpv's `end-file` only says `file_error: "loading failed"`, so the log is the only place with the status.
- **Early** means mpv never got the video playing in that session: it never reported a position (`time-pos`; a URL
  refused at once, a crash at start, an exit before the pipe opened), or it ended the file with `file_error` "no audio
  or video data played". mpv reports `time-pos` (the start position) as soon as the file is open, before any frame
  plays, so an HLS stream whose playlist opens but whose segments all fail has a position and still never played
  (found live).
- **An `eof` that isn't the end.** When a URL stops answering while it plays (it expired, and the next range request
  gets 403), mpv logs the HTTP error and then ends the file as `eof`, with exit code 0 (measured live with AnimeGG's
  MP4). So an `eof` more than 10 s before a known duration, with an HTTP error in the log, counts as a failure ("mpv
  stopped reading the video at mm:ss of mm:ss"), not as `ENDED`. Without an HTTP error it stays mpv's end of the file.
- **Retried**, once, when the session was a play (not already a retry) and it failed early, or its log has a 401, 403,
  404 or 410 (a URL that expired while playing): the backend sends `RETRYING`, fetches the episode's videos again
  (`fetchEpisodeVideos`, the source asked anew), finds **the same video** (the hoster by name, the video by title, else
  by resolution; no other video stands in), resolves it, and starts a new session from the failed one's last position
  (else where it started). Then the failed session's `CLOSED`, and the new session's own events.
- **Not retried**, or the retry didn't help (the source failed, the video isn't there any more, mpv couldn't start, or
  the new session failed too): `ERROR` with `retried`, `httpStatus` and `nextVideo`, the next video in the source's
  order after the failed one (the READY hosters in order, each one's videos in order, wrapping around; never the failed
  one; null when there is no other), then `CLOSED`. The app reopens its video picker with that video preselected.
- A new `playEpisode` or `stopPlayback` while the videos are fetched again cancels the retry: the failed session's
  `CLOSED` goes out at once, and nothing plays.

## Which tracks play

The player settings name a subtitle and an audio language (or "Off" for subtitles), from a table of 21 languages
(`PlayerLanguages`: English and native names, ISO 639-1 and 639-2 codes). A track matches by its `title` (the source's
label for an external track) or its `lang` (mpv's code for the file's own): one of its words is a name or a three-letter
code ("English (eng)", "English [CC]", "Português (Brasil)", "jpn"), or the whole label is a code with an optional
region ("en", "en-US", "pt_BR").

| | A language that matches | No language, or none matches |
| --- | --- | --- |
| subtitles | the first match: the file's own tracks first, then the source's in the source's order; a forced track only if nothing else matches | the source's first subtitle track (the default rule), else mpv's own choice; "Off" is `sid=no` |
| audio | the first match, in the same order | the file's own audio as mpv chose it, else the source's first audio track (an HLS stream without audio of its own) |

The backend logs what it set ("subtitles track 2, audio track 3"). A track that fails to load is logged and left out of
the choice.
