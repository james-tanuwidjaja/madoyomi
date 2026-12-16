# Watching anime

Episodes play in mpv, which comes with Madoyomi. Switch the sidebar to **Anime** and open an anime from your **Library** or a source.

## Choose where episodes play

**Settings → Player → Play episodes** has two choices:

- **In the Madoyomi window** (the default): the video plays inside Madoyomi, with Madoyomi's own controls.
- **In a separate mpv window**: mpv opens its own window, with mpv's own controls and keys.

Copies of Madoyomi set up before version 0.2.0 keep the separate mpv window until you change it. A change applies from the next episode you play.

![Settings → Player](/screenshots/settings-player.png)

## Play an episode

When the source gives them, each episode in the list shows its preview picture and a short summary under its name (point at the summary to read all of it).

1. On the anime's page, click **Play** next to an episode. A partly watched episode shows how much is left under its name.
2. The video picker lists the source's servers and, under each, its videos (quality). Madoyomi selects one for you:
   - **Preferred** matches your preferred quality and server (Settings → Player),
   - **Last used** is the video you chose last time for this source,
   - **Source's pick** is the one the source lists first.

   A server marked **Not loaded** fetches its videos only when you click **Load**.

3. Click **Play**. If you stopped partway through before, the picker says where, with **Resume from (time)** and **Start over**.

![The video picker](/screenshots/video-picker.png)

If a video fails, Madoyomi fetches the videos again once. If it still fails, the picker opens again with the error and the next video selected: try another server or quality.

## The player in the Madoyomi window

![An episode playing in the Madoyomi window](/screenshots/player.png)

Move the mouse to show the controls:

- The **seek bar** shows the episode's chapters (opening, ending, and so on, when the video has them); hover to see the time.
- **Play/Pause**, **back and forward 10 seconds**, **Skip 85 s** (for an opening), **previous and next episode**.
- **Volume** and **Mute**. Madoyomi keeps your volume for the next episode.
- **Speed**: from 0.5× to 2×.
- **Subtitles**: choose a track, or **Off**; **Earlier** and **Later** move them if they're out of sync, **Reset** puts them back.
- **Audio**: choose a language track, when the video has several.
- **Chapters**: jump to one.
- **Fullscreen**, and **Pop out to a separate mpv window** to keep watching in mpv's own window.

![The subtitles menu](/screenshots/player-subtitles.png)

### Keys

| Key                                                           | Does                                                   |
| ------------------------------------------------------------- | ------------------------------------------------------ |
| <kbd>Space</kbd> or <kbd>K</kbd>                              | play or pause                                          |
| <kbd>←</kbd> / <kbd>→</kbd>                                   | back or forward 5 seconds                              |
| <kbd>J</kbd> / <kbd>L</kbd>                                   | back or forward 10 seconds                             |
| <kbd>S</kbd>                                                  | skip 85 seconds                                        |
| <kbd>↑</kbd> / <kbd>↓</kbd>                                   | volume up or down                                      |
| <kbd>M</kbd>                                                  | mute                                                   |
| <kbd>F</kbd>                                                  | fullscreen; <kbd>Esc</kbd> leaves it, or closes a menu |
| <kbd>Shift</kbd>+<kbd>N</kbd> / <kbd>Shift</kbd>+<kbd>P</kbd> | next or previous episode                               |
| <kbd>Page Down</kbd> / <kbd>Page Up</kbd>                     | next or previous chapter                               |
| <kbd>Z</kbd> / <kbd>X</kbd>                                   | subtitles earlier or later                             |
| <kbd>[</kbd> / <kbd>]</kbd>                                   | slower or faster; <kbd>Backspace</kbd> back to 1×      |

The media keys of your keyboard work too.

## The separate mpv window

With **In a separate mpv window**, mpv opens next to Madoyomi with its own on-screen controller and [mpv's own keys](https://mpv.io/manual/stable/#keyboard-control). <kbd>Q</kbd> closes it. <kbd>Ctrl</kbd>+<kbd>Enter</kbd> brings the episode into the Madoyomi window, from where it is; so does **Watch in Madoyomi** on the anime's page.

![An episode in mpv's own window](/screenshots/mpv-window.png)

## Resume, watched and the next episode

- Your position is saved while you watch. **Play** on the same episode offers to resume.
- An episode counts as watched once you pass **Mark as watched at** (85 % by default; Settings → Player).
- When an episode ends, the next one starts after a 10-second countdown, with your last choice of video for its source. **Cancel** stops it, **Play now** skips the wait. **Settings → Player → Auto-play the next episode** turns the countdown off; the next episode is then only offered.

## Player settings

Under **Settings → Player**:

- **Preferred quality** and **Preferred server**: which video the picker selects first. Your last choice for a source still comes first.
- **Subtitles** and **Audio**: the language to pick when a video has several tracks, or the source's choice.
- **mpv**: which `mpv.exe` plays. Leave it empty to use the one that comes with Madoyomi. **Check** shows its version.

Downloaded episodes play from your disk, without the picker; **Stream…** next to one chooses a video from the source instead. See [Downloads](/guide/downloads).

Next: [download episodes and chapters](/guide/downloads).
