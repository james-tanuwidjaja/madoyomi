<template>
  <p>
    Episodes play in mpv, which comes with Madoyomi. Choose <Ui>Anime</Ui> at the top and open an
    anime from your <Ui>Library</Ui> or a source.
  </p>
  <Heading id="choose-where-episodes-play">Choose where episodes play</Heading>
  <p><Ui>Settings &rarr; Player &rarr; Play episodes</Ui> has two choices:</p>
  <ul>
    <li>
      <Ui>In the Madoyomi window</Ui> (the default): the video plays inside Madoyomi, with
      Madoyomi's own controls.
    </li>
    <li>
      <Ui>In a separate mpv window</Ui>: mpv opens its own window, with mpv's own controls and keys.
    </li>
  </ul>
  <p>
    Copies of Madoyomi set up before version 0.2.0 keep the separate mpv window until you change it.
    A change applies from the next episode you play.
  </p>
  <Shot src="/screenshots/settings-player.png" alt="Settings &rarr; Player" />
  <Heading id="play-an-episode">Play an episode</Heading>
  <p>
    When the source gives them, each episode in the list shows its preview picture and a short
    summary under its name (point at the summary to read all of it).
  </p>
  <Steps>
    <Step
      ><p>
        On the anime's page, click <Ui>Play</Ui> next to an episode, or the button under the anime's
        name: <Ui>Start watching</Ui>, or <Ui>Continue: (episode)</Ui> once you've begun. A partly
        watched episode shows how much is left under its name.
      </p>
    </Step>
    <Step
      ><p>
        The video picker lists the source's servers and, under each, its videos (quality). Madoyomi
        selects one for you:
      </p>
      <ul>
        <li>
          <Ui>Preferred</Ui> matches your preferred quality and server (Settings &rarr; Player),
        </li>
        <li><Ui>Last used</Ui> is the video you chose last time for this source,</li>
        <li><Ui>Source's pick</Ui> is the one the source lists first.</li>
      </ul>
      <p>
        A server marked <Ui>Not loaded</Ui> fetches its videos only when you click <Ui>Load</Ui>.
      </p>
    </Step>
    <Step
      ><p>
        Click <Ui>Play</Ui>. If you stopped partway through before, the picker says where, with
        <Ui>Resume from (time)</Ui> and <Ui>Start over</Ui>.
      </p>
    </Step>
  </Steps>
  <Shot src="/screenshots/video-picker.png" alt="The video picker" />
  <p>
    <Unreleased /> Sources normally give videos from a website. If one gives another address for a
    video, its subtitles or its audio, such as a file on your PC, Madoyomi shows it and asks first.
    <Ui>Don't open it</Ui> (or <Ui>Play without them</Ui>) is the safe choice; <Ui>Open anyway</Ui>
    is only for addresses you know, like a video on your own network.
  </p>
  <p>
    If a video fails, Madoyomi fetches the videos again once. If it still fails, the picker opens
    again with the error and the next video selected: try another server or quality.
  </p>
  <Heading id="the-player-in-the-madoyomi-window">The player in the Madoyomi window</Heading>
  <Shot src="/screenshots/player.png" alt="An episode playing in the Madoyomi window" />
  <p>Move the mouse to show the controls; they hide again when it rests for 3 seconds:</p>
  <ul>
    <li>
      The <Ui>seek bar</Ui> shows the episode's chapters (opening, ending, and so on, when the video
      has them); hover to see the time.
    </li>
    <li>
      <Ui>Play/Pause</Ui>, <Ui>back and forward 10 seconds</Ui>, <Ui>+85 s</Ui> (past an opening),
      <Ui>previous and next episode</Ui>. A click on the picture pauses and plays too.
    </li>
    <li>
      <Ui>Volume</Ui> and <Ui>Mute</Ui>; the mouse wheel over the picture changes the volume as
      well. Madoyomi keeps your volume for the next episode.
    </li>
    <li><Ui>Speed</Ui>: from 0.5&times; to 2&times;.</li>
    <li>
      <Ui>Subtitles</Ui>: choose a track, or <Ui>Off</Ui>; <Ui>Earlier</Ui> and <Ui>Later</Ui> move
      them if they're out of sync, <Ui>Reset</Ui> puts them back.
    </li>
    <li><Ui>Audio</Ui>: choose a language track, when the video has several.</li>
    <li><Ui>Chapters</Ui>: jump to one.</li>
    <li><Ui>Episodes</Ui>: play another one.</li>
    <li>
      <Ui>Player settings</Ui>: the player's look, and whether the next episode plays by itself.
    </li>
    <li>
      <Ui>Fullscreen</Ui> (or double-click the picture), and
      <Ui>Pop out to a separate mpv window</Ui> to keep watching in mpv's own window.
    </li>
  </ul>
  <Shot src="/screenshots/player-subtitles.png" alt="The subtitles menu" />
  <Heading id="two-looks" :level="3">Two looks</Heading>
  <p>
    Choose one in the player under <Ui>Player settings</Ui>, or in
    <Ui>Settings &rarr; Player &rarr; Look of the player</Ui>:
  </p>
  <ul>
    <li>
      <Ui>Over the picture</Ui> (the default): the video fills the window, and the controls lie over
      it while you move the mouse.
    </li>
    <li>
      <Ui>Classic</Ui>: the controls have a bar of their own below the picture, which is always
      there, with a <Ui>Stop</Ui> button that goes back to the anime's page. In fullscreen the bar
      hides until you move the mouse.
    </li>
  </ul>
  <Shot src="/screenshots/player-classic.png" alt="The same episode in the classic look" />
  <Heading id="keyboard-shortcuts">Keyboard shortcuts</Heading>
  <p>These are the keys to start with:</p>
  <table>
    <thead>
      <tr>
        <th>Key</th>
        <th>Does</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><kbd>Space</kbd> or <kbd>K</kbd></td>
        <td>play or pause</td>
      </tr>
      <tr>
        <td><kbd>&larr;</kbd> / <kbd>&rarr;</kbd></td>
        <td>back or forward 5 seconds</td>
      </tr>
      <tr>
        <td><kbd>J</kbd> / <kbd>L</kbd></td>
        <td>back or forward 10 seconds</td>
      </tr>
      <tr>
        <td><kbd>S</kbd></td>
        <td>skip 85 seconds</td>
      </tr>
      <tr>
        <td><kbd>&uarr;</kbd> / <kbd>&darr;</kbd></td>
        <td>volume up or down</td>
      </tr>
      <tr>
        <td><kbd>M</kbd></td>
        <td>mute</td>
      </tr>
      <tr>
        <td><kbd>F</kbd></td>
        <td>fullscreen; <kbd>Esc</kbd> leaves it, or closes a menu</td>
      </tr>
      <tr>
        <td><kbd>Shift</kbd>+<kbd>N</kbd> / <kbd>Shift</kbd>+<kbd>P</kbd></td>
        <td>next or previous episode</td>
      </tr>
      <tr>
        <td><kbd>Page Down</kbd> / <kbd>Page Up</kbd></td>
        <td>next or previous chapter</td>
      </tr>
      <tr>
        <td><kbd>Z</kbd> / <kbd>X</kbd></td>
        <td>subtitles earlier or later</td>
      </tr>
      <tr>
        <td><kbd>[</kbd> / <kbd>]</kbd></td>
        <td>slower or faster; <kbd>Backspace</kbd> back to 1&times;</td>
      </tr>
    </tbody>
  </table>
  <p>The media keys of your keyboard work too.</p>
  <Heading id="change-a-shortcut" :level="3">Change a shortcut</Heading>
  <Steps>
    <Step
      ><p>
        Open <Ui>Settings &rarr; Shortcuts</Ui> and click the key you want to change, or <Ui>+</Ui>
        to add a second one.
      </p>
      <Shot src="/screenshots/settings-shortcuts.png" alt="Settings &rarr; Shortcuts" />
    </Step>
    <Step
      >Press the new key, with <kbd>Ctrl</kbd>, <kbd>Alt</kbd> or <kbd>Shift</kbd> if you like.
      <kbd>Esc</kbd> cancels.</Step
    >
    <Step
      >If another shortcut has that key, Madoyomi says which one. <Ui>Use it here</Ui> moves the
      key, <Ui>Cancel</Ui> leaves both as they are.</Step
    >
  </Steps>
  <p>
    <Ui>Reset</Ui> next to a shortcut brings back its own keys, <Ui>Reset all</Ui> those of the
    whole list. A few keys can't be used because they always do the same: <kbd>Esc</kbd>,
    <kbd>Tab</kbd>, <kbd>Enter</kbd>, <kbd>Alt</kbd>+<kbd>&larr;</kbd> and the media keys. Your
    shortcuts work in the Madoyomi window; the separate mpv window has mpv's own keys. The manga
    reader has
    <RouterLink to="/guide/reading-manga#keyboard-shortcuts">a list of its own</RouterLink>
    on the same page.
  </p>
  <Heading id="the-separate-mpv-window">The separate mpv window</Heading>
  <p>
    With <Ui>In a separate mpv window</Ui>, mpv opens next to Madoyomi with its own on-screen
    controller and
    <ExtLink href="https://mpv.io/manual/stable/#keyboard-control">mpv's own keys</ExtLink>.
    <kbd>Q</kbd> closes it. <kbd>Ctrl</kbd>+<kbd>Enter</kbd> brings the episode into the Madoyomi
    window, from where it is; so does <Ui>Watch in Madoyomi</Ui> on the anime's page.
  </p>
  <Shot src="/screenshots/mpv-window.png" alt="An episode in mpv's own window" />
  <Heading id="resume-watched-and-the-next-episode">Resume, watched and the next episode</Heading>
  <ul>
    <li>
      Your position is saved while you watch. <Ui>Play</Ui> on the same episode offers to resume.
    </li>
    <li>
      An episode counts as watched once you pass <Ui>Mark as watched at</Ui> (85 % by default;
      Settings &rarr; Player).
    </li>
    <li>
      When an episode ends, the next one starts after a 10-second countdown, with your last choice
      of video for its source. <Ui>Cancel</Ui> stops it, <Ui>Play now</Ui> skips the wait.
      <Ui>Settings &rarr; Player &rarr; Auto-play the next episode</Ui> turns the countdown off; the
      next episode is then only offered.
    </li>
  </ul>
  <Heading id="your-own-videos">Your own video files</Heading>
  <p>
    Films and series you already have on your PC can be in your library too, with the same resume,
    history and watched marks. Madoyomi only reads your files: it never renames, moves, changes or
    deletes them, and sends nothing about them anywhere.
  </p>
  <Steps>
    <Step
      ><p>
        In <Ui>Settings &rarr; Local videos</Ui>, click <Ui>Add a folder&hellip;</Ui> and pick the
        folder your videos are in. You can add several.
      </p>
      <Shot src="/screenshots/settings-local-videos.png" alt="Settings &rarr; Local videos" />
    </Step>
    <Step
      ><p>
        Open the <Ui>Library</Ui> with <Ui>Anime</Ui> chosen at the top. Everything in your folders
        is there by itself, in its own <Ui>Local videos</Ui> tab.
      </p>
      <Shot src="/screenshots/library-local-videos.png" alt="The Local videos tab of the Library" />
    </Step>
    <Step>Open a title and click <Ui>Play</Ui>. It starts at once, where you stopped.</Step>
  </Steps>
  <Heading id="local-videos-in-your-library" :level="3">Local videos in your library</Heading>
  <ul>
    <li>
      The Library follows your folders. Each time you open it, new videos are added, a series gets
      its new episodes, and a title whose files you deleted leaves. If the files come back, so does
      the title, with your progress.
    </li>
    <li>
      Don't want one of them there? Remove it as any other title: it stays out until you add it
      again from <Ui>Browse &rarr; Local videos</Ui>, which always lists everything in your folders.
    </li>
    <li>
      To keep a whole folder out, turn off <Ui>Show in library</Ui> under it in
      <Ui>Settings &rarr; Local videos</Ui>. You can still add titles of it one by one from Browse.
    </li>
    <li>
      <Ui>Local videos</Ui> is a category like the others: rename it, move titles to another one, or
      delete it. If you delete it, your videos show with the titles that have no category.
    </li>
    <li>
      Backups leave your local videos out unless you turn on
      <RouterLink to="/guide/backups#local-videos">Include local videos</RouterLink>.
    </li>
  </ul>
  <Shot src="/screenshots/local-videos.png" alt="Browse &rarr; Local videos" />
  <Heading id="how-your-folders-are-read" :level="3">How your folders are read</Heading>
  <ul>
    <li>
      A folder with one video is a film, named after the video file, with one episode called
      <Ui>Movie</Ui>. So is a video directly in the folder you chose.
    </li>
    <li>
      A folder with several videos is a series: it has the folder's name, and each video is an
      episode. Numbers such as <code>S01E02</code> or <code>03</code> in the names order them. If
      each season has its own folder, each season is its own title.
    </li>
    <li>
      Names are shown as your files have them, without tidying. Folders can be inside other folders:
      <Ui>Filters</Ui> narrows the list to one of those, and sorts it.
    </li>
    <li>
      The cover is a <code>poster.jpg</code> or <code>cover.jpg</code> in the title's folder, or a
      picture named like the video. Without one, it is a frame of the video.
    </li>
    <li>
      Subtitle files next to a video with the same name are loaded with it, such as
      <code>Harbor Walk.srt</code> or <code>Harbor Walk.en.srt</code> for
      <code>Harbor Walk.mkv</code>, besides the subtitles inside the video.
    </li>
  </ul>
  <Heading id="when-a-folder-moves" :level="3">When a folder moves or a drive is unplugged</Heading>
  <p>
    Titles in your library stay there while their drive is unplugged, and play again once it is
    back. If the folder is somewhere else now, or its drive has another letter, choose
    <Ui>Change&hellip;</Ui> next to it in <Ui>Settings &rarr; Local videos</Ui>: your progress
    stays. Renaming a file or folder inside it makes it a new title or episode.
    <Ui>Remove</Ui> takes the folder off the list and its titles out of your library; the files
    stay, and your progress is back if you add the folder again.
  </p>
  <Heading id="player-settings">Player settings</Heading>
  <p>Under <Ui>Settings &rarr; Player</Ui>:</p>
  <ul>
    <li>
      <Ui>Look of the player</Ui>:
      <RouterLink to="#two-looks">over the picture or classic</RouterLink>.
    </li>
    <li>
      <Ui>Preferred quality</Ui> and <Ui>Preferred server</Ui>: which video the picker selects
      first. Your last choice for a source still comes first.
    </li>
    <li>
      <Ui>Subtitles</Ui> and <Ui>Audio</Ui>: the language to pick when a video has several tracks,
      or the source's choice.
    </li>
    <li>
      <Ui>mpv</Ui>: which <code>mpv.exe</code> plays. Leave it empty to use the one that comes with
      Madoyomi. <Ui>Check</Ui> shows its version.
    </li>
  </ul>
  <p>
    Downloaded episodes play from your disk, without the picker; <Ui>Stream&hellip;</Ui> next to one
    chooses a video from the source instead. See
    <RouterLink to="/guide/downloads">Downloads</RouterLink>.
  </p>
  <NextStep to="/guide/downloads"
    >Download episodes and chapters to watch and read offline.</NextStep
  >
</template>
